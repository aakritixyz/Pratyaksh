"""Fetch a fixed, bounded external evaluation sample; never train or tune on it."""
import concurrent.futures as cf
import argparse
import hashlib,io,json,random,time,urllib.request,urllib.parse
from collections import Counter
from pathlib import Path
from zipfile import ZipFile
from PIL import Image,ImageOps
from evaluate_dda_fresh_pilot import walk,dhash
from dda_detector import CUTOFF,SHA256,PREPROCESSING

root=Path(__file__).resolve().parent/'results'
parser=argparse.ArgumentParser()
parser.add_argument('--output',type=Path,default=root/'dda-mirage-external-20261117')
parser.add_argument('--seed',type=int,default=20261119)
parser.add_argument('--per-stratum',type=int,default=50)
args=parser.parse_args()
out=args.output
out.mkdir(parents=True,exist_ok=True)
repo='Yunncheng/Mirage-Test'
def get(url):
 for attempt in range(4):
  try:
   with urllib.request.urlopen(url,timeout=60) as r:return r.read(),r.headers.get('Link','')
  except Exception:
   if attempt==3:raise
   time.sleep(2**attempt)
info=json.loads(get('https://huggingface.co/api/datasets/'+repo)[0])
revision=info['sha']
base='https://huggingface.co/datasets/'+repo+'/resolve/'+revision+'/'
readme=get(base+'README.md')[0];(out/'SOURCE_README.md').write_bytes(readme)

def listing(path):
 url='https://huggingface.co/api/datasets/'+repo+'/tree/'+revision+'/'+urllib.parse.quote(path,safe='/')+'?limit=1000'
 rows=[]
 while url:
  raw,link=get(url);rows.extend(json.loads(raw));url=''
  for part in link.split(','):
   if 'rel="next"' in part:url=part.split('<')[1].split('>')[0]
 return [r['path'] for r in rows if r['type']=='file' and r['path'].lower().endswith(('.jpg','.png','.webp','.jpeg'))]
known_ids=set();known_pixels=set();known_dhash=set()
for p in list(root.rglob('manifest.json'))+list(root.rglob('report.json')):
 try:data=json.loads(p.read_text())
 except Exception:continue
 for r in walk(data):
  if r.get('pixel_sha256'):known_pixels.add(r['pixel_sha256'])
  if r.get('dhash') is not None:known_dhash.add(int(r['dhash']))
  if r.get('id'):known_ids.add(r['id'])
categories=['Animal','Human','Object','Scene']
# Discover available generator directories at the pinned revision.
generators=[r['path'].split('/')[-1] for r in json.loads(get('https://huggingface.co/api/datasets/'+repo+'/tree/'+revision+'/Animal/1_fake')[0]) if r['type']=='directory']
paths=[c+'/0_real' for c in categories]+[c+'/1_fake/'+g for c in categories for g in sorted(generators)]
with cf.ThreadPoolExecutor(max_workers=6) as pool:pools=dict(zip(paths,pool.map(listing,paths)))
rng=random.Random(args.seed)
for pool in pools.values():rng.shuffle(pool)
# Freeze order of candidates before retrieving image content; alternate categories and generator groups.
candidates=[]
for c in categories:
 candidates.extend((p,0,c,'genuine') for p in pools[c+'/0_real'])
 mixed=[list(pools[c+'/1_fake/'+g]) for g in sorted(generators)]
 for i in range(max(map(len,mixed))):
  for g,pool in zip(sorted(generators),mixed):
   if i<len(pool):candidates.append((pool[i],1,c,g))
# Bounded oversampling permits duplicate exclusions without downloading whole dataset.
chosen=[];quota=Counter()
for row in candidates:
    key=(row[2],row[1])
    if quota[key]<args.per_stratum+20:chosen.append(row);quota[key]+=1

def fetch(row):
    try:return row,get(base+urllib.parse.quote(row[0],safe='/'))[0]
    except Exception:return row,None
pool=cf.ThreadPoolExecutor(max_workers=6)
counts=Counter();selected=[];rejected=Counter();image_entries=[]
for (path,label,category,generator),raw in pool.map(fetch,chosen):
 if counts[category,label]>=args.per_stratum:continue
 try:
  if raw is None:raise ValueError('download failed')
  with Image.open(io.BytesIO(raw)) as source:im=ImageOps.exif_transpose(source).convert('RGB')
  pix=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest();h=dhash(im)
 except Exception:
  rejected['download_or_decode_failed']+=1;continue
 if path in known_ids or pix in known_pixels:
  rejected['known_or_duplicate']+=1;continue
 if any((h^old).bit_count()<=3 for old in known_dhash):
  rejected['near_duplicate_dhash']+=1;continue
 row=dict(id=path,member=path,label=label,category=category,generator=generator,
          pixel_sha256=pix,dhash=str(h),sha256=hashlib.sha256(raw).hexdigest())
 selected.append(row);image_entries.append((path,raw));counts[category,label]+=1
 known_pixels.add(pix);known_dhash.add(h)
 if len(selected)%25==0:print('Downloaded',len(selected),'/'+str(args.per_stratum*8),flush=True)
 if len(selected)==args.per_stratum*8:break
pool.shutdown(wait=True)
assert len(selected)==args.per_stratum*8,counts
archive=out/'images.zip'
with ZipFile(archive,'w') as z:
 for path,raw in image_entries:z.writestr(path,raw)
manifest=dict(dataset=repo,dataset_revision=revision,source_url='https://huggingface.co/datasets/'+repo,
    license='MIT (publisher dataset card)',seed=args.seed,archive=str(archive.resolve()),
    archive_sha256=hashlib.sha256(archive.read_bytes()).hexdigest(),
    checkpoint_sha256=SHA256,cutoff=CUTOFF,preprocessing=PREPROCESSING,
    selected=selected,exclusions=dict(rejected),selection=str(args.per_stratum)+' per label per category; fake generators interleaved',
    prior_local_overlap_screened=True,pretrained_training_overlap='unknown')
(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
# Create four ordinary adapter predictions for numerical parity checks before batched continuation.
import torch
from dda_detector import DDADetector
torch.set_num_threads(4);detector=DDADetector()
with (out/'predictions.jsonl').open('w') as log:
 for row,(_,raw) in zip(selected[:4],image_entries[:4]):
  with Image.open(io.BytesIO(raw)) as source:im=ImageOps.exif_transpose(source).convert('RGB')
  score=detector.predict(im)['deepfake_score']
  log.write(json.dumps(dict(row,score=score,flagged=score>=CUTOFF))+'\n');log.flush()
print('Ready',out,dict(counts),'rejected',dict(rejected),flush=True)
