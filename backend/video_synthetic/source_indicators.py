"""Metadata and visible-label indicators, reported separately from model scores."""
from __future__ import annotations

import re
import shutil
from typing import Callable

GENERATOR_PATTERN = re.compile(
    r"\b(veo|sora|runway|kling|pika|luma|hailuo|synthid|ai[- ]generated)\b", re.I
)


def inspect_metadata(metadata: dict) -> dict:
    tags = metadata.get("tags") or {}
    text = " ".join(f"{key}={value}" for key, value in tags.items())
    matches = sorted({match.group(0).lower() for match in GENERATOR_PATTERN.finditer(text)})
    return {
        "status": "completed",
        "declared_generator": matches or None,
        "encoder": tags.get("encoder") or tags.get("ENCODER"),
        "observation": ("Container metadata contains a generator-related label."
                        if matches else "No recognized generator label was found in available container metadata."),
        "limitations": ["Metadata can be removed, copied or edited and is not proof of origin."],
    }


class WatermarkTextDetector:
    """Optional OCR check. No OCR result is fabricated when the dependency is absent."""

    def __init__(self, ocr: Callable | None = None):
        self.ocr = ocr

    def _backend(self):
        if self.ocr:
            return self.ocr
        try:
            import pytesseract
        except ImportError:
            return None
        if shutil.which("tesseract") is None:
            return None
        return pytesseract.image_to_string

    def inspect(self, frames: list[dict]) -> dict:
        backend = self._backend()
        if backend is None:
            return {"status": "unavailable", "labels": [],
                    "observation": "Visible-label OCR was not run because Tesseract OCR is unavailable.",
                    "limitations": ["Install Tesseract and pytesseract to enable this separate indicator."]}
        hits = []
        for frame in frames:
            image = frame["image"]
            width, height = image.size
            corner_width, corner_height = max(1, round(width * .4)), max(1, round(height * .3))
            regions = {
                "upper_left": (0, 0, corner_width, corner_height),
                "upper_right": (width - corner_width, 0, width, corner_height),
                "lower_left": (0, height - corner_height, corner_width, height),
                "lower_right": (width - corner_width, height - corner_height, width, height),
            }
            for region, box in regions.items():
                crop = image.crop(box)
                try:
                    text = str(backend(crop))
                except Exception:
                    continue
                finally:
                    crop.close()
                labels = sorted({match.group(0).lower() for match in GENERATOR_PATTERN.finditer(text)})
                if labels:
                    hits.append({"timestamp_ms": int(frame["timestamp_ms"]),
                                 "region": region, "labels": labels})
        return {"status": "completed", "labels": hits,
                "observation": ("A recognized generator-related visible label was read in sampled full frames."
                                if hits else "No recognized generator-related visible label was read."),
                "limitations": ["OCR can miss stylized, small, blurred or cropped labels and can produce false matches."]}
