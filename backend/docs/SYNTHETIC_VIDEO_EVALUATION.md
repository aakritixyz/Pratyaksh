# Synthetic-video evaluation guide

Expected layout:

```text
dataset/
  development/{real,synthetic}/<source>/*.mp4
  test/{real,synthetic}/<source>/*.mp4
  external_test/{real,synthetic}/<source>/*.mp4
```

Use a source/generator subfolder and name related versions with the same prefix
before `__`; the validator rejects matching group IDs and byte hashes across
splits. Keep camera, web, animation, talking-head and landscape real videos, and
multiple generator families. Do not allow resolution, duration, bitrate or
watermark presence to trivially identify a class.
For a pilot, target 200–500 permitted real videos and 200–500 permitted generated
videos across Veo, Runway, Kling, Pika and other sources you are authorized to
use. Match human/non-human content, camera movement, duration, resolution and
compression across classes. Nothing in these scripts downloads a dataset.
Put at least one synthetic source only in `external_test`; the validator rejects
external synthetic sources already present in train/development.

Run the balance audit, then evaluation:

```powershell
python -m evaluation.check_video_dataset_balance --dataset C:\data\video-eval --output evaluation\results\video-balance.json
python -m evaluation.recompress_video_dataset --source C:\data\video-eval --output C:\data\video-eval-recompressed --crf 32
python -m evaluation.evaluate_synthetic_video --dataset C:\data\video-eval --runner evaluation\d3_single_video_runner.py --python C:\tools\d3-venv\Scripts\python.exe --output evaluation\results\d3-pilot
```

The high cutoff is selected on development only, under the requested maximum
false-positive rate. Test is then read once. Review overall ROC AUC, recall,
false-positive rate, coverage and each source/generator slice. Create a separate
recompressed copy with `recompress_video_dataset.py`; never overwrite source
files. The pilot stays disabled unless test AUC >= 0.80, recall >= 0.70,
FPR <= 0.05, coverage >= 0.95, and no critical source slice collapses.

For D3, preserve the unbounded raw statistic in reports. The official evaluation
path treats larger raw second-order variation as real-like, so this project uses
the negative raw value only as an oriented synthetic-evidence ranking score.
Policy files must declare both `score_direction: lower_raw_is_more_synthetic`
and `score_transform: negative_raw_statistic`; older or ambiguous policies are
rejected.
