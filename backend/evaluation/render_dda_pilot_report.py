"""Create a readable pilot summary and confusion matrix from completed results."""
import json, sys
from pathlib import Path
from xml.sax.saxutils import escape
out=Path(sys.argv[1]);report=json.loads((out/'report.json').read_text());m=report['metrics']
lo,hi=m['accuracy_wilson_95']
external=bool(report.get('dataset'))
lines=['# DDA: larger fresh-image pilot','',
    f"Scored **{report['scored']} of {report['selected']} selected images**. Failed: {report['failed']}.",'',
    f"Accuracy: **{m['accuracy']:.2%}**. Approximate 95% Wilson interval: {lo:.2%}–{hi:.2%}.",
    f"AI-image recall: {m['recall_synthetic']:.2%}. Genuine-image false-alarm rate: {m['false_alarm_rate']:.2%}.",'',
    '| Ground-truth class | Flagged by model | Not flagged by model |',
    '|---|---:|---:|',f"| AI-generated | {m['tp']} | {m['fn']} |",f"| Genuine | {m['fp']} | {m['tn']} |",'',
    f"Frozen cutoff: {report['cutoff']}. Checkpoint SHA-256: `{report['checkpoint_sha256']}`.",
    f"Preprocessing: `{report['preprocessing']}`.",'',
    '## Results by content category','', '| Category | Scored | Accuracy | Real false alarms | AI images missed |','|---|---:|---:|---:|---:|']
for key,v in report['by_category'].items():lines.append(f"| {key} | {v['n']} | {v['accuracy']:.2%} | {v['fp']} | {v['fn']} |")
lines+=['','## Results by generator','', '| Generator | Scored | AI images caught | AI images missed |','|---|---:|---:|---:|']
for key,v in report['by_generator'].items():
    if key!='genuine':lines.append(f"| {key} | {v['n']} | {v['tp']} | {v['fn']} |")
lines+=['','## Interpretation','',
    ('This sample comes from '+report['dataset']+' at revision '+report['dataset_revision']+'. The dataset was not used in recorded local model selection. Its overlap with the pretrained checkpoint remains unknown. Source: '+report['source_url'] if external else 'These images were unused according to available local records, but the benchmark was used previously during model selection. This is an expanded pilot, not independent external validation.') + ' Do not average this accuracy with face-forgery, audio or video results.','',
    *['- '+limit for limit in report['limitations']], '',
    'The manifest, raw per-image predictions and JSON report accompany this summary. No thresholds were tuned on this sample.']
(out/'SUMMARY.md').write_text('\n'.join(lines)+'\n')
svg=['<svg xmlns="http://www.w3.org/2000/svg" width="760" height="510" viewBox="0 0 760 510">',
'<rect width="760" height="510" fill="#f5f8fb"/>',
'<g font-family="Arial,sans-serif" fill="#17324d">',
'<text x="35" y="42" font-size="23" font-weight="bold">DDA · Fresh-image pilot</text>',
f'<text x="35" y="72" font-size="16">{m["n"]} scored · accuracy {m["accuracy"]:.2%} · fixed cutoff {report["cutoff"]:.4f}</text>',
'<text x="300" y="125" font-size="16" text-anchor="middle">Flagged</text>',
'<text x="540" y="125" font-size="16" text-anchor="middle">Not flagged</text>']
for row,(label,keys) in enumerate([('AI-generated',('tp','fn')),('Genuine',('fp','tn'))]):
 y=150+row*135
 svg.append(f'<text x="25" y="{y+65}" font-size="16">{label}</text>')
 for col,key in enumerate(keys):
  x=180+col*240;fill='#dcefeb' if key in ('tp','tn') else '#fff0d5'
  svg.append(f'<rect x="{x}" y="{y}" width="225" height="120" rx="8" fill="{fill}"/>')
  svg.append(f'<text x="{x+112}" y="{y+73}" text-anchor="middle" font-size="36" font-weight="bold">{m[key]}</text>')
svg+=['<text x="35" y="465" font-size="14">'+('Separate external dataset.' if external else 'Same benchmark, unused local samples.')+' Training overlap and source independence unverified.</text>','</g></svg>']
(out/'confusion-matrix.svg').write_text('\n'.join(svg))
print(out/'SUMMARY.md')
