# Synthetic-video implementation report

## Added

- Independent DDA sampled-frame, face-sequence, full-frame D3, and source-indicator
  result records; no combined authenticity verdict.
- A real D3 per-video runner using three beginning/middle/end windows of 16 full
  frames, plus a process-isolated backend adapter.
- Corner OCR and FFprobe metadata checks as separate supporting evidence.
- Three-outcome policy gated by an explicitly enabled, evaluation-linked config.
- Dataset leakage validation, held-out metrics, unseen-source external test,
  recompression tooling, and duration/bitrate/resolution imbalance warnings.
- A documented user-declared Veo regression fixture and current UFD miss.

## Run

From `backend` with the normal backend virtual environment:

```powershell
python -m pytest tests/test_synthetic_video.py tests/test_video_run_mapper.py tests/test_video_probe.py tests/test_temporal_video.py -q
python -m evaluation.check_video_dataset_balance --dataset C:\data\video-eval --output evaluation\results\video-balance.json
python -m evaluation.evaluate_synthetic_video --dataset C:\data\video-eval --runner evaluation\d3_single_video_runner.py --python C:\tools\d3-venv\Scripts\python.exe --output evaluation\results\d3-pilot
```

See `SYNTHETIC_VIDEO_DETECTION.md` for D3/XCLIP installation and environment
variables. See `SYNTHETIC_VIDEO_EVALUATION.md` for dataset layout and the
recompression command.

## Measured here

- Known Veo clip, historical sampled-frame UFD: 4 frames, mean `0.007`, maximum `0.016`.
  This is a false negative for that check; it is not an accuracy estimate.
- Known Veo clip, experimental sampled-frame DDA on CPU: 4 frames, mean
  `0.3236`, maximum `0.6952`, result `inconclusive`. The four frame scores ranged
  from `0.0181` to `0.6952`; no still-image cutoff or video threshold was applied.
- Known Veo clip, official D3/XCLIP-16 on CPU: 48 decoded frames across all
  three windows, raw mean statistic `3.4117`, window statistics `3.2985`,
  `2.8026`, and `4.1340`, coverage `1.0`. The statistic is unbounded, no cutoff
  was applied, and the result remains `inconclusive`.
- D3 source revision `c798fbc57fe0c4198d63a73732c2c0f9e4b4816c` and XCLIP
  are installed locally in an isolated runtime; the backend uses the cache offline.
- End-to-end DDA + D3 backend analysis of the fixture completed in `160.6 s`
  on CPU and returned the expected API-shaped independent check records.
- Focused backend verification: 27 tests passed. TypeScript type-check passed.
- D3 accuracy: **not measured**. One known-positive smoke test cannot measure
  false positives, recall or unseen-generator performance. A balanced labeled
  held-out dataset is still required, so the check remains experimental and
  returns “We couldn't tell.”
- A normalized 40-video Zenodo pilot was subsequently run with 20 matched real
  and 20 synthetic clips. Development used 9+9 clips; the untouched test used
  6+6 Veo/Sora/Kling clips; external test used 5+5 clips with Seedance unseen.
- Official D3 score direction was corrected at the policy boundary: the raw
  second-order statistic is preserved for reporting and its negative is used as
  the synthetic-evidence ranking score. Development raw means were `2.9040`
  (real) and `1.9015` (synthetic), but the distributions overlapped.
- Untouched test: AUC `0.6944`, recall `0.50`, false-positive rate `0.50`,
  coverage `1.00`. External Seedance test: AUC `0.7200`, recall `0.80`,
  false-positive rate `0.40`, coverage `1.00`.
- The pilot **failed** the acceptance targets. No D3 policy or threshold was
  enabled; the product must continue to report the check as experimental and
  inconclusive. The sample is too small for a final accuracy claim, but it is
  sufficient to reject the current cutoff for deployment.
- The full FastAPI TestClient suite could not be completed in this session because
  Windows asyncio hung while creating its internal socket pair before endpoint
  execution. Focused non-TestClient tests and compilation completed.

## Current limitations

- D3's raw second-order statistic is unbounded and not a probability. Thresholds
  must be selected from development data only.
- OCR requires optional Tesseract installation and can be fooled or miss marks.
- Three windows do not cover every frame; audio/lip synchronization is outside
  this check.
- The face-sequence LSTM is still training on a face-swap dataset and cannot
  establish fully synthetic video performance.

## Next three actions

1. Prepare balanced development/test/external-test data (including a held-out
   generator and recompressed copies), then run the balance and evaluation tools.
2. Run the D3 evaluation using CUDA when the dataset makes CPU runtime
   impractical; CPU remains sufficient for individual prototype scans.
3. Review the untouched test report against the acceptance gate. Only then create
   and enable a policy config; otherwise retain the experimental label.
