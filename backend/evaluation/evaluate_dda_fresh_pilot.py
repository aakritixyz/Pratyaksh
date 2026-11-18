"""Frozen DDA pilot: exclude recorded previous samples, then score fresh archive images."""
import argparse, csv, hashlib, io, json, math, random, sys, time
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile

import torch
from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dda_detector import DDADetector, CUTOFF, SHA256, PREPROCESSING


def walk(value):
    if isinstance(value, dict):
        yield value
        for child in value.values(): yield from walk(child)
    elif isinstance(value, list):
        for child in value: yield from walk(child)


def dhash(image):
    pixels=list(image.convert('L').resize((9,8),Image.Resampling.LANCZOS).getdata())
    return sum(int(pixels[y*9+x]>pixels[y*9+x+1]) << (y*8+x) for y in range(8) for x in range(8))


def metrics(rows):
    tp=sum(r['label']==1 and r['flagged'] for r in rows)
    tn=sum(r['label']==0 and not r['flagged'] for r in rows)
    fp=sum(r['label']==0 and r['flagged'] for r in rows)
    fn=sum(r['label']==1 and not r['flagged'] for r in rows)
    n=len(rows)
    if not n: return {'n':0}
    p=(tp+tn)/n; z=1.95996398454
    center=(p+z*z/(2*n))/(1+z*z/n)
    half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    return dict(n=n,tp=tp,tn=tn,fp=fp,fn=fn,accuracy=p,
        accuracy_wilson_95=[center-half,center+half],
        recall_synthetic=tp/(tp+fn) if tp+fn else None,
        false_alarm_rate=fp/(fp+tn) if fp+tn else None)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--archive',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--per-class',type=int,default=500)
    args=parser.parse_args()
    out=args.output;out.mkdir(parents=True,exist_ok=False)
    root=Path(__file__).resolve().parent/'results'
    used_ids=set(); used_pixels=set(); used_dhash=set(); records=[]
    sources=list(root.rglob('manifest.json'))+list(root.rglob('report.json'))
    confirmation=Path('/tmp/pratyaksh-dda/arena-confirmation/manifest.json')
    if confirmation.exists():sources.append(confirmation)
    for path in sources:
        try: value=json.loads(path.read_text())
        except (ValueError,OSError):continue
        for row in walk(value):
            if row.get('pixel_sha256'):used_pixels.add(row['pixel_sha256'])
            if row.get('dhash') is not None:used_dhash.add(int(row['dhash']))
            for key in ('id','member','path','filename'):
                if isinstance(row.get(key),str):used_ids.add(row[key]);used_ids.add(Path(row[key]).name)
        records.append(str(path))
    rng=random.Random(20261118)
    exclusions=Counter();selected=[]; selected_pixels=set();selected_dhash=set()
    with args.archive.open('rb') as stream:archive_hash=hashlib.file_digest(stream,'sha256').hexdigest()
    with ZipFile(args.archive) as archive:
        metadata=next(n for n in archive.namelist() if n.endswith('/images_metadata.csv'))
        prefix=metadata.split('/',1)[0]+'/'
        rows=list(csv.DictReader(io.StringIO(archive.read(metadata).decode('utf-8-sig'))))
        pools=defaultdict(list)
        for row in rows:pools[(int(row['is_ai'].lower()=='true'),row['category'])].append(row)
        for pool in pools.values():rng.shuffle(pool)
        for label in (0,1):
            count=0;categories=sorted(c for l,c in pools if l==label)
            while count<args.per_class and any(pools[label,c] for c in categories):
                for category in categories:
                    if count>=args.per_class:break
                    pool=pools[label,category]
                    if not pool:continue
                    row=pool.pop();member=prefix+row['filename']
                    if row['id'] in used_ids or member in used_ids or Path(member).name in used_ids:
                        exclusions['prior_identifier']+=1;continue
                    try:
                        with Image.open(io.BytesIO(archive.read(member))) as decoded:
                            image=ImageOps.exif_transpose(decoded).convert('RGB')
                        digest=hashlib.sha256(str(image.size).encode()+image.tobytes()).hexdigest()
                        h=dhash(image)
                    except Exception:
                        exclusions['decode_failed_during_selection']+=1;continue
                    if digest in used_pixels or digest in selected_pixels:
                        exclusions['duplicate_pixels']+=1;continue
                    if any((h^prior).bit_count()<=3 for prior in used_dhash|selected_dhash):
                        exclusions['near_duplicate_dhash']+=1;continue
                    selected.append(dict(row,member=member,label=label,pixel_sha256=digest,dhash=str(h)))
                    selected_pixels.add(digest);selected_dhash.add(h);count+=1
    manifest=dict(archive=str(args.archive),archive_sha256=archive_hash,checkpoint_sha256=SHA256,
        cutoff=CUTOFF,preprocessing=PREPROCESSING,seed=20261118,selected=selected,
        requested_per_class=args.per_class,exclusions=dict(exclusions),previous_records=records)
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2))
    print('Frozen selection',len(selected),dict(Counter(r['label'] for r in selected)),dict(exclusions),flush=True)
    if not selected:
        raise ValueError('No eligible fresh images selected; evaluation aborted')
    torch.set_num_threads(4)
    detector=DDADetector();detector._load()
    predictions=[];start=time.perf_counter()
    with ZipFile(args.archive) as archive, (out/'predictions.jsonl').open('w') as log:
        for row in selected:
            try:
                with Image.open(io.BytesIO(archive.read(row['member']))) as decoded:
                    image=ImageOps.exif_transpose(decoded).convert('RGB')
                score=detector.predict(image)['deepfake_score']
                if not math.isfinite(score) or not 0<=score<=1:raise ValueError('Invalid score')
                result=dict(row,score=score,flagged=score>=CUTOFF)
            except Exception as exc:
                result=dict(row,error=type(exc).__name__)
            predictions.append(result);log.write(json.dumps(result)+'\n');log.flush()
            if len(predictions)%25==0:print('Scored',len(predictions),'/',len(selected),'elapsed',round(time.perf_counter()-start),'s',flush=True)
    scored=[r for r in predictions if 'score' in r]
    report=dict(checkpoint_sha256=SHA256,cutoff=CUTOFF,preprocessing=PREPROCESSING,
        selected=len(selected),scored=len(scored),failed=len(selected)-len(scored),
        metrics=metrics(scored),by_category={key:metrics([r for r in scored if r['category']==key]) for key in sorted({r['category'] for r in scored})},
        by_generator={key:metrics([r for r in scored if (r['generator'] or 'genuine')==key]) for key in sorted({r['generator'] or 'genuine' for r in scored})},
        elapsed_seconds=time.perf_counter()-start,
        limitations=['This dataset was used in earlier model selection. These images are fresh relative to recorded local samples, but this is not a new external dataset.',
            'Training-set overlap with the pretrained DDA checkpoint is unknown.',
            'Exact pixels and dHash screening do not guarantee identity or source independence.',
            'Confidence interval assumes independent samples; related images can make it optimistic.',
            'Labels are supplied by the benchmark, not independently verified. Failed samples are excluded from accuracy and reported separately.'])
    (out/'report.json').write_text(json.dumps(report,indent=2,allow_nan=False))
    print('FINAL',json.dumps(report),flush=True)

if __name__=='__main__':main()
