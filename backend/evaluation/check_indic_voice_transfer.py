"""Compare a locally trained head with original AASIST on identical held-out audio."""
import argparse
import json
from pathlib import Path

import joblib
import numpy as np
from scipy.signal import resample_poly
import torch

from audio_probe import AASISTProbe, decode_audio
from evaluation.train_indic_voice import features, summarize


def evaluate(root, run):
    torch.set_num_threads(2)
    probe = AASISTProbe()
    probe._load()
    head = joblib.load(run / "local-research-head.joblib")
    rows = json.loads((run / "predictions.json").read_text())
    baseline, narrowband = [], []
    for row in rows:
        samples, _ = decode_audio((root / row["path"]).read_bytes())
        baseline.append(probe.predict_samples(samples)["spoof_score"] >= .5417414307594299)
        # The same operation is used for genuine and synthetic recordings.
        limited = resample_poly(resample_poly(samples, 1, 2), 2, 1).astype("float32")
        vector = features(probe, limited)[head["columns"]][None, :]
        margin = head["model"].decision_function(head["scaler"].transform(vector))[0]
        narrowband.append(margin >= head["cutoff"])
    report = {"original_aasist": summarize(rows,np.array(baseline)),
              "adapted_8khz_roundtrip": summarize(rows,np.array(narrowband))}
    (run / "transfer.json").write_text(json.dumps(report,indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("run", type=Path)
    args = parser.parse_args()
    evaluate(args.root,args.run)
