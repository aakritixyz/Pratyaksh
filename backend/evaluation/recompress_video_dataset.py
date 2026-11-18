"""Create an explicit robustness slice without overwriting source videos."""
from __future__ import annotations

import argparse
import subprocess
from pathlib import Path

from evaluation.video_synthetic_dataset import VIDEO_SUFFIXES


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--crf", type=int, default=32)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve() or args.source.resolve() in args.output.resolve().parents:
        parser.error("Output must not be the source directory or one of its parents")
    for source in args.source.rglob("*"):
        if source.suffix.lower() not in VIDEO_SUFFIXES: continue
        target = args.output / source.relative_to(args.source)
        target.parent.mkdir(parents=True, exist_ok=True)
        process = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(source),
                                  "-map", "0:v:0", "-c:v", "libx264", "-crf", str(args.crf),
                                  "-an", str(target)], check=False)
        if process.returncode: raise SystemExit(f"FFmpeg failed for {source}")


if __name__ == "__main__": main()
