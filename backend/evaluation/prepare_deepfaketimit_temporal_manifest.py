"""Convert the normalized DeepfakeTIMIT pilot into temporal-training splits.

The normalized source manifest keeps every related identity pair together. This
converter assigns four pairs to training, two to development, and two to test,
then emits the compact list accepted by ``train_temporal_video``.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT / "evaluation" / "manifest.deepfaketimit-video.local.json"
DEFAULT_OUTPUT = ROOT / "evaluation" / "manifest.temporal-deepfaketimit.local.json"

PAIR_SPLITS = {
    "PAIR-F-01": "train",
    "PAIR-F-02": "train",
    "PAIR-M-01": "train",
    "PAIR-M-02": "train",
    "PAIR-F-03": "development",
    "PAIR-M-03": "development",
    "PAIR-F-04": "test",
    "PAIR-M-04": "test",
}


def convert(source: Path, output: Path) -> list[dict]:
    manifest = json.loads(source.read_text(encoding="utf-8"))
    rows = []
    for sample in manifest["samples"]:
        group_id = sample["group_id"]
        if group_id not in PAIR_SPLITS:
            raise ValueError(f"Unexpected source group: {group_id}")
        rows.append(
            {
                "path": sample["path"],
                "label": 1 if sample["label"] == "synthetic" else 0,
                "split": PAIR_SPLITS[group_id],
                "group_id": group_id,
            }
        )

    counts = Counter((row["split"], row["label"]) for row in rows)
    expected = {
        ("train", 0): 80,
        ("train", 1): 80,
        ("development", 0): 40,
        ("development", 1): 40,
        ("test", 0): 40,
        ("test", 1): 40,
    }
    if dict(counts) != expected:
        raise ValueError(f"Unexpected temporal split counts: {dict(counts)}")

    output.write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    rows = convert(args.source.resolve(), args.output.resolve())
    print(json.dumps({"output": str(args.output), "rows": len(rows)}, indent=2))


if __name__ == "__main__":
    main()
