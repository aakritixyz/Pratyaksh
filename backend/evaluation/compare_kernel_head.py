"""Evaluate a nonlinear candidate on cached OpenFake DDA features, without changing production."""
import argparse
import json
from pathlib import Path

import numpy as np
from sklearn.kernel_approximation import Nystroem
from sklearn.linear_model import LogisticRegression
from threadpoolctl import threadpool_limits

from evaluation.train_dda_openfake_head import SEED, cutoff_at_false_alarm_budget, metrics


def compare(root):
    manifest = json.loads((root / "manifest.json").read_text())

    def split(name):
        rows = manifest[name]
        progress = json.loads((root / (name + "-progress.json")).read_text())
        if progress["completed"] != len(rows):
            raise ValueError("Incomplete cached features for " + name)
        return np.load(root / (name + "-features.npy")), [r["label"] for r in rows]

    train, labels = split("train")
    mean, std = train.mean(axis=0), train.std(axis=0).clip(.05)
    kernel = Nystroem(kernel="rbf", gamma=1/train.shape[1], n_components=768, random_state=SEED)
    mapped = kernel.fit_transform((train - mean) / std)
    model = LogisticRegression(C=10, max_iter=1000, random_state=SEED).fit(mapped, labels)

    def predict(name):
        x, y = split(name)
        return y, model.predict_proba(kernel.transform((x - mean) / std))[:, 1]

    y, scores = predict("tuning")
    cutoff = cutoff_at_false_alarm_budget(y, scores)
    report = {"method": "RBF Nystroem 768 + logistic regression C=10", "seed": SEED,
              "training_images": len(labels), "cutoff": cutoff, "tuning": metrics(y, scores, cutoff)}
    y, scores = predict("confirmation")
    report["confirmation"] = metrics(y, scores, cutoff)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    with threadpool_limits(limits=3):
        print(json.dumps(compare(args.cache), indent=2))
