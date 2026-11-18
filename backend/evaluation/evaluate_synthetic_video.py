"""Held-out evaluation for a configured per-video synthetic detector."""
from __future__ import annotations

import argparse
import json
import math
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

from sklearn.metrics import roc_auc_score

from video_synthetic.d3_adapter import D3Adapter
from evaluation.video_synthetic_dataset import discover, validate


def metrics(rows: list[dict], threshold: float | None = None) -> dict:
    scored = [row for row in rows if row.get("score") is not None]
    labels = [1 if row["label"] == "synthetic" else 0 for row in scored]
    scores = [row["score"] for row in scored]
    result = {"submitted": len(rows), "scored": len(scored),
              "coverage": len(scored) / len(rows) if rows else 0,
              "roc_auc": roc_auc_score(labels, scores) if len(set(labels)) == 2 else None}
    if threshold is not None:
        real = [row for row in scored if row["label"] == "real"]
        fake = [row for row in scored if row["label"] == "synthetic"]
        result.update(
            threshold=threshold,
            false_positive_rate=(sum(row["score"] >= threshold for row in real) / len(real) if real else None),
            recall=(sum(row["score"] >= threshold for row in fake) / len(fake) if fake else None),
        )
    return result


def choose_high_cutoff(development: list[dict], maximum_fpr: float = .05) -> float:
    scored = [row for row in development if row.get("score") is not None]
    candidates = sorted({row["score"] for row in scored}, reverse=True)
    acceptable = []
    for cutoff in candidates:
        summary = metrics(scored, cutoff)
        if summary["false_positive_rate"] is not None and summary["false_positive_rate"] <= maximum_fpr:
            acceptable.append((summary["recall"], -cutoff, cutoff))
    if not acceptable:
        raise ValueError("No development cutoff meets the requested false-positive-rate target")
    return max(acceptable)[2]


def choose_low_cutoff(development: list[dict], maximum_false_negative_rate: float = .05) -> float:
    scored = [row for row in development if row.get("score") is not None]
    synthetic = [row["score"] for row in scored if row["label"] == "synthetic"]
    real = [row["score"] for row in scored if row["label"] == "real"]
    if not synthetic or not real:
        raise ValueError("Development needs scored real and synthetic samples")
    acceptable = []
    for cutoff in sorted({row["score"] for row in scored}):
        false_negative_rate = sum(score < cutoff for score in synthetic) / len(synthetic)
        if false_negative_rate <= maximum_false_negative_rate:
            acceptable.append((sum(score < cutoff for score in real) / len(real), cutoff))
    if not acceptable:
        raise ValueError("No development low cutoff meets the false-negative constraint")
    return math.nextafter(max(acceptable)[1], -math.inf)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--runner", type=Path, required=True)
    parser.add_argument("--python", default="python")
    parser.add_argument("--maximum-development-fpr", type=float, default=.05)
    args = parser.parse_args()
    rows = discover(args.dataset); validate(rows)
    adapter = D3Adapter(args.runner, args.python)
    args.output.mkdir(parents=True, exist_ok=True)
    checkpoint_path = args.output / "predictions.partial.json"
    cached = {}
    if checkpoint_path.is_file():
        try:
            cached = {row["path"]: row for row in json.loads(checkpoint_path.read_text(encoding="utf-8"))
                      if row.get("execution_status") == "completed"}
        except (OSError, json.JSONDecodeError, TypeError):
            cached = {}
    predictions = []
    for index, row in enumerate(rows, start=1):
        if row["path"] in cached:
            prediction = cached[row["path"]]
            print(f"[{index}/{len(rows)}] cached {Path(row['path']).name}", flush=True)
        else:
            print(f"[{index}/{len(rows)}] scoring {Path(row['path']).name}", flush=True)
            output = adapter.analyze_path(row["path"])
            prediction = {**row,
                          "raw_score": output.get("score"),
                          "score": output.get("synthetic_evidence_score"),
                          "score_direction": output.get("score_direction"),
                          "execution_status": output["status"],
                          "failure_reason": output.get("reason"),
                          "method_version": output.get("method_version")}
        predictions.append(prediction)
        checkpoint_path.write_text(json.dumps(predictions, indent=2), encoding="utf-8")
    development = [row for row in predictions if row["split"] == "development"]
    test = [row for row in predictions if row["split"] == "test"]
    external_test = [row for row in predictions if row["split"] == "external_test"]
    cutoff = choose_high_cutoff(development, args.maximum_development_fpr)
    low_cutoff = choose_low_cutoff(development)
    if low_cutoff >= cutoff:
        low_cutoff = max(0.0, cutoff - 1e-6)
    per_source = {source: metrics(items, cutoff) for source, items in _group(test, "source").items()}
    test_summary = metrics(test, cutoff)
    acceptance_checks = {
        "auc": test_summary["roc_auc"] is not None and test_summary["roc_auc"] >= .80,
        "recall": test_summary.get("recall") is not None and test_summary["recall"] >= .70,
        "false_positive_rate": (test_summary.get("false_positive_rate") is not None and
                                test_summary["false_positive_rate"] <= .05),
        "coverage": test_summary["coverage"] >= .95,
    }
    report = {"created_at": datetime.now(timezone.utc).isoformat(),
              "selection": {"split": "development", "low_cutoff": low_cutoff,
                            "high_cutoff": cutoff,
                            "maximum_fpr": args.maximum_development_fpr,
                            "metrics": metrics(development, cutoff)},
              "test": test_summary, "test_per_source": per_source,
              "external_test": (metrics(external_test, cutoff) if external_test else None),
              "external_test_per_source": ({source: metrics(items, cutoff) for source, items in
                                            _group(external_test, "source").items()} if external_test else {}),
              "counts": {f"{split}:{label}": count for (split, label), count in
                         Counter((r["split"], r["label"]) for r in rows).items()},
              "acceptance": {"minimum_auc": .80, "minimum_recall": .70,
                             "maximum_fpr": .05, "minimum_coverage": .95,
                             "checks": acceptance_checks,
                             "passed": all(acceptance_checks.values())},
              "score_semantics": {
                  "raw": "D3 unbounded second-order variation statistic",
                  "policy_score": "negative raw statistic; larger means more synthetic-like",
                  "direction": "lower_raw_is_more_synthetic",
              },
              "enabled": False,
              "decision": ("review_required_before_enabling" if all(acceptance_checks.values())
                           else "do_not_enable"),
              "note": "Set enabled only after independently reviewing test results and robustness slices."}
    (args.output / "predictions.json").write_text(json.dumps(predictions, indent=2), encoding="utf-8")
    (args.output / "evaluation.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


def _group(rows: list[dict], key: str) -> dict[str, list[dict]]:
    groups = defaultdict(list)
    for row in rows: groups[row[key]].append(row)
    return dict(groups)


if __name__ == "__main__":
    main()
