"""Fit a research voice classifier on frozen AASIST embeddings and acoustic features."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
import torch

from evaluation.indic_voice_features import features
from audio_probe import AASISTProbe, WEIGHTS_SHA256, decode_audio, prepare_aasist_input


def collect(manifest, cache, augment_bandwidth):
    from scipy.signal import resample_poly
    probe = AASISTProbe()
    probe._load()
    seen = {}
    exclusions = []
    rows, vectors = [], []
    entries = [json.loads(line) for line in manifest.read_text().splitlines()]
    # Reserve test bytes first so a duplicate can never enter fitting or tuning.
    for row in sorted(entries, key=lambda r: ("test", "development", "train").index(r["split"])):
        try:
            if "error" in row:
                raise ValueError(row["error"])
            raw = (manifest.parent / row["path"]).read_bytes()
            if hashlib.sha256(raw).hexdigest() != row["sha256"]:
                raise ValueError("File hash mismatch")
            samples, _ = decode_audio(raw)
            fingerprint = hashlib.sha256(prepare_aasist_input(samples).tobytes()).hexdigest()
            if fingerprint in seen:
                raise ValueError("Duplicate decoded opening window")
            destination = cache / (fingerprint + ".npy")
            if not destination.exists():
                vector = features(probe, samples)
                with NamedTemporaryFile(dir=cache, delete=False) as stream:
                    temporary = Path(stream.name)
                    try:
                        np.save(stream, vector)
                        stream.flush()
                        temporary.replace(destination)
                    finally:
                        temporary.unlink(missing_ok=True)
            vector = np.load(destination, allow_pickle=False)
            seen[fingerprint] = row["id"]
            rows.append(row)
            vectors.append(vector)
            if augment_bandwidth and row["split"] in {"train", "development"}:
                narrow = resample_poly(resample_poly(samples, 1, 2), 2, 1).astype("float32")
                narrow_path = cache / (fingerprint + "-8khz.npy")
                if not narrow_path.exists():
                    np.save(narrow_path, features(probe, narrow))
                vectors.append(np.load(narrow_path, allow_pickle=False))
                rows.append({**row, "variant":"8khz"})
        except (ValueError, OSError) as exc:
            exclusions.append({**row, "reason": str(exc)})
    return rows, np.stack(vectors), exclusions


def summarize(rows, predicted):
    result = {}
    for language in ("Hindi", "Hinglish"):
        indices = [i for i, row in enumerate(rows) if row["language"] == language]
        y = [rows[i]["label"] for i in indices]
        if len(set(y)) != 2:
            raise ValueError("Both classes required for " + language)
        tn, fp, fn, tp = confusion_matrix(y, predicted[indices], labels=[0, 1]).ravel().tolist()
        result[language] = dict(n=len(y), tn=tn, fp=fp, fn=fn, tp=tp, accuracy=(tp+tn)/len(y),
                                balanced_accuracy=(tp/(tp+fn)+tn/(tn+fp))/2)
    return result


def train(manifest, output, augment_bandwidth=False):
    import joblib
    output.mkdir(parents=True, exist_ok=False)
    cache = manifest.parent / "aasist-lfcc-v1"
    cache.mkdir(exist_ok=True)
    torch.set_num_threads(2)
    rows, vectors, exclusions = collect(manifest, cache, augment_bandwidth)
    data = {}
    for split in ("train", "development", "test"):
        idx = [i for i, r in enumerate(rows) if r["split"] == split]
        data[split] = ([rows[i] for i in idx], vectors[idx])
    tr, x = data["train"]
    dev, xd = data["development"]
    groups = Counter((r["language"], r["label"]) for r in tr)
    weights = [len(tr)/(4*groups[r["language"],r["label"]]) for r in tr]
    y = [r["label"] for r in tr]
    best, selection = None, None
    for subset, cols in [("embedding", slice(0,160)), ("embedding+lfcc", slice(None)),
                         ("lfcc", slice(160,None))]:
        scaler = StandardScaler().fit(x[:,cols])
        for name, estimator in [("linear", LogisticRegression(C=.1,max_iter=1000)),
                                ("rbf", SVC(C=3.0,kernel="rbf"))]:
            estimator.fit(scaler.transform(x[:,cols]), y, sample_weight=np.asarray(weights))
            margins = estimator.decision_function(scaler.transform(xd[:,cols]))
            for cutoff in np.unique(np.r_[0.,margins]):
                metrics = summarize(dev, margins >= cutoff)
                scores = [m["balanced_accuracy"] for m in metrics.values()]
                rank = (min(scores), np.mean(scores), -abs(cutoff))
                if best is None or rank > best:
                    best, selection = rank, (subset, cols, name, scaler, estimator, float(cutoff), metrics)
    subset, cols, name, scaler, estimator, cutoff, dev_metrics = selection
    joblib.dump(dict(columns=cols,scaler=scaler,model=estimator,cutoff=cutoff,backbone=WEIGHTS_SHA256),
                output / "local-research-head.joblib")
    test, xt = data["test"]
    scores = estimator.decision_function(scaler.transform(xt[:,cols]))
    summary = dict(method=f"{subset} {name}", cutoff=cutoff, weights_sha256=WEIGHTS_SHA256,
                   coverage={k:len(v[0]) for k,v in data.items()}, excluded=len(exclusions),
                   development=dev_metrics, test=summarize(test,scores>=cutoff))
    for filename, value in [("summary",summary),("exclusions",exclusions),
                            ("predictions",[{**r,"margin":float(s),"prediction":int(s>=cutoff)}
                                            for r,s in zip(test,scores)])]:
        (output/(filename+".json")).write_text(json.dumps(value,indent=2)+"\n")
    print(json.dumps(summary,indent=2),flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--augment-bandwidth", action="store_true")
    args = parser.parse_args()
    train(args.manifest, args.output, args.augment_bandwidth)
