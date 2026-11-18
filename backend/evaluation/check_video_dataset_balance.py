"""Report obvious duration/resolution/bitrate confounds before evaluation."""
from __future__ import annotations

import argparse
import json
import subprocess
from collections import defaultdict
from pathlib import Path

from evaluation.video_synthetic_dataset import discover, validate


def probe(path: str) -> dict:
    process = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                              "-show_entries", "format=duration,bit_rate:stream=width,height",
                              "-of", "json", path], capture_output=True, text=True, check=True)
    payload = json.loads(process.stdout); stream = payload["streams"][0]; fmt = payload["format"]
    return {"duration": float(fmt["duration"]), "bitrate": int(fmt.get("bit_rate") or 0),
            "pixels": int(stream["width"]) * int(stream["height"])}


def main() -> None:
    parser = argparse.ArgumentParser(); parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True); args = parser.parse_args()
    rows = discover(args.dataset); validate(rows); groups = defaultdict(list)
    for row in rows: groups[f'{row["split"]}:{row["label"]}'].append(probe(row["path"]))
    summary = {key: {field: {"minimum": min(x[field] for x in items),
                             "mean": sum(x[field] for x in items)/len(items),
                             "maximum": max(x[field] for x in items)}
                     for field in ("duration", "bitrate", "pixels")} for key, items in groups.items()}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    warnings = []
    for split in ("development", "test", "external_test"):
        real, fake = groups.get(f"{split}:real"), groups.get(f"{split}:synthetic")
        if not real or not fake: continue
        for field in ("duration", "bitrate", "pixels"):
            real_mean = sum(item[field] for item in real) / len(real)
            fake_mean = sum(item[field] for item in fake) / len(fake)
            ratio = max(real_mean, fake_mean) / max(1, min(real_mean, fake_mean))
            if ratio > 1.5:
                warnings.append(f"{split} {field} class means differ by {ratio:.2f}x; inspect for shortcut leakage")
    payload = {"groups": summary, "warnings": warnings,
               "interpretation": "Distribution warnings are screening aids, not proof that samples are matched."}
    args.output.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    for warning in warnings: print(f"WARNING: {warning}")


if __name__ == "__main__": main()
