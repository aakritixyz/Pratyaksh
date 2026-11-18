"""Train a small DDA classifier; freeze encoder and keep confirmation images untouched."""
import argparse,hashlib,io,json,math,random,sys,time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import torch
from PIL import Image,ImageOps
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from dda_detector import DDADetector,CUTOFF,SHA256,PREPROCESSING

ROOT=Path(__file__).resolve().parents[1]
SEED=20261118

def metrics(labels,scores,cutoff):
    y=np.asarray(labels,dtype=bool);pred=np.asarray(scores)>=cutoff
    tp=int(sum(y&pred));fp=int(sum(~y&pred));tn=int(sum(~y&~pred));fn=int(sum(y&~pred))
    n=len(y);p=(tp+tn)/n;z=1.95996398454
    center=(p+z*z/(2*n))/(1+z*z/n);half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    return dict(n=n,tp=tp,fp=fp,tn=tn,fn=fn,accuracy=p,balanced_accuracy=(tp/(tp+fn)+tn/(tn+fp))/2,
        recall_synthetic=tp/(tp+fn),false_alarm_rate=fp/(fp+tn),auc=float(roc_auc_score(y,scores)),accuracy_wilson_95=[center-half,center+half])

def cutoff_at_false_alarm_budget(y,scores):
    real=np.sort(np.asarray(scores)[np.asarray(y)==0])[::-1]
    return float(np.nextafter(real[math.floor(.10*len(real))],np.inf))

