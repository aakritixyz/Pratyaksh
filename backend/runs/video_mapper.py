from __future__ import annotations

import uuid
from typing import Any


def map_video_response(payload: dict[str, Any], run_id: str, evidence_id: str) -> dict[str, Any]:
    """Map the existing D1 video response without inventing unsampled observations."""
    video = payload["video"]
    sampling = payload["sampling"]
    samples = payload.get("samples", [])
    rejected = sampling.get("rejected_samples", [])
    planned = int(sampling.get("requested_samples", len(samples) + len(rejected)))
    examined = len(samples)
    sample_records = [
        {"index": index, "timestamp_ms": int(sample["timestamp_ms"]), "status": "examined", "reason": None}
        for index, sample in enumerate(samples)
    ]
    sample_records.extend(
        {"index": len(sample_records) + index, "timestamp_ms": int(sample["timestamp_ms"]) if sample.get("timestamp_ms") is not None else None,
         "status": "unexamined", "reason": str(sample.get("reason") or "rejected")}
        for index, sample in enumerate(rejected)
    )
    known = len(sample_records)
    sample_records.extend(
        {"index": known + index, "timestamp_ms": None, "status": "unexamined", "reason": "sample_not_returned"}
        for index in range(max(0, planned - known))
    )
    coverage = {
        "planned": planned,
        "examined": examined,
        "rejected": len(rejected),
        "unexamined": max(0, planned - examined),
        "percent": (examined / planned * 100) if planned else 0.0,
        "duration_ms": int(video["duration_ms"]),
        "strategy": sampling.get("policy"),
        "sampling_interval_ms": 2000,
        "samples": sample_records,
    }
    finding_template = payload["finding"]
    findings = []
    for sample in samples:
        timestamp_ms = int(sample["timestamp_ms"])
        score = float(sample["deepfake_score"])
        findings.append({
            **finding_template,
            "schema_version": "1.1",
            "finding_id": "F-" + uuid.uuid4().hex,
            "run_id": run_id,
            "evidence_id": evidence_id,
            "observation": f"Sampled frame at {timestamp_ms} ms returned the model score recorded below.",
            "scope": "One timestamped sampled video frame",
            "score": {**finding_template["score"], "value": score},
            "location": {"kind": "point", "timestamp_ms": timestamp_ms},
            "support_refs": [sample["sample_id"]],
            "details": {"kind": "video_sample", "sample_id": sample["sample_id"],
                        "raw_logit": sample.get("raw_logit"), "module": "video_frame_analysis"},
            "fixture": False,
        })
    temporal = payload.get("temporal")
    if temporal:
        done = temporal["status"] == "completed"
        window = temporal.get("window")
        score = temporal.get("score")
        findings.append({
            **finding_template,
            "schema_version": "1.1",
            "finding_id": "F-" + uuid.uuid4().hex,
            "run_id": run_id,
            "evidence_id": evidence_id,
            "execution_status": "completed" if done else "unsupported",
            "result": ("indicators_detected" if temporal.get("screening_label") == "review_recommended"
                       else "inconclusive") if done else None,
            "observation": temporal["message"],
            "method": temporal["method"],
            "method_version": temporal.get("checkpoint_sha256", "temporal-video-v1"),
            "scope": "Opening four seconds, single continuous face sequence",
            "score": {"value": score, "range": [0, 1], "positive_class": "Face sequence manipulation",
                      "interpretation": "Raw LSTM screening signal", "calibration_status": "Research cutoff only" if temporal.get("threshold") is not None else "Uncalibrated"}
                     if score is not None else None,
            "location": {"kind": "time_range", **window} if window else None,
            "limitations": temporal["limitations"],
            "support_refs": [],
            "details": {"kind": "video_temporal", "status": temporal["status"],
                        "threshold": temporal.get("threshold"), "frames": temporal["frames"],
                        "validation": temporal.get("validation", {})},
        })
    checks = payload.get("checks", {})
    full_frame = checks.get("full_frame_synthetic_video")
    if full_frame:
        findings.append({
            "schema_version": "1.1", "finding_id": "F-" + uuid.uuid4().hex,
            "run_id": run_id, "evidence_id": evidence_id, "category": "synthetic_media",
            "execution_status": ("completed" if full_frame.get("status") == "completed" else "skipped"),
            "result": full_frame.get("result", "we_couldnt_tell"),
            "observation": full_frame.get("reason", "Full-frame synthetic-video check recorded."),
            "method": full_frame.get("method", "Full-frame synthetic-video detector"),
            "method_version": full_frame.get("method_version", "unavailable"),
            "scope": "Beginning, middle and end full-frame windows",
            "score": ({"value": full_frame["score"], "range": None,
                       "positive_class": "D3 second-order temporal variation",
                       "interpretation": "Unbounded raw statistic; lower raw values are evaluated as more synthetic-like, but this is not a probability",
                       "calibration_status": full_frame.get("calibration_status", "not validated")}
                      if full_frame.get("score") is not None else None),
            "location": None, "support_refs": [],
            "limitations": full_frame.get("limitations", ["The configured detector was unavailable."]),
            "review_status": "unreviewed", "fixture": False,
            "details": {"kind": "video_level", "module": "full_frame_synthetic_video",
                        "synthetic_evidence_score": full_frame.get("synthetic_evidence_score"),
                        "score_direction": full_frame.get("score_direction")},
        })
    sources = checks.get("source_indicators", {})
    metadata = sources.get("metadata", {})
    visible = sources.get("visible_labels", {})
    if metadata or visible:
        indicators = []
        if metadata.get("declared_generator"):
            indicators.append({"kind": "metadata", "labels": metadata["declared_generator"]})
        indicators.extend({"kind": "visible_label", **hit} for hit in visible.get("labels", []))
        findings.append({
            "schema_version": "1.1", "finding_id": "F-" + uuid.uuid4().hex,
            "run_id": run_id, "evidence_id": evidence_id, "category": "source_indicator",
            "execution_status": "completed" if indicators else "skipped",
            "result": "indicator_present" if indicators else "not_established",
            "observation": ("A declared or visible generator-related indicator was recorded."
                            if indicators else "No source indicator was established by the available checks."),
            "method": "Container metadata inspection + optional visible-label OCR",
            "method_version": "source-indicators-v1", "scope": "Container tags and sampled full frames",
            "score": None, "location": None, "support_refs": [],
            "limitations": metadata.get("limitations", []) + visible.get("limitations", []),
            "review_status": "unreviewed", "fixture": False,
            "details": {"kind": "source_indicators", "indicators": indicators,
                        "module": "source_indicators"},
        })
    return {
        "findings": findings,
        "coverage": coverage,
        "video": video,
        "summary": {
            "examined_samples": examined,
            "planned_samples": planned,
            "coverage_percent": coverage["percent"],
            "partial_coverage": examined < planned,
            "message": (f"{examined} of {planned} bounded timeline samples were examined; "
                        "unexamined samples are not a pass.") if examined < planned else
                       f"All {planned} requested bounded timeline samples were examined; unsampled frames were not assessed.",
        },
    }
