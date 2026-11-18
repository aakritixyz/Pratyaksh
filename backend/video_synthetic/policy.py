"""Three-state policy. Thresholds are valid only with a recorded evaluation."""
from __future__ import annotations

import math


def classify_score(score: float | None, coverage: float, policy: dict | None) -> dict:
    if score is None:
        return {"state": "we_couldnt_tell", "label": "We couldn't tell",
                "reason": "The synthetic-video detector did not produce a score."}
    if not math.isfinite(score) or not 0 <= coverage <= 1:
        raise ValueError("score must be finite and coverage must be within 0–1")
    if not policy or not policy.get("evaluation_id"):
        return {"state": "we_couldnt_tell", "label": "We couldn't tell",
                "reason": "This experimental score has no validated decision policy."}
    minimum = float(policy.get("minimum_coverage", 1.0))
    if coverage < minimum:
        return {"state": "we_couldnt_tell", "label": "We couldn't tell",
                "reason": f"Only {coverage:.0%} of planned windows were scored."}
    low, high = float(policy["low_cutoff"]), float(policy["high_cutoff"])
    if not math.isfinite(low) or not math.isfinite(high) or low >= high:
        raise ValueError("Invalid synthetic-video policy cutoffs")
    if score >= high:
        return {"state": "signs_worth_checking", "label": "Signs worth checking",
                "reason": "The full-frame synthetic-video signal crossed the reviewed high cutoff."}
    if score < low:
        return {"state": "no_suspicious_signs", "label": "No suspicious signs found in this check",
                "reason": "No supported signal was detected. This does not establish authenticity or exclude an unseen generator."}
    return {"state": "we_couldnt_tell", "label": "We couldn't tell",
            "reason": "The signal fell between the reviewed low and high cutoffs."}
