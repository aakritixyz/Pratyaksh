"""Bounded OpenFake core/train rendered-image subset, with grouped development holdout."""
import concurrent.futures as cf
from collections import Counter
import hashlib,io,json,random,time,urllib.request,urllib.parse
from pathlib import Path
from PIL import Image,ImageOps
from evaluate_dda_fresh_pilot import walk,dhash

REPO='ComplexDataLab/OpenFake'
REV='00b2f0ae3f5f7684c4b00f794f4c500076a9355d'
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/datasets/openfake-core-balanced-20261117'
OUT.mkdir(parents=True,exist_ok=True);(OUT/'images').mkdir(exist_ok=True)
MAX_BYTES=15*1024**3
SEED=20261120

def get(url):
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url,timeout=45) as r:return r.read()
        except Exception:
            if attempt==3:raise
            time.sleep(2**attempt)

info=json.loads(get('https://huggingface.co/api/datasets/'+REPO))
assert info['sha']==REV,'Revision changed; pin a new review explicitly.'
(OUT/'SOURCE_README.md').write_bytes(get('https://huggingface.co/datasets/'+REPO+'/raw/'+REV+'/README.md'))
known_pixels=set();known_original=set();known_dhash=set()
for p in (ROOT/'evaluation/results').rglob('manifest.json'):
    try:data=json.loads(p.read_text())
    except Exception:continue
    for row in walk(data):
        if row.get('pixel_sha256'):known_pixels.add(row['pixel_sha256'])
        for key in ('sha256','image_sha256'):
            if row.get(key):known_original.add(row[key])
        if row.get('dhash') is not None:known_dhash.add(int(row['dhash']))
# Full previous test manifest sets are excluded; accepted new samples are deduplicated below.
def page(offset):
    u='https://datasets-server.huggingface.co/rows?'+urllib.parse.urlencode(dict(dataset=REPO,config='core',split='train',offset=offset,length=100))
    data=json.loads(get(u));items=[]
    for item in data['rows']:
        row=item['row'];src=row['image']['src']
        assert '/'+REV+'/' in src and '/core/train/' in src,'Unexpected source revision or split'
        assert row['label'] in ('real','fake'),row['label']
        items.append(dict(row,index=item['row_idx'],url=src,label=int(row['label']=='fake')))
    return items

def fetch(row):
    try:
        raw=get(row['url'])
        if len(raw)>25*1024**2:return row,None,'image_byte_limit'
        with Image.open(io.BytesIO(raw)) as source:
            source.load();image=ImageOps.exif_transpose(source).convert('RGB')
        pix=hashlib.sha256(str(image.size).encode()+image.tobytes()).hexdigest()
        h=dhash(image)
        data=dict(id=row['row_id'],source_row_index=row['index'],label=row['label'],generator=row['model'],
            prompt_group=hashlib.sha256(row['prompt'].strip().lower().encode()).hexdigest(),
            original_image_sha256=row['image_sha256'],sha256=hashlib.sha256(raw).hexdigest(),
            pixel_sha256=pix,dhash=str(h),width=image.width,height=image.height,
            path=str((OUT/'images'/(row['row_id']+'.jpg')).relative_to(ROOT)),size_bytes=len(raw))
        return data,raw,None
    except Exception as e:return {'id':row['row_id'],'label':row['label']},None,type(e).__name__

rng=random.Random(SEED)
# Spread acquisition across the split instead of taking its first rows.
offsets=rng.sample(range(0,2300034-100,100),600)
records=[];counts=Counter();rejected=Counter();seen_ids=set();seen_groups=set();new_hashes=[];byte_count=0
checkpoint=OUT/'acquisition.jsonl'
if checkpoint.exists():
    for line in checkpoint.read_text().splitlines():
        r=json.loads(line);records.append(r);counts[r['phase'],r['label']]+=1;seen_ids.add(r['id']);seen_groups.add(r['prompt_group']);new_hashes.append(int(r['dhash']));byte_count+=r['size_bytes'];known_pixels.add(r['pixel_sha256'])
print('Starting/resuming',len(records),'images',dict(counts),flush=True)
with checkpoint.open('a') as log,cf.ThreadPoolExecutor(max_workers=6) as meta_pool,cf.ThreadPoolExecutor(max_workers=64) as image_pool:
    for chunk_start in range(0,len(offsets),12):
        if all(counts[phase,label]>=target for phase,target in [('train',5000),('development',1000)] for label in (0,1)):break
        pools=list(meta_pool.map(page,offsets[chunk_start:chunk_start+12]))
        candidates=[]
        for row in [r for pool in pools for r in pool]:
            label=row['label']
            if row['row_id'] in seen_ids or row['image_sha256'] in known_original:continue
            if counts['train',label]>=5000 and counts['development',label]>=1000:continue
            candidates.append(row)
        rng.shuffle(candidates)
        for data,raw,error in image_pool.map(fetch,candidates):
            if error:rejected[error]+=1;continue
            label=data['label']
            # Random group assignment is stable across restarts; a source prompt never crosses splits.
            phase='development' if int(data['prompt_group'][:8],16)%6==0 else 'train'
            target=1000 if phase=='development' else 5000
            if counts[phase,label]>=target:continue
            if data['id'] in seen_ids or data['pixel_sha256'] in known_pixels or data['prompt_group'] in seen_groups:
                rejected['duplicate_or_shared_prompt']+=1;continue
            h=int(data['dhash'])
            if any((h^old).bit_count()<=3 for old in known_dhash) or any((h^old).bit_count()<=3 for old in new_hashes):
                rejected['near_duplicate']+=1;continue
            if byte_count+len(raw)>MAX_BYTES:raise RuntimeError('15 GiB subset limit reached; progress is preserved')
            (ROOT/data['path']).write_bytes(raw)
            data['phase']=phase
            log.write(json.dumps(data)+'\n');log.flush()
            records.append(data);counts[phase,label]+=1;byte_count+=len(raw)
            seen_ids.add(data['id']);seen_groups.add(data['prompt_group']);known_pixels.add(data['pixel_sha256']);new_hashes.append(h)
            if len(records)%100==0:print('Saved',len(records),'/12000',dict(counts),'MiB',round(byte_count/1024**2),flush=True)
        print('Metadata pages processed',chunk_start+12,'saved',len(records),'rejected',dict(rejected),flush=True)
manifest=dict(dataset=REPO,revision=REV,source_split='core/train',seed=SEED,
    representation='Hugging Face dataset-server rendered image assets; not original parquet bytes',
    license='CC-BY-NC-4.0; publisher source card retained',
    train=[r for r in records if r['phase']=='train'],development=[r for r in records if r['phase']=='development'],
    downloaded_bytes=byte_count,rejected=dict(rejected),
    generator_counts=dict(Counter(r['generator'] for r in records)),
    test='No test split downloaded. Earlier evaluated samples excluded where recorded hashes permit.',
    limits=['Prompt grouping and dHash screening do not guarantee identity/source independence.',
            'Image endpoint may re-encode or resize images. Original image hash is metadata, not a hash of downloaded bytes.',
            'No training performed by this acquisition script.'])
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
assert all(counts[p,l]==n for p,n in [('train',5000),('development',1000)] for l in (0,1)),counts
print('COMPLETE',dict(counts),'bytes',byte_count,'generators',manifest['generator_counts'],flush=True)
