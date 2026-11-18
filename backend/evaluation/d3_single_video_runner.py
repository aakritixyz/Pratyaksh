"""Per-video wrapper for the unmodified official D3 model implementation.

Keep this script in the main project; point ``D3_REPO`` at a separately cloned
official repository and run it with the isolated D3 Python environment.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path


def targets(duration_ms: int, frames_per_window: int) -> list[dict]:
    regions = [(0, duration_ms // 3), (duration_ms // 3, 2 * duration_ms // 3),
               (2 * duration_ms // 3, duration_ms)]
    return [{"name": name, "timestamps_ms": [
        round(start + (index + .5) * max(1, end - start) / frames_per_window)
        for index in range(frames_per_window)
    ]} for name, (start, end) in zip(("beginning", "middle", "end"), regions)]


def resolve_device(requested: str, cuda_available: bool) -> str:
    if requested == "cuda" and not cuda_available:
        raise ValueError("D3_DEVICE=cuda was requested but CUDA is unavailable")
    if requested == "auto":
        return "cuda" if cuda_available else "cpu"
    return requested


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--sampling-policy", choices=["three_equal_windows_v1"], required=True)
    parser.add_argument("--frames-per-window", type=int, default=16)
    parser.add_argument("--d3-repo", type=Path,
                        default=Path(os.getenv("D3_REPO", "third_party/D3")))
    parser.add_argument("--encoder", default=os.getenv("D3_ENCODER", "XCLIP-16"))
    parser.add_argument("--loss", choices=["l2", "cos"], default="l2")
    parser.add_argument("--device", choices=["auto", "cpu", "cuda"],
                        default=os.getenv("D3_DEVICE", "auto"))
    args = parser.parse_args()
    if not 16 <= args.frames_per_window <= 32:
        parser.error("frames-per-window must be 16–32")
    if not (args.d3_repo / "models" / "D3_model.py").is_file():
        raise SystemExit(f"Official D3 source not found at {args.d3_repo}")

    # Prevent an analysis request from unexpectedly downloading model files.
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    sys.path.insert(0, str(args.d3_repo.resolve()))
    import cv2
    import numpy as np
    import torch
    from models import D3_model

    try:
        device = resolve_device(args.device, torch.cuda.is_available())
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
    capture = cv2.VideoCapture(str(args.input))
    fps = float(capture.get(cv2.CAP_PROP_FPS))
    frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    if not math.isfinite(fps) or fps <= 0 or frame_count < 8:
        raise SystemExit("Video duration/frame rate is unavailable or too short")
    duration_ms = round(frame_count / fps * 1000)

    model = D3_model(encoder_type=args.encoder, loss_type=args.loss).to(device).eval()
    revision = subprocess.run(["git", "-C", str(args.d3_repo), "rev-parse", "HEAD"],
                              capture_output=True, text=True, check=False).stdout.strip() or "unknown-revision"
    means = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    stds = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    window_scores, decoded = [], 0
    try:
        with torch.inference_mode():
            for window in targets(duration_ms, args.frames_per_window):
                frames = []
                for timestamp_ms in window["timestamps_ms"]:
                    capture.set(cv2.CAP_PROP_POS_MSEC, timestamp_ms)
                    ok, image = capture.read()
                    if not ok: continue
                    image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
                    # Full frame: no face or center crop. Match official normalization.
                    image = cv2.resize(image, (224, 224), interpolation=cv2.INTER_LINEAR)
                    image = (image.astype(np.float32) / 255.0 - means) / stds
                    frames.append(image.transpose(2, 0, 1)); decoded += 1
                if len(frames) < 8:
                    continue
                tensor = torch.from_numpy(np.stack(frames))[None].to(device)
                _, _, second_order_std = model(tensor)
                window_scores.append(float(second_order_std.item()))
    finally:
        capture.release()
    coverage = len(window_scores) / 3
    if not window_scores:
        raise SystemExit("No full-frame window produced a D3 statistic")
    payload = {"raw_score": sum(window_scores) / len(window_scores),
               "score_scale": "unbounded_second_order_feature_statistic",
               "method_version": f"official-D3:{revision}:{args.encoder}:{args.loss}:three_equal_windows_v1",
               "window_raw_scores": window_scores, "coverage": coverage,
               "decoded_frames": decoded, "device": device,
               "limitations": [
                   "D3 statistic is unbounded and is not a probability.",
                   "A local held-out development set is required for decision cutoffs.",
                   "Only three sampled windows are analyzed; audio is not assessed.",
                   ("CPU execution is supported for prototyping but can take several minutes per video."
                    if device == "cpu" else "CUDA execution still requires local held-out evaluation."),
               ]}
    print(json.dumps(payload, separators=(",", ":")))


if __name__ == "__main__":
    main()
