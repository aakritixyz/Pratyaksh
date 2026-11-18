"""Resume the frozen pilot in small batches, preserving already recorded predictions."""
import argparse, io, json, math, sys, time
from pathlib import Path
from zipfile import ZipFile
import torch
from PIL import Image, ImageOps
from evaluate_dda_fresh_pilot import metrics
from dda_detector import DDADetector, CUTOFF, SHA256, PREPROCESSING

parser=argparse.ArgumentParser()
parser.add_argument('output',type=Path)
args=parser.parse_args()
out=args.output
manifest=json.loads((out/'manifest.json').read_text())
assert manifest['checkpoint_sha256']==SHA256 and manifest['cutoff']==CUTOFF
selected=manifest['selected']
logpath=out/'predictions.jsonl'
previous=[json.loads(line) for line in logpath.read_text().splitlines() if line.strip()]
assert [r['id'] for r in previous]==[r['id'] for r in selected[:len(previous)]]
remaining=selected[len(previous):]
torch.set_num_threads(4)
detector=DDADetector();detector._load()
# Merge the algebraically equivalent LoRA matrices for inference throughput.
from dda_runtime.lora import LoRALinear
with torch.no_grad():
    for parent in list(detector.model.modules()):
        for name, child in list(parent.named_children()):
            if isinstance(child, LoRALinear):
                child.original_layer.weight.add_(child.lora.lora_B @ child.lora.lora_A,
                    alpha=child.lora.alpha / child.lora.rank)
                setattr(parent, name, child.original_layer)
predictions=list(previous);start=time.perf_counter()
with ZipFile(manifest['archive']) as archive,logpath.open('a') as log:
    def tensor(row):
        with Image.open(io.BytesIO(archive.read(row['member']))) as photo:
            return detector.preprocess(ImageOps.exif_transpose(photo).convert('RGB'))
    # Confirm batch scores agree with previously recorded single-image execution.
    probe=torch.stack([tensor(row) for row in selected[:4]]).to(detector.device)
    with torch.inference_mode():probe_scores=detector.model(probe).sigmoid().flatten().cpu().tolist()
    diffs=[abs(v-r['score']) for v,r in zip(probe_scores,previous[:4])]
    assert len(diffs)==4 and max(diffs)<0.001, diffs
    assert all((v>=CUTOFF)==r['flagged'] for v,r in zip(probe_scores,previous[:4]))
    print('Batch agreement maximum difference',max(diffs),flush=True)
    for offset in range(0,len(remaining),4):
        batch=remaining[offset:offset+4]
        inputs=torch.stack([tensor(row) for row in batch]).to(detector.device)
        with torch.inference_mode():scores=detector.model(inputs).sigmoid().flatten().cpu().tolist()
        for row,score in zip(batch,scores,strict=True):
            assert math.isfinite(score) and 0<=score<=1
            record=dict(row,score=score,flagged=score>=CUTOFF)
            predictions.append(record);log.write(json.dumps(record)+'\n')
        log.flush()
        if offset%24==0:print('Scored',len(predictions),'/',len(selected),'batch elapsed',round(time.perf_counter()-start),'s',flush=True)
scored=[r for r in predictions if 'score' in r]
report=dict(dataset=manifest.get('dataset'),dataset_revision=manifest.get('dataset_revision'),source_url=manifest.get('source_url'),checkpoint_sha256=SHA256,cutoff=CUTOFF,preprocessing=PREPROCESSING,
    selected=len(selected),scored=len(scored),failed=len(selected)-len(scored),
    metrics=metrics(scored),by_category={key:metrics([r for r in scored if r['category']==key]) for key in sorted({r['category'] for r in scored})},
    by_generator={key:metrics([r for r in scored if (r['generator'] or 'genuine')==key]) for key in sorted({r['generator'] or 'genuine' for r in scored})},
    lora_merged_for_inference=True,batch_size=4,batch_agreement_max_difference=max(diffs),resume_elapsed_seconds=time.perf_counter()-start,
    limitations=[('Separate external dataset not used in recorded local model selection; no threshold tuning on this sample.' if manifest.get('dataset') else 'Fresh relative to recorded local samples, but from the same benchmark used in prior model selection.'),
        'Training overlap with pretrained DDA is unknown.',
        'Pixel/dHash screening does not guarantee identity or source independence.',
        'Wilson interval assumes independent samples; related images can make it optimistic.',
        'Benchmark labels are not independently verified.'])
(out/'report.json').write_text(json.dumps(report,indent=2,allow_nan=False))
print('FINAL',json.dumps(report),flush=True)
