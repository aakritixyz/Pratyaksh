"""Compare the frozen adapted classifier with baseline DDA on a fresh external sample."""
import argparse,io,json,sys
from pathlib import Path
from zipfile import ZipFile
import numpy as np
import torch
from PIL import Image,ImageOps
from train_dda_openfake_head import metrics,atomic_json
from dda_detector import DDADetector,ADAPTED_CUTOFF,ADAPTED_SHA256,CUTOFF,SHA256
p=argparse.ArgumentParser();p.add_argument('directory',type=Path);args=p.parse_args();out=args.directory
manifest=json.loads((out/'manifest.json').read_text());rows=manifest['selected']
torch.set_num_threads(4);detector=DDADetector(use_adapted=True);detector._load()
records=[]
with ZipFile(manifest['archive']) as archive,(out/'comparison-predictions.jsonl').open('w') as log:
 for offset in range(0,len(rows),8):
  batch=rows[offset:offset+8];images=[]
  for row in batch:
   with Image.open(io.BytesIO(archive.read(row['member']))) as im:images.append(detector.preprocess(ImageOps.exif_transpose(im).convert('RGB')))
  tensor=torch.stack(images).to(detector.device)
  if detector.device=='mps':tensor=tensor.half()
  with torch.inference_mode():
   features,base=detector.model(tensor,return_feature=True)
   new=detector.adapted_logits(features).sigmoid().cpu().tolist();old=base.float().sigmoid().flatten().cpu().tolist()
  for row,n,b in zip(batch,new,old,strict=True):
   rec=dict(row,candidate=n,pretrained_dda=b);records.append(rec);log.write(json.dumps(rec)+'\n')
  log.flush()
  if len(records)%40==0:print('External comparison',len(records),'/',len(rows),flush=True)
y=[r['label'] for r in records]
report=dict(dataset=manifest['dataset'],dataset_revision=manifest['dataset_revision'],sample_seed=manifest['seed'],
    checkpoint_sha256=ADAPTED_SHA256,backbone_sha256=SHA256,cutoffs=dict(candidate=ADAPTED_CUTOFF,pretrained_dda=CUTOFF),
    selected=len(rows),scored=len(records),failed=0,feature_precision='float16' if detector.device=='mps' else 'float32',
    results=dict(candidate=metrics(y,[r['candidate'] for r in records],ADAPTED_CUTOFF),pretrained_dda=metrics(y,[r['pretrained_dda'] for r in records],CUTOFF)),
    by_category={c:{name:metrics([r['label'] for r in records if r['category']==c],[r[name] for r in records if r['category']==c],threshold) for name,threshold in [('candidate',ADAPTED_CUTOFF),('pretrained_dda',CUTOFF)]} for c in sorted({r['category'] for r in records})},
    limitations=['Fresh image sample excludes recorded prior samples; this dataset was inspected previously to identify generalisation gaps.',
        'Pretraining overlap and identity/source independence are unknown. Labels come from the dataset publisher.',
        'Baseline and adapted classifier use identical features/precision in this paired comparison. No tuning uses these scores.'])
atomic_json(out/'comparison-report.json',report)
print('FINAL',json.dumps(report['results']),flush=True)
