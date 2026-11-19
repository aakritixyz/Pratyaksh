"""Printable offline brief rendered only from a hash-verified saved revision."""
from collections import defaultdict
from html import escape
from math import isfinite


def text(value):
    return escape(str(value if value is not None else "Unrecorded"))


def readable_report(record):
    snapshot = record["snapshot"]
    case = snapshot["case"]
    findings = defaultdict(list)
    for row in snapshot["findings"]:
        findings[row["evidence_id"]].append(row["finding"])
    parts = [
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>Case report · ' + text(case["id"]) + '</title>',
        '<style>body{color:#192f44;background:white;font:16px/1.55 system-ui,sans-serif;max-width:54rem;margin:auto;padding:2rem;overflow-wrap:anywhere}h1,h2,h3{line-height:1.2}section{border-top:2px solid #cadbe3;margin-top:2rem}small{color:#445568}article{border-left:3px solid #abc5ce;padding-left:1rem;margin:1.5rem 0}@media print{article{break-inside:avoid}details>*{display:block}}</style><main>',
        '<header><small>PRATYAKSH · MULTIMEDIA FORENSIC REPORT</small><h1>' + text(case["title"]) + '</h1>',
        f'<p>{text(case["id"])} · Revision {text(snapshot["revision"])} · {text(snapshot["review_status"])}</p></header>',
    ]
    if snapshot.get("fixture"):
        parts.append('<p><strong>Includes illustrative test findings.</strong></p>')
    rows = snapshot["findings"]
    flagged = sum(row["finding"].get("result") == "indicators_detected" and
                  row["finding"]["execution_status"] == "completed" for row in rows)
    incomplete = sum(row["finding"]["execution_status"] != "completed" for row in rows)
    parts.append(f'<h2>Investigation summary</h2><p>Registered files: {len(snapshot["evidence"])}. '
                 f'Recorded findings: {len(rows)}. Findings with indicators: {flagged}. '
                 f'Finding records marked incomplete or inapplicable: {incomplete}.</p>')
    names = {e["evidence_id"]: e["filename"] if "evidence" in snapshot["sections"] else e["evidence_id"]
             for e in snapshot["evidence"]}
    labels = {"synthetic_media": "Possible synthetic media", "tampering": "Possible editing",
              "integrity": "Integrity concern", "provenance": "Source clue"}
    for category, label in labels.items():
        flagged_files = sorted({names.get(row["evidence_id"], row["evidence_id"]) for row in rows
                                if row["finding"].get("category") == category
                                and row["finding"].get("execution_status") == "completed"
                                and row["finding"].get("result") == "indicators_detected"})
        if flagged_files:
            parts.append(f'<p><strong>{label}</strong> · ' + text(", ".join(flagged_files)) + '</p>')
    # An automated comparison registers each edge on both participating files.
    # Scope edge IDs by analysis because every revision can have a REL-001.
    links = {}
    for row in rows:
        finding = row["finding"]
        info = finding.get("details")
        if finding.get("method") != "Case media relationship analysis" or not isinstance(info, dict):
            continue
        for edge in info.get("relationships") or []:
            if not isinstance(edge, dict) or not isinstance(edge.get("id"), str):
                continue
            key = (info.get("analysis_id"), edge["id"])
            pair = links.setdefault(key, {"files": set(), "explanation": edge.get("explanation")})
            pair["files"].add(row["evidence_id"])
    pairs = [pair for pair in links.values() if len(pair["files"]) == 2]
    if pairs:
        parts.append('<h2>Connections between files</h2><ul>')
        for pair in pairs:
            pair_names = sorted(names.get(eid, eid) for eid in pair["files"])
            parts.append('<li><strong>' + text(" and ".join(pair_names)) + '</strong> · '
                         + text(pair["explanation"]) + '</li>')
        parts.append('</ul>')
    for gap in snapshot.get("intake_gaps", []):
        parts.append(f'<p><strong>Intake gap</strong> · {text(gap)}</p>')
    for evidence in snapshot["evidence"]:
        eid = evidence["evidence_id"]
        title = evidence["filename"] if "evidence" in snapshot["sections"] else eid
        parts.append(f'<section><h2>{text(title)}</h2>')
        if "evidence" in snapshot["sections"]:
            parts.append(f'<small>{text(eid)} · SHA-256 {text(evidence.get("sha256"))}</small>')
        for finding in findings[eid]:
            state = finding["execution_status"]
            result = finding.get("result") if state == "completed" else state
            parts.append(f'<article><h3>{text(finding.get("method"))}</h3><p>{text(finding.get("observation"))}</p>'
                         f'<p>{text((result or state).replace("_", " "))} · {text(finding.get("scope"))}</p>')
            score = finding.get("score")
            if score and score.get("value") is not None:
                parts.append(f'<p>Detector score {text(score["value"])} · {text(score.get("interpretation"))}</p>')
            location = finding.get("location") or {}
            if location.get("start_ms") is not None:
                parts.append(f'<p>Examined interval: {text(location["start_ms"])}–{text(location.get("end_ms"))} ms</p>')
            details = finding.get("details") or {}
            if isinstance(details, dict) and details.get("kind") == "crop_occlusion_v1" and isinstance(details.get("regions"), list):
                parts.append('<p>Change in score after covering each quarter of the central crop. This measures sensitivity to visible detail.</p><ul>')
                for region in (details.get("regions") or []):
                    if not isinstance(region, dict) or not isinstance(region.get("change"), (int, float)) or not isfinite(region["change"]):
                        continue
                    parts.append(f'<li>{text(region.get("region"))}: {region["change"]:+.3f}</li>')
                parts.append('</ul>')
            parts.append('<details><summary>Method, references and limitations</summary>')
            for limit in finding.get("limitations", []):
                parts.append(f'<p><small>{text(limit)}</small></p>')
            parts.append(f'<small>{text(finding.get("finding_id"))} · {text(finding.get("run_id"))} · Method version {text(finding.get("method_version"))}</small></details></article>')
        gaps = [r["category"].replace("_", " ") for r in snapshot.get("coverage", [])
                if r["evidence_id"] == eid and r["status"] == "not_assessed"]
        if gaps:
            parts.append('<p>Unassessed in this revision: ' + text(", ".join(gaps)) + '.</p>')
        parts.append('</section>')
    if "notes" in snapshot["sections"]:
        for group in snapshot.get("review_notes", {}).values():
            for note in group:
                parts.append(f'<p>Analyst note · {text(note.get("author"))}: {text(note.get("text"))}</p>')
    parts.append(f'<footer><p>Prepared {text(snapshot["generated_at"])} · {text(snapshot["preparer"])} (self-declared)</p>'
                 f'<small>{text(snapshot["report_id"])} · Source snapshot SHA-256 {text(record["sha256"])}</small></footer></main></html>')
    return ''.join(parts)
