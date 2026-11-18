import sys
import unittest
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json
import subprocess
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from evaluation.evaluate_synthetic_video import choose_high_cutoff, choose_low_cutoff, metrics
from evaluation.d3_single_video_runner import resolve_device, targets
from evaluation.video_synthetic_dataset import discover, validate
from video_synthetic.d3_adapter import D3Adapter, synthetic_evidence_score
from video_synthetic.policy import classify_score
from video_synthetic.sampling import choose_window_timestamps, flatten_windows
from video_synthetic.source_indicators import WatermarkTextDetector, inspect_metadata
from video_synthetic.service import SyntheticVideoService


class SyntheticVideoTests(unittest.TestCase):
    def test_three_windows_cover_timeline_without_duplicates(self):
        windows = choose_window_timestamps(list(range(0, 9001, 100)), 9000, frames_per_window=4)
        self.assertEqual([window["name"] for window in windows], ["beginning", "middle", "end"])
        timestamps = flatten_windows(windows)
        self.assertEqual(len(timestamps), 12)
        self.assertEqual(len(set(timestamps)), 12)
        self.assertTrue(any(value < 3000 for value in timestamps))
        self.assertTrue(any(3000 <= value < 6000 for value in timestamps))
        self.assertTrue(any(value >= 6000 for value in timestamps))
        self.assertEqual([len(item["timestamps_ms"]) for item in targets(9000, 16)], [16, 16, 16])

    def test_d3_device_auto_falls_back_to_cpu(self):
        self.assertEqual(resolve_device("auto", False), "cpu")
        self.assertEqual(resolve_device("auto", True), "cuda")
        with self.assertRaisesRegex(ValueError, "CUDA is unavailable"):
            resolve_device("cuda", False)

    def test_source_indicators_are_not_verdicts(self):
        metadata = inspect_metadata({"tags": {"encoder": "Google Veo export"}})
        visible = WatermarkTextDetector(lambda _image: "Made with Veo").inspect(
            [{"timestamp_ms": 50, "image": Image.new("RGB", (100, 100))}]
        )
        self.assertEqual(metadata["declared_generator"], ["veo"])
        self.assertEqual(visible["labels"][0]["labels"], ["veo"])
        self.assertEqual(visible["labels"][0]["region"], "upper_left")
        self.assertNotIn("fake", metadata["observation"].lower())

    def test_missing_d3_is_explicit(self):
        result = D3Adapter().analyze_path("unused.mp4")
        self.assertEqual(result["status"], "unavailable")
        self.assertIsNone(result["score"])

    def test_d3_adapter_preserves_cpu_window_details(self):
        payload = {"raw_score": .012, "method_version": "test", "window_raw_scores": [.01,.02,.006],
                   "coverage": 1, "decoded_frames": 48, "device": "cpu"}
        with TemporaryDirectory() as folder:
            runner = Path(folder) / "runner.py"; runner.write_text("# test")
            completed = subprocess.CompletedProcess([], 0, json.dumps(payload), "")
            with patch("video_synthetic.d3_adapter.subprocess.run", return_value=completed):
                result = D3Adapter(runner=runner, python="python").analyze_path("video.mp4")
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["device"], "cpu")
        self.assertEqual(result["decoded_frames"], 48)
        self.assertEqual(result["window_scores"], [.01,.02,.006])
        self.assertEqual(result["synthetic_evidence_score"], -.012)
        self.assertEqual(result["score_direction"], "lower_raw_is_more_synthetic")

    def test_d3_raw_score_is_oriented_for_synthetic_evidence(self):
        self.assertGreater(synthetic_evidence_score(2.0), synthetic_evidence_score(5.0))

    def test_three_state_policy_requires_evaluation_and_coverage(self):
        self.assertEqual(classify_score(.99, 1, None)["state"], "we_couldnt_tell")
        policy = {"evaluation_id": "eval-1", "low_cutoff": .2, "high_cutoff": .8,
                  "minimum_coverage": .9}
        self.assertEqual(classify_score(.9, 1, policy)["state"], "signs_worth_checking")
        self.assertEqual(classify_score(.1, 1, policy)["state"], "no_suspicious_signs")
        self.assertEqual(classify_score(.5, 1, policy)["state"], "we_couldnt_tell")
        self.assertEqual(classify_score(.9, .5, policy)["state"], "we_couldnt_tell")

    def test_configured_policy_rejects_ambiguous_d3_score_direction(self):
        with TemporaryDirectory() as folder:
            policy_path = Path(folder) / "policy.json"
            policy_path.write_text(json.dumps({
                "enabled": True, "evaluation_id": "old-eval", "low_cutoff": .2,
                "high_cutoff": .8, "minimum_coverage": .95,
            }))
            with patch.dict(os.environ, {"PRATYAKSH_SYNTHETIC_VIDEO_POLICY": str(policy_path)}):
                self.assertIsNone(SyntheticVideoService._configured_policy())
            policy_path.write_text(json.dumps({
                "enabled": True, "evaluation_id": "reviewed-eval", "low_cutoff": -3,
                "high_cutoff": -2, "minimum_coverage": .95,
                "score_direction": "lower_raw_is_more_synthetic",
                "score_transform": "negative_raw_statistic",
            }))
            with patch.dict(os.environ, {"PRATYAKSH_SYNTHETIC_VIDEO_POLICY": str(policy_path)}):
                self.assertEqual(SyntheticVideoService._configured_policy()["evaluation_id"],
                                 "reviewed-eval")

    def test_dataset_rejects_hash_and_group_leakage(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            for split in ("development", "test"):
                for label in ("real", "synthetic"):
                    path = root / split / label / "source"
                    path.mkdir(parents=True)
                    (path / f"{split}-{label}.mp4").write_bytes(f"{split}-{label}".encode())
            rows = discover(root); validate(rows)
            rows[0]["group_id"] = rows[-1]["group_id"]
            with self.assertRaisesRegex(ValueError, "group IDs"):
                validate(rows)

    def test_cutoffs_are_selected_from_development_records(self):
        rows = [
            {"label": "real", "score": .05}, {"label": "real", "score": .10},
            {"label": "synthetic", "score": .8}, {"label": "synthetic", "score": .9},
        ]
        high = choose_high_cutoff(rows, 0)
        low = choose_low_cutoff(rows, 0)
        self.assertGreaterEqual(high, .8)
        self.assertLess(low, high)
        self.assertEqual(metrics(rows, high)["roc_auc"], 1.0)


if __name__ == "__main__":
    unittest.main()