def atomic_json(path,value):
    temp=path.with_suffix('.tmp');temp.write_text(json.dumps(value,indent=2,allow_nan=False));temp.replace(path)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--manifest',type=Path,required=True)
    parser.add_argument('--output',type=Path,required=True);parser.add_argument('--batch-size',type=int,default=8)
    args=parser.parse_args();out=args.output;out.mkdir(parents=True,exist_ok=True)
    source=json.loads(args.manifest.read_text());train=source['train'];development=source['development']
    rng=random.Random(SEED);tune=[];confirmation=[]
    for label in (0,1):
        pool=[r for r in development if r['label']==label];rng.shuffle(pool)
        tune.extend(pool[:len(pool)//2]);confirmation.extend(pool[len(pool)//2:])
    rng.shuffle(tune);rng.shuffle(confirmation)
    assert len(train)==10000 and len(tune)==len(confirmation)==1000
    assert not ({r['prompt_group'] for r in train}&{r['prompt_group'] for r in development})
    config=dict(source_manifest_sha256=hashlib.sha256(args.manifest.read_bytes()).hexdigest(),
        checkpoint_sha256=SHA256,seed=SEED,preprocessing=PREPROCESSING,
        method='Frozen pretrained DDA encoder; supervised logistic classification head',
        train=train,tuning=tune,confirmation=confirmation)
    manifest=out/'manifest.json'
    if manifest.exists():assert json.loads(manifest.read_text())==config,'Resume configuration differs'
    else:atomic_json(manifest,config)
    torch.set_num_threads(4);torch.manual_seed(SEED);np.random.seed(SEED)
    detector=DDADetector();detector._load()
    from dda_runtime.lora import LoRALinear
    with torch.no_grad():
        for parent in list(detector.model.modules()):
            for name,child in list(parent.named_children()):
                if isinstance(child,LoRALinear):
                    child.original_layer.weight.add_(child.lora.lora_B@child.lora.lora_A,alpha=child.lora.alpha/child.lora.rank)
                    setattr(parent,name,child.original_layer)
    def decode(row):
        raw=(ROOT/row['path']).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=row['sha256']:raise ValueError('Training image changed: '+row['id'])
        with Image.open(io.BytesIO(raw)) as image:return detector.preprocess(ImageOps.exif_transpose(image).convert('RGB'))
    # Use the target device's faster precision only after a small numeric comparison.
    probe=torch.stack([decode(row) for row in train[:8]]).to(detector.device)
    with torch.inference_mode():baseline=detector.model(probe).float().sigmoid().flatten().cpu()
    precision='float32'
    parity=None
    if detector.device=='mps':
        detector.model.half()
        with torch.inference_mode():half=detector.model(probe.half()).float().sigmoid().flatten().cpu()
        parity=float((half-baseline).abs().max())
        if parity<=.005:precision='float16'
        else:detector.model.float()
    if detector.device=='mps':torch.mps.empty_cache()
    decode_pool=ThreadPoolExecutor(max_workers=4)
    atomic_json(out/'runtime.json',dict(device=detector.device,precision=precision,probe_max_score_difference=parity,
        backbone_frozen=True,lora_merged_for_inference=True))
    print('Feature extraction',detector.device,precision,'numeric difference',parity,flush=True)
    def encode(rows,phase):
        count=len(rows);features_path=out/(phase+'-features.npy');logit_path=out/(phase+'-logits.npy');state_path=out/(phase+'-progress.json')
        if state_path.exists():
            state=json.loads(state_path.read_text());assert state['precision']==precision
            completed=state['completed'];x=np.load(features_path,mmap_mode='r+');logits=np.load(logit_path,mmap_mode='r+')
        else:
            completed=0;x=np.lib.format.open_memmap(features_path,mode='w+',dtype='float32',shape=(count,1024))
            logits=np.lib.format.open_memmap(logit_path,mode='w+',dtype='float32',shape=(count,))
        started=time.perf_counter()
        for offset in range(completed,count,args.batch_size):
            batch=rows[offset:offset+args.batch_size]
            tensor=torch.stack(list(decode_pool.map(decode,batch))).to(detector.device)
            if precision=='float16':tensor=tensor.half()
            with torch.inference_mode():f,l=detector.model(tensor,return_feature=True)
            end=offset+len(batch);x[offset:end]=f.float().cpu().numpy();logits[offset:end]=l.float().flatten().cpu().numpy()
            if end%80==0 or end==count:
                x.flush();logits.flush();atomic_json(state_path,dict(completed=end,total=count,precision=precision))
                print(phase,end,'/',count,'elapsed',round(time.perf_counter()-started),'s',flush=True)
        return np.asarray(x),np.asarray(logits)
    x,l=encode(train,'train');v,lv=encode(tune,'tuning')
    y=np.array([r['label'] for r in train]);yv=np.array([r['label'] for r in tune])
    mean=x.mean(axis=0);std=x.std(axis=0).clip(.05)
    xn=(x-mean)/std;vn=(v-mean)/std
    trials=[];models=[]
    for strength in (.001,.01,.1,1):
        model=LogisticRegression(C=strength,max_iter=1000,random_state=SEED)
        model.fit(xn,y)
        if int(model.n_iter_[0])>=1000:raise RuntimeError('Classifier did not converge')
        scores=model.predict_proba(vn)[:,1];threshold=cutoff_at_false_alarm_budget(yv,scores)
        result=metrics(yv,scores,threshold)
        trials.append(dict(regularization_c=strength,cutoff=threshold,metrics=result))
        models.append(model);print('Tuning',strength,result,flush=True)
    best=max(range(len(trials)),key=lambda i:(trials[i]['metrics']['recall_synthetic'],trials[i]['metrics']['auc'],-trials[i]['regularization_c']))
    winner=models[best];chosen=trials[best]
    # Freeze the learned head and threshold before accessing confirmation features.
    checkpoint=out/'dda-openfake-head.pt'
    torch.save(dict(weight=torch.tensor(winner.coef_,dtype=torch.float32),bias=torch.tensor(winner.intercept_,dtype=torch.float32),
        feature_mean=torch.from_numpy(mean),feature_std=torch.from_numpy(std),cutoff=chosen['cutoff'],
        backbone_sha256=SHA256,preprocessing=PREPROCESSING,feature_precision=precision),checkpoint)
    atomic_json(out/'selection.json',dict(trials=trials,chosen=chosen,checkpoint_sha256=hashlib.sha256(checkpoint.read_bytes()).hexdigest()))
    print('Head trained and cutoff locked; scoring confirmation split',flush=True)
    xt,lt=encode(confirmation,'confirmation');yt=np.array([r['label'] for r in confirmation])
    scores=winner.predict_proba((xt-mean)/std)[:,1]
    baseline_scores=torch.from_numpy(lt.copy()).sigmoid().numpy()
    report=dict(training_images=len(train),tuning_images=len(tune),confirmation_images=len(confirmation),
        training_method=config['method'],feature_precision=precision,selected=chosen,
        confirmation=dict(candidate=metrics(yt,scores,chosen['cutoff']),pretrained_dda=metrics(yt,baseline_scores,CUTOFF)),
        checkpoint_sha256=hashlib.sha256(checkpoint.read_bytes()).hexdigest(),
        limitations=['Confirmation images are a within-OpenFake holdout, not a separate external dataset.',
            'Training changes only the classifier; the pretrained encoder is frozen.',
            'Input images are Hugging Face rendered assets, and may be re-encoded or resized.',
            'Source/identity overlap beyond recorded pixel hashes and prompt grouping is unverified.',
            'A fresh external test is required before claiming improved generalisation.'],
        predictions=[dict(id=r['id'],label=r['label'],generator=r['generator'],candidate=float(s),pretrained_dda=float(b)) for r,s,b in zip(confirmation,scores,baseline_scores,strict=True)])
    atomic_json(out/'report.json',report)
    decode_pool.shutdown()
    print('FINAL',json.dumps(report['confirmation']),flush=True)

if __name__=='__main__':main()
