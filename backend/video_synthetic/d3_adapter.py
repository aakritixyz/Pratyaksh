"""Safe adapter boundary for the official D3 research implementation."""
from __future__ import annotations

import json
import math
import os
import subprocess
from pathlib import Path

D3_SCORE_DIRECTION = "lower_raw_is_more_synthetic"


def synthetic_evidence_score(raw_score: float) -> float:
    """Orient D3's raw statistic so larger values mean stronger synthetic evidence.

    The official evaluation labels real=0 and synthetic=1, then evaluates the raw
    statistic against ``1 - label``. Consequently its published evaluation path
    treats larger raw second-order variation as real-like. Preserve the raw value
    for reporting and negate it only at the policy/evaluation boundary.
    """
    return -raw_score


class D3Adapter:
    """Run an explicitly configured D3 per-video wrapper in an isolated environment.

    The upstream project exposes dataset-level CUDA evaluation, not a stable Python
    package API. This contract avoids copying or silently modifying its research code.
    The configured runner must accept ``--input`` and print one JSON object containing
    raw_score, method_version and window_raw_scores. D3's statistic is not a
    probability and is intentionally not forced onto a 0–1 scale.
    """

    def __init__(self, runner: str | Path | None = None, python: str | Path | None = None):
        self.runner = Path(runner or os.getenv("PRATYAKSH_D3_RUNNER", "")) if (runner or os.getenv("PRATYAKSH_D3_RUNNER")) else None
        self.python = str(python or os.getenv("PRATYAKSH_D3_PYTHON", "python"))

    def availability(self) -> tuple[bool, str]:
        if not self.runner:
            return False, "PRATYAKSH_D3_RUNNER is not configured"
        if not self.runner.is_file():
            return False, f"Configured D3 runner does not exist: {self.runner}"
        return True, "configured"

    def analyze_path(self, path: str | Path, timeout: int | None = None) -> dict:
        available, reason = self.availability()
        if not available:
            return {"status": "unavailable", "score": None, "reason": reason}
        if timeout is None:
            try:
                timeout = int(os.getenv("PRATYAKSH_D3_TIMEOUT_SECONDS", "1800"))
            except ValueError:
                timeout = 1800
        try:
            process = subprocess.run([self.python, str(self.runner), "--input", str(path),
                                      "--sampling-policy", "three_equal_windows_v1",
                                      "--frames-per-window", "16"],
                                     capture_output=True, text=True, timeout=timeout, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            return {"status": "unavailable", "score": None,
                    "reason": f"D3 runner failed: {type(exc).__name__}"}
        if process.returncode != 0:
            return {"status": "unavailable", "score": None,
                    "reason": f"D3 runner exited with code {process.returncode}: {process.stderr[-300:]}"}
        try:
            payload = json.loads(process.stdout)
            score = float(payload["raw_score"])
            if not math.isfinite(score):
                raise ValueError("raw_score is not finite")
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as exc:
            return {"status": "unavailable", "score": None,
                    "reason": f"Invalid D3 runner output: {exc}"}
        try:
            coverage = float(payload.get("coverage", len(payload.get("window_raw_scores", [])) / 3))
            if not 0 <= coverage <= 1:
                raise ValueError("coverage outside 0–1")
        except (TypeError, ValueError) as exc:
            return {"status": "unavailable", "score": None,
                    "reason": f"Invalid D3 runner output: {exc}"}
        return {"status": "completed", "score": score,
                "synthetic_evidence_score": synthetic_evidence_score(score),
                "score_direction": D3_SCORE_DIRECTION,
                "method": "D3 second-order full-frame video features",
                "method_version": str(payload.get("method_version", "unreported")),
                "score_scale": "unbounded_second_order_feature_statistic",
                "window_scores": payload.get("window_raw_scores", []),
                "coverage": coverage,
                "decoded_frames": payload.get("decoded_frames"),
                "device": str(payload.get("device", "unreported")),
                "limitations": payload.get("limitations", [
                    "Research detector output is not an authenticity probability.",
                    "Reliability on unseen generators requires local held-out evaluation.",
                ])}
