"""Re-score the exact public Hindi and Hinglish pilot clips from their pinned hashes.

Download only the rows in the predictions manifest. Originals are held in memory.
Requires the normal AASIST backend dependencies and model assets.
"""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from audio_probe import AASISTProbe

def read_url(url):
    with urlopen(url, timeout=45) as stream:
        return stream.read()


def media_url(row):
    source = row["source"]
    if source.startswith("BhashaBluff/"):
        return "https://drive.usercontent.google.com/download?" + urlencode(
            {"id": row["id"], "export": "download", "confirm": "t"})
    if source == "Trelis/CoSHE-500":
        query = urlencode({"dataset": source, "config": "default", "split": "eval",
                           "offset": row["id"], "length": 1})
        item = json.loads(read_url("https://datasets-server.huggingface.co/rows?" + query))
        return item["rows"][0]["row"]["audio"][0]["src"]
    repo, revision = source.split("@")
    return f'https://huggingface.co/datasets/{repo}/resolve/{revision}/{row["id"]}'


def evaluate(rows):
    probe = AASISTProbe()
    measured = []
    for row in rows:
        entry = {key: row[key] for key in ("id", "source", "sha256", "label")}
        try:
            raw = read_url(media_url(row))
            if hashlib.sha256(raw).hexdigest() != row["sha256"]:
                raise ValueError("Published bytes differ from the original pilot")
            entry["score"] = probe.probe(raw)["model"]["spoof_score"]
        except (OSError, ValueError, RuntimeError) as error:
            entry["error"] = str(error)
        measured.append(entry)
    return measured


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    print(json.dumps(evaluate(json.loads(args.manifest.read_text())), indent=2))
