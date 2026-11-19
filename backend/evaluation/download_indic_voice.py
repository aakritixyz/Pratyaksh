"""Restore the pinned Hindi/Hinglish research clips from the experiment index."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen


def read(url):
    with urlopen(url, timeout=60) as response:
        return response.read()


def url_for(row):
    source, identifier = row["source"], row["id"]
    if source.startswith("BhashaBluff/"):
        return "https://drive.usercontent.google.com/download?" + urlencode(
            {"id": identifier, "export": "download", "confirm": "t"})
    if "@" in source:
        repo, revision = source.split("@")
        return f"https://huggingface.co/datasets/{repo}/resolve/{revision}/{identifier}"
    split = {"Trelis/CoSHE-500": "eval", "SayantanJoker/fleurs-hindi-filtered": "data"}[source]
    query = urlencode(dict(dataset=source, config="default", split=split, offset=identifier, length=1))
    items = json.loads(read("https://datasets-server.huggingface.co/rows?" + query))
    return items["rows"][0]["row"]["audio"][0]["src"]


def restore(index, destination, reserve=False):
    destination.mkdir(exist_ok=True, parents=True)
    rows = json.loads(index.read_text()) if reserve else [json.loads(line) for line in index.read_text().splitlines()]

    def download(row):
        expected_name = hashlib.sha256((row["source"] + row["id"]).encode()).hexdigest() + ".audio"
        if reserve:
            expected_name = row["sha256"] + ".external"
        if row["path"] != expected_name:
            raise ValueError("Invalid cache filename")
        path = destination / expected_name
        data = path.read_bytes() if path.exists() else read(url_for(row))
        if hashlib.sha256(data).hexdigest() != row["sha256"]:
            raise ValueError("Byte mismatch for " + row["id"])
        if not path.exists():
            path.write_bytes(data)

    with ThreadPoolExecutor(max_workers=4) as workers:
        list(workers.map(download, rows))
    (destination / ("reserve.json" if reserve else "clips.jsonl")).write_bytes(index.read_bytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--reserve",action="store_true")
    args = parser.parse_args()
    restore(args.index, args.destination, args.reserve)
