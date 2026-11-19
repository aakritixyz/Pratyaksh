"""Run the bundled Hindi/Hinglish research head locally on one audio file."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch

from audio_probe import AASISTProbe, WEIGHTS_SHA256, decode_audio
from evaluation.indic_voice_features import features


def score(probe, head, raw):
    if head["aasist_weights_sha256"] != WEIGHTS_SHA256 or head["feature_version"] != "aasist-lfcc-v1":
        raise ValueError("Incompatible AASIST feature extractor")
    samples, _ = decode_audio(raw)
    x = features(probe, samples)
    start, stop = head.get("feature_slice", [None, None])
    z = (x[slice(start,stop)] - head["mean"]) / head["scale"]
    if head.get("classifier", "linear") == "rbf":
        distances = np.square(np.asarray(head["support_vectors"]) - z).sum(axis=1)
        z = np.exp(-head["gamma"] * distances)
    margin = float(z @ head["weights"] + head["intercept"])
    return {"margin": margin, "synthetic_signal": margin >= head["decision_cutoff"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("audio", type=Path)
    parser.add_argument("--checkpoint", type=Path,
                        default=Path(__file__).resolve().parents[1] / "checkpoints/indic-voice-bandwidth.json")
    args = parser.parse_args()
    torch.set_num_threads(2)
    probe = AASISTProbe()
    probe._load()
    print(json.dumps(score(probe, json.loads(args.checkpoint.read_text()), args.audio.read_bytes()),indent=2))
