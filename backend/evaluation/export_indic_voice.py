"""Export our locally fitted scikit-learn voice head as portable JSON coefficients."""
import argparse
import json
from pathlib import Path
import joblib
from sklearn.svm import SVC


def export(run, output):
    head = joblib.load(run / "local-research-head.joblib")
    model = head["model"]
    scaler = head["scaler"]
    cols = head["columns"]
    bundle = dict(feature_version="aasist-lfcc-v1", aasist_weights_sha256=head["backbone"],
                  preprocessing="ffmpeg-mono-16khz-first64600-repeat-v1", positive_label="synthetic",
                  feature_slice=[cols.start,cols.stop], decision_cutoff=head["cutoff"],
                  mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),intercept=float(model.intercept_[0]))
    if isinstance(model, SVC):
        bundle.update(classifier="rbf",support_vectors=model.support_vectors_.tolist(),
                      weights=model.dual_coef_[0].tolist(),gamma=float(model._gamma))
    else:
        bundle.update(classifier="linear",weights=model.coef_[0].tolist())
    output.write_text(json.dumps(bundle,indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("local_run",type=Path)
    parser.add_argument("output",type=Path)
    args=parser.parse_args()
    export(args.local_run,args.output)
