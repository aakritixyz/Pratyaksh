# Fully synthetic video detection

## What is separated

The application records three independent checks:

1. **Sampled-frame AI-generation signal**: the adapted DDA still-image model
   applied to at most four decoded frames. Its mean and maximum are unvalidated summaries.
2. **Full-frame synthetic-video signal**: a pluggable D3 pilot intended to use
   temporal/full-frame information. It is unavailable until explicitly installed
   and evaluated locally.
3. **Source indicators**: container tags and optional visible-label OCR. These
   are clues about declared source, not authenticity verdicts.

The LSTM branch is a fourth, separate **face-sequence manipulation signal**. It
requires a stable visible face and must not be described as a general
AI-generated-video detector.

No combined score or `authentic/fake` verdict is computed.

## Current known miss

`testing/deepfake/video/05-veo-known-false-negative.mp4` is declared by its owner
to be generated with Veo. Historical UFD sampling produced mean `0.007` and
maximum `0.016`; those values remain regression history and are not DDA scores.
A visible Veo label is separately observable; relying on it
would not measure model detection.

## D3 pilot installation

D3 is an ICCV 2025 research implementation and exposes a CUDA-oriented dataset
evaluation script rather than a stable per-file package API. This project wraps
the official model with `device=auto`: CUDA is used when available and CPU is a
slow prototype fallback. Its local checkout is at `backend/third_party/D3`; the
revision is recorded in each result and the large checkout remains git-ignored.
Keep it in an isolated Python 3.11
environment; do not merge its dependencies into the backend environment.

```powershell
Set-Location C:\path\to\Pratyaksh
backend\.venv\Scripts\python.exe -m venv d3-venv
d3-venv\Scripts\python.exe -m pip install -r backend\requirements-d3-runner.txt
$env:HF_HOME=(Resolve-Path 'backend\models\d3-hf').Path
d3-venv\Scripts\hf.exe download microsoft/xclip-base-patch16
```

The project requirements contain only the packages needed by the per-video
runner. The upstream Windows requirements currently request incompatible NumPy
and OpenCV pins and install two OpenCV variants, so they are intentionally not
installed into the application environment.

Use the included `evaluation/d3_single_video_runner.py`. It accepts `--input`,
samples 16 full frames from each of beginning/middle/end, and prints one JSON
object. D3's output is an unbounded statistic—not a probability:

```json
{"raw_score": 0.0, "method_version": "official-D3:XCLIP-16:l2:three_equal_windows_v1", "window_raw_scores": [0.0, 0.0, 0.0], "coverage": 1.0}
```

Start the configured backend from the project root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-backend-d3.ps1
```

The launcher sets the isolated Python path, local D3 source, offline XCLIP
cache, automatic device selection and a 30-minute process timeout. Once the
cache is populated, an analysis request never downloads model files.

Even after D3 is configured, the UI stays in “We couldn't tell” mode until
`PRATYAKSH_SYNTHETIC_VIDEO_POLICY` points to a reviewed JSON file with
`enabled: true`, an `evaluation_id`, low/high cutoffs and minimum coverage.

The adapter rejects non-JSON output, non-finite raw statistics, invalid coverage,
timeouts and non-zero exit codes. It never downloads code or models automatically.
CPU execution preserves the model calculation but is intended only for slow
prototype checks; runtime and numerical agreement still require measurement.

On the local CPU, the seven-second Veo regression fixture decoded all 48 frames
and completed all three windows. Its raw D3 statistic was `3.4117` (window
statistics `3.2985`, `2.8026`, `4.1340`). This single positive sample does not
define a cutoff or accuracy.

## Visible-label OCR

OCR is optional and never blocks the analytic checks. Install the Tesseract
desktop executable, run
`pip install -r requirements-video-synthetic-optional.txt`, and ensure
`tesseract.exe` is on `PATH`. Without
both, the result explicitly says that OCR was unavailable.

## User-facing policy

Only a policy JSON tied to a held-out evaluation may provide low and high
cutoffs. Below the low cutoff means “No suspicious signs found in this check”;
between cutoffs or insufficient coverage means “We couldn't tell”; at or above
the high cutoff means “Signs worth checking.” None of these establishes
authenticity. Until acceptance targets are met, D3 remains experimental and the
UI reports “We couldn't tell.”
