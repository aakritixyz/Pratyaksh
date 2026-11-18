"""Build a content-group-safe, normalized pilot from the Zenodo authenticity set.

The source archive contains four generated clips per theme and metadata links for
the matching Pixabay clips. This script never modifies either source directory.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path


PLAN = {
    "development": [(1, "Veo"), (2, "Sora"), (3, "Kling"),
                    (4, "Veo"), (5, "Sora"), (6, "Kling"),
                    (7, "Veo"), (8, "Sora"), (9, "Kling")],
    "test": [(10, "Veo"), (11, "Sora"), (12, "Kling"),
             (13, "Veo"), (14, "Sora"), (15, "Kling")],
    "external_test": [(16, "Seedance"), (17, "Seedance"),
                      (18, "Seedance"), (19, "Seedance"), (20, "Seedance")],
}

GENERATED_PREFIX = {
    "Veo": "veo3-1_prompt",
    "Sora": "sora2_prompt",
    "Kling": "kling_prompt",
    "Seedance": "seedance_prompt",
}


def pixabay_id(filename: str) -> str:
    match = re.match(r"(\d+)(?:-|_)", filename)
    if not match:
        raise ValueError(f"Could not read Pixabay ID from metadata filename: {filename}")
    return match.group(1)


def find_real(real_root: Path, metadata_filename: str) -> Path:
    identifier = pixabay_id(metadata_filename)
    matches = [path for path in real_root.iterdir()
               if path.is_file() and path.stem.split("-", 1)[0] == identifier]
    if len(matches) != 1:
        raise ValueError(f"Expected one real video for Pixabay ID {identifier}; found {len(matches)}")
    return matches[0]


def normalize(source: Path, destination: Path, duration: float) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    command = [
        "ffmpeg", "-nostdin", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(source), "-t", str(duration), "-vf",
        "scale=800:450:force_original_aspect_ratio=increase,crop=800:450,fps=24,setsar=1",
        "-an", "-c:v", "libx264", "-crf", "20", "-maxrate", "1500k",
        "-bufsize", "3000k", "-preset", "medium",
        "-pix_fmt", "yuv420p", str(destination),
    ]
    subprocess.run(command, check=True)


def build(zenodo: Path, real_root: Path, output: Path, duration: float) -> list[dict]:
    if shutil.which("ffmpeg") is None:
        raise RuntimeError("ffmpeg is required")
    import csv
    with (zenodo / "metadata.csv").open(encoding="utf-8-sig", newline="") as handle:
        metadata = {int(row["video_number"]): row for row in csv.DictReader(handle)}
    records = []
    for split, selections in PLAN.items():
        for theme, generator in selections:
            row = metadata[theme]
            real_source = find_real(real_root, row["filename"])
            generated_source = zenodo / generator / f"{GENERATED_PREFIX[generator]}{theme}.mp4"
            if not generated_source.is_file():
                raise FileNotFoundError(generated_source)
            group = f"theme{theme:03d}"
            real_target = output / split / "real" / "pixabay" / f"{group}__real.mp4"
            synthetic_target = output / split / "synthetic" / generator.lower() / f"{group}__{generator.lower()}.mp4"
            normalize(real_source, real_target, duration)
            normalize(generated_source, synthetic_target, duration)
            records.append({"theme": theme, "split": split, "label": "real",
                            "source": "pixabay", "input": str(real_source),
                            "output": str(real_target)})
            records.append({"theme": theme, "split": split, "label": "synthetic",
                            "source": generator.lower(), "input": str(generated_source),
                            "output": str(synthetic_target)})
    manifest = {"dataset": "Zenodo 19463142 pilot", "duration_seconds": duration,
                "normalization": "800x450, 24 fps, H.264 CRF 20 capped at 1500k, no audio",
                "records": records}
    (output / "pilot-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return records


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--zenodo", type=Path, required=True)
    parser.add_argument("--real", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--duration", type=float, default=6.0)
    args = parser.parse_args()
    records = build(args.zenodo.resolve(), args.real.resolve(), args.output.resolve(), args.duration)
    print(json.dumps({"output": str(args.output.resolve()), "videos": len(records)}, indent=2))


if __name__ == "__main__":
    main()
