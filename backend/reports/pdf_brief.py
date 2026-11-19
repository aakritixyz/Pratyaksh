"""Evidence-by-evidence executive summary of a saved revision."""
from collections import defaultdict
from html import escape
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate


def render_pdf(record):
    report = record["snapshot"]
    case = report["case"]
    output = BytesIO()
    doc = SimpleDocTemplate(output, pagesize=A4, leftMargin=21*mm, rightMargin=21*mm,
                            topMargin=19*mm, bottomMargin=21*mm, title="Investigation brief")
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=10, leading=15,
                          textColor=colors.HexColor("#233b50"), spaceAfter=4)
    heading = ParagraphStyle("heading", parent=body, fontName="Helvetica-Bold", fontSize=14,
                             leading=18, spaceBefore=10, keepWithNext=True)
    story = []

    def line(value, style=body):
        story.append(Paragraph(escape(str(value)), style))

    line("PRATYAKSH  /  INVESTIGATION BRIEF")
    line(case["title"], heading)
    line(f'{case["id"]}  |  Revision {report["revision"]}  |  {report["review_status"]}')
    line(f'Generated {report["generated_at"]}  |  Prepared by {report["preparer"]} (self-declared)')
    if report.get("fixture"):
        line("Includes illustrative test findings.")
    by_file = defaultdict(list)
    for row in report["findings"]:
        by_file[row["evidence_id"]].append(row["finding"])
    line("Examination scope", heading)
    line(f'{len(report["evidence"])} registered files and {len(report["findings"])} recorded findings. '
         'This brief summarizes recorded observations. Open the matching report revision for scores, run identifiers and method limitations.')
    for gap in report.get("intake_gaps", []):
        line("Intake gap - " + gap)
    matches = sum(f.get("method") == "SHA-256 verification" and f.get("execution_status") == "completed"
                  and f.get("result") == "no_indicators_detected" for group in by_file.values() for f in group)
    if matches:
        line(f'{matches} recorded fingerprint checks matched the bytes preserved at intake.')
    line("Source revision: " + report["report_id"])
    line("Canonical JSON SHA-256: " + record["sha256"])
    for evidence in report["evidence"]:
        eid = evidence["evidence_id"]
        line(evidence["filename"] if "evidence" in report["sections"] else eid, heading)
        for finding in by_file[eid]:
            if finding["execution_status"] == "completed" and (
                finding["method"] in {"Recorded file metadata", "File inspection"} or
                (finding["method"] == "SHA-256 verification" and finding.get("result") == "no_indicators_detected")
            ):
                continue
            state = finding.get("result") if finding["execution_status"] == "completed" else finding["execution_status"]
            state = (state or finding["execution_status"]).replace("_", " ")
            line(f'{finding["method"]} ({state}). {finding["observation"]}')
        gaps = [c["category"].replace("_", " ") for c in report.get("coverage", [])
                if c["evidence_id"] == eid and c["status"] == "not_assessed"]
        if gaps:
            line("Unassessed in this revision: " + ", ".join(gaps))
    def footer(canvas, document):
        canvas.saveState()
        canvas.setFillColor(colors.HexColor("#475c70"))
        canvas.setFont("Helvetica", 9)
        canvas.drawString(21*mm, 12*mm, case["id"])
        canvas.drawRightString(A4[0]-21*mm, 12*mm, f'Investigation brief  /  {document.page}')
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return output.getvalue()
