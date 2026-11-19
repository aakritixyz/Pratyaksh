"""Score additional held-out recordings at full and reduced bandwidth."""
import argparse
import hashlib
import json
from pathlib import Path

import joblib
import numpy as np
from scipy.signal import resample_poly
import torch

from audio_probe import AASISTProbe, decode_audio, prepare_aasist_input
from evaluation.indic_voice_features import features
from evaluation.train_indic_voice import summarize


def evaluate(root, run):
    torch.set_num_threads(2)
    probe = AASISTProbe()
    probe._load()
    head = joblib.load(run / "local-research-head.joblib")
    exclusions, rows = [], []
    used = set()
    for row in json.loads((root / "reserve.json").read_text()):
        try:
            raw = (root / row["path"]).read_bytes()
            if hashlib.sha256(raw).hexdigest() != row["sha256"]:
                raise ValueError("Audio checksum mismatch")
            samples, _ = decode_audio(raw)
            digest = hashlib.sha256(prepare_aasist_input(samples).tobytes()).hexdigest()
            if (root / "aasist-lfcc-v1" / (digest+".npy")).exists() or digest in used:
                raise ValueError("Opening samples already used")
            used.add(digest)
            limited = resample_poly(resample_poly(samples, 1, 2), 2, 1).astype("float32")
            for name, waveform in [("original",samples),("8khz",limited)]:
                x = features(probe, waveform)[head["columns"]][None,:]
                margin = float(head["model"].decision_function(head["scaler"].transform(x))[0])
                row[name] = {"margin":margin,"prediction":int(margin >= head["cutoff"])}
            rows.append(row)
        except ValueError as exc:
            exclusions.append({**row,"reason":str(exc)})
    metrics = {name:summarize(rows,np.array([r[name]["prediction"] for r in rows]))
               for name in ("original","8khz")}
    (run/"reserve-results.json").write_text(json.dumps(dict(metrics=metrics, predictions=rows,
                                                           exclusions=exclusions),indent=2)+"\n")
    print(json.dumps(metrics))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root",type=Path)
    parser.add_argument("run",type=Path)
    args = parser.parse_args()
    evaluate(args.root,args.run)
