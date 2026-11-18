# DDA: external dataset check (Mirage-Test)

Scored **400 of 400 selected images**. Failed: 0.

Accuracy: **60.75%**. Approximate 95% Wilson interval: 55.88%–65.41%.
AI-image recall: 27.50%. Genuine-image false-alarm rate: 6.00%.

| Ground-truth class | Flagged by model | Not flagged by model |
|---|---:|---:|
| AI-generated | 55 | 145 |
| Genuine | 12 | 188 |

Frozen cutoff: 0.5376907587051392. Checkpoint SHA-256: `b27a31d39374803ddeff02bfabb2be76e190b04300490cddfafb24f683f37e3e`.
Preprocessing: `dda-center-crop-336-clip-normalize-v1`.

## Results by content category

| Category | Scored | Accuracy | Real false alarms | AI images missed |
|---|---:|---:|---:|---:|
| Animal | 100 | 62.00% | 4 | 34 |
| Human | 100 | 61.00% | 4 | 35 |
| Object | 100 | 60.00% | 2 | 38 |
| Scene | 100 | 60.00% | 2 | 38 |

## Results by generator

| Generator | Scored | AI images caught | AI images missed |
|---|---:|---:|---:|
| Digicam | 36 | 3 | 33 |
| Flux_xhs_v2 | 36 | 3 | 33 |
| amateurphoto-v6-forcu | 32 | 7 | 25 |
| realistic_photography_v1 | 32 | 6 | 26 |
| sd3.5 | 32 | 28 | 4 |
| ultrarealisticFinetune_v4 | 32 | 8 | 24 |

## Interpretation

This sample comes from Yunncheng/Mirage-Test at revision 820a191bb0844ae74a1bd9eb57b28268257a4053. The dataset was not used in recorded local model selection. Its overlap with the pretrained checkpoint remains unknown. Source: https://huggingface.co/datasets/Yunncheng/Mirage-Test Do not average this accuracy with face-forgery, audio or video results.

- Separate external dataset not used in recorded local model selection; no threshold tuning on this sample.
- Training overlap with pretrained DDA is unknown.
- Pixel/dHash screening does not guarantee identity or source independence.
- Wilson interval assumes independent samples; related images can make it optimistic.
- Benchmark labels are not independently verified.

The manifest, raw per-image predictions and JSON report accompany this summary. No thresholds were tuned on this sample.

## Conclusion

The detector did not demonstrate broad generalisation in this external check. It caught 27.5% of generated images and missed 72.5%; genuine-image false-alarm rate was 6%. The previous 86.6% same-benchmark pilot must not be presented as accuracy on arbitrary uploads. No threshold changes or training were performed on this test sample. If these failures inform future model selection, this sample becomes development evidence and a fresh final test is required.

Four categories were sampled, each with 50 genuine and 50 generated images. Anime was excluded because the publisher supplies no corresponding real class in that category. Fake generator groups were interleaved in deterministic order. One near-duplicate was excluded before scoring. Checkpoint pretraining overlap is unknown.
