"""Orchestration without combining technically different findings."""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path

from .d3_adapter import D3Adapter
from .policy import classify_score
from .source_indicators import WatermarkTextDetector, inspect_metadata


class SyntheticVideoService:
    def __init__(self, detector=None, watermark=None, policy: dict | None = None):
        self.detector = detector or D3Adapter()
        self.watermark = watermark or WatermarkTextDetector()
        self.policy = policy if policy is not None else self._configured_policy()

    @staticmethod
    def _configured_policy() -> dict | None:
        path = os.getenv("PRATYAKSH_SYNTHETIC_VIDEO_POLICY")
        if not path:
            return None
        try:
            payload = json.loads(Path(path).read_text(encoding="utf-8"))
            if payload.get("enabled") is not True:
                return None
            required = {"evaluation_id", "low_cutoff", "high_cutoff", "minimum_coverage",
                        "score_direction", "score_transform"}
            semantics_match = (
                payload.get("score_direction") == "lower_raw_is_more_synthetic" and
                payload.get("score_transform") == "negative_raw_statistic"
            )
            return payload if required <= payload.keys() and semantics_match else None
        except (OSError, json.JSONDecodeError, TypeError):
            return None

    def inspect_sources(self, metadata: dict, frames: list[dict]) -> dict:
        return {"metadata": inspect_metadata(metadata), "visible_labels": self.watermark.inspect(frames)}

    def classify(self, detector_result: dict, coverage: float = 0.0) -> dict:
        return classify_score(detector_result.get("score"), coverage, self.policy)

    def analyze(self, raw: bytes, filename: str | None) -> dict:
        available, reason = self.detector.availability()
        if not available:
            return {"status": "unavailable", "task": "fully_synthetic_video",
                    "result": "we_couldnt_tell", "score": None, "reason": reason,
                    "method": "D3 second-order full-frame video features (pilot adapter)",
                    "limitations": ["The full-frame research detector was not configured."]}
        suffix = Path(filename or "video.mp4").suffix
        if not suffix or len(suffix) > 10: suffix = ".video"
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(prefix="pratyaksh-d3-", suffix=suffix, delete=False) as handle:
                handle.write(raw); temporary = Path(handle.name)
            detector_result = self.detector.analyze_path(temporary)
        finally:
            if temporary:
                temporary.unlink(missing_ok=True)
        coverage = float(detector_result.get("coverage", 0.0))
        outcome = self.classify(
            {"score": detector_result.get("synthetic_evidence_score")}, coverage
        )
        return {**detector_result, "task": "fully_synthetic_video",
                "result": outcome["state"], "reason": outcome["reason"],
                "coverage": coverage,
                "calibration_status": ("held-out policy configured" if self.policy else
                                       "experimental; no enabled held-out policy")}
