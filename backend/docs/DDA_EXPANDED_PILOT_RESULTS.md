# DDA: larger fresh-image pilot

Scored **1000 of 1000 selected images**. Failed: 0.

Accuracy: **86.60%**. Approximate 95% Wilson interval: 84.35%–88.57%.
AI-image recall: 80.60%. Genuine-image false-alarm rate: 7.40%.

| Ground-truth class | Flagged by model | Not flagged by model |
|---|---:|---:|
| AI-generated | 403 | 97 |
| Genuine | 37 | 463 |

Frozen cutoff: 0.5376907587051392. Checkpoint SHA-256: `b27a31d39374803ddeff02bfabb2be76e190b04300490cddfafb24f683f37e3e`.
Preprocessing: `dda-center-crop-336-clip-normalize-v1`.

## Results by content category

| Category | Scored | Accuracy | Real false alarms | AI images missed |
|---|---:|---:|---:|---:|
| animal | 177 | 87.01% | 9 | 14 |
| art | 160 | 89.38% | 5 | 12 |
| food | 173 | 88.44% | 5 | 15 |
| landscape | 165 | 86.06% | 6 | 17 |
| portrait | 160 | 83.12% | 5 | 22 |
| product | 165 | 85.45% | 7 | 17 |

## Results by generator

| Generator | Scored | AI images caught | AI images missed |
|---|---:|---:|---:|
| Flux | 31 | 28 | 3 |
| Flux Pro v1.1 | 31 | 7 | 24 |
| Flux Schnell | 31 | 30 | 1 |
| GLM Image | 26 | 25 | 1 |
| Gemini 3 Pro | 27 | 25 | 2 |
| Gpt | 27 | 7 | 20 |
| Grok Aurora | 31 | 21 | 10 |
| Hunyuan v3 | 24 | 24 | 0 |
| Ideogram v3 | 36 | 30 | 6 |
| Leonardo Phoenix | 28 | 28 | 0 |
| Qwen 2512 | 23 | 22 | 1 |
| Recraft v3 | 34 | 29 | 5 |
| Sd | 25 | 25 | 0 |
| Seedream | 56 | 45 | 11 |
| Wan v2.6 | 34 | 32 | 2 |
| Z | 36 | 25 | 11 |

## Interpretation

These images were unused according to the available local evaluation records. The benchmark itself was used previously during model selection, so this is an expanded pilot, not independent external validation. Do not average this accuracy with face-forgery, audio or video results.

- Fresh relative to recorded local samples, but from the same benchmark used in prior model selection.
- Training overlap with pretrained DDA is unknown.
- Pixel/dHash screening does not guarantee identity or source independence.
- Wilson interval assumes independent samples; related images can make it optimistic.
- Benchmark labels are not independently verified.

The manifest, raw per-image predictions and JSON report accompany this summary. No thresholds were tuned on this sample.
