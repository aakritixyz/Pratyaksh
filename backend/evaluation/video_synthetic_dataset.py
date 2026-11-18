"""Dataset discovery and leakage checks for fully synthetic video evaluation."""
from __future__ import annotations

import hashlib
from collections import defaultdict
from pathlib import Path

SPLITS = ("train", "development", "test", "external_test")
LABELS = ("real", "synthetic")
VIDEO_SUFFIXES = {".mp4", ".mov", ".mkv", ".webm", ".avi"}


def discover(root: Path) -> list[dict]:
    rows = []
    for split in SPLITS:
        for label in LABELS:
            base = root / split / label
            if not base.is_dir():
                continue
            for path in sorted(base.rglob("*")):
                if path.suffix.lower() not in VIDEO_SUFFIXES:
                    continue
                relative = path.relative_to(base)
                source = relative.parts[0] if len(relative.parts) > 1 else "unspecified"
                digest = hashlib.sha256(path.read_bytes()).hexdigest()
                rows.append({"path": str(path.resolve()), "split": split, "label": label,
                             "source": source, "sha256": digest,
                             "group_id": path.stem.split("__", 1)[0]})
    return rows


def validate(rows: list[dict]) -> None:
    if not rows:
        raise ValueError("No videos found; expected <root>/<split>/<real|synthetic>/<source>/*.mp4")
    by_hash, by_group = defaultdict(set), defaultdict(set)
    for row in rows:
        by_hash[row["sha256"]].add(row["split"])
        by_group[row["group_id"]].add(row["split"])
    leaked_hashes = [key for key, splits in by_hash.items() if len(splits) > 1]
    leaked_groups = [key for key, splits in by_group.items() if len(splits) > 1]
    if leaked_hashes:
        raise ValueError(f"Byte-identical videos cross splits: {leaked_hashes[:3]}")
    if leaked_groups:
        raise ValueError(f"Related group IDs cross splits: {leaked_groups[:3]}")
    for split in ("development", "test"):
        labels = {row["label"] for row in rows if row["split"] == split}
        if labels != set(LABELS):
            raise ValueError(f"{split} must contain both real and synthetic videos")
    external = [row for row in rows if row["split"] == "external_test"]
    if external:
        internal_sources = {row["source"] for row in rows if row["split"] in {"train", "development"}}
        overlap = internal_sources & {row["source"] for row in external if row["label"] == "synthetic"}
        if overlap:
            raise ValueError(f"External-test synthetic sources are not unseen: {sorted(overlap)}")
