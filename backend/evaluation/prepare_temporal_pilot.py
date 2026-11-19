"""Pair ten genuine utterances with their HQ swaps for each of six VidTIMIT speakers.

Place the official subject ZIPs and DeepfakeTIMIT.tar.gz in the input directory.
Use the same H.264 normalization for both classes. Split on both identities.
"""
import argparse
import json
from pathlib import Path
import tarfile

from evaluation.prepare_deepfaketimit import DEEPFAKE_ARCHIVE_MD5, md5_file
from evaluation.prepare_deepfaketimit_video import _write_genuine_videos, _write_manipulated_video

SUBJECTS = {"fadg0": "train", "faks0": "train", "mccs0": "train",
            "mcem0": "development", "fcft0": "test", "mdab0": "test"}


def prepare(source, output):
    archive = source / "DeepfakeTIMIT.tar.gz"
    if md5_file(archive) != DEEPFAKE_ARCHIVE_MD5:
        raise ValueError("The archive does not match the official checksum")
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    identities = set()
    with tarfile.open(archive) as tar:
        members = tar.getmembers()
        for subject, split in SUBJECTS.items():
            prefix = f"DeepfakeTIMIT/higher_quality/{subject}/"
            clips = [m for m in members if m.name.startswith(prefix) and m.name.endswith(".avi")]
            partners = {Path(m.name).stem.split("-video-")[1] for m in clips}
            if len(clips) != 10 or len(partners) != 1 or identities.intersection(partners | {subject}):
                raise ValueError("Unexpected utterances or overlapping identities for " + subject)
            identities.update(partners | {subject})
            group = subject + "-" + partners.pop()
            originals = dict(_write_genuine_videos(source / (subject + ".zip"), subject, output))
            for member in clips:
                utterance = Path(member.name).stem.split("-video-")[0]
                fake = output / f"fake-{subject}-{utterance}.mp4"
                _write_manipulated_video(tar, member, fake)
                for label, path in enumerate((originals.pop(utterance), fake)):
                    rows.append(dict(path=path.name, label=label, split=split, group_id=group))
            if originals:
                raise ValueError("Unpaired recordings")
    (output / "manifest.json").write_text(json.dumps(rows, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.output)
