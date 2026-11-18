# Model card - experimental sampled-frame DDA video candidate

## Task and method

This candidate screens bounded videos by sampling timestamped frames and applying
the adapted `Pratyaksh · DDA OpenFake classifier` to each frame as a still image.
Its backbone and head identities are inherited from `DDA_OPENFAKE_MODEL_CARD.md`.

## Input and preprocessing

- FFmpeg-decodable video, maximum 50 MiB and 120 seconds.
- First video stream only; minimum frame dimensions 32 x 32.
- At most 4 source presentation timestamps across the bounded timeline.
- Each decoded RGB frame uses the pinned DDA 336-pixel centre crop and CLIP normalization.

## Output

The API returns raw per-frame synthetic-image signals and exposes their arithmetic
mean and maximum separately. It reports examined and rejected samples. No video
threshold or classification is configured, so the finding is always inconclusive.

## Evaluation status

Not evaluated on a video dataset. Image-level evaluation, including any image
cutoff, does not establish video-level performance and is not applied because frames from one
video are correlated and sampling can miss brief manipulations.

The evaluation runner can record either the mean or maximum frame signal at the
video level. These are candidates, not accepted rules. Aggregation and threshold
must be selected together on group-separated development videos, frozen, and then
measured once on a held-out video test split.

## Known limitations

- No temporal or motion-consistency analysis.
- DDA was selected and evaluated for still images, not video frames.
- No lip-sync or audio-track analysis.
- No face tracking or face-swap-specific video model.
- Unsampled frames are unexamined.
- FFmpeg decoding can change pixel representation before inference.
- Performance on recompressed, resized, variable-frame-rate and unseen-generator videos is unknown.

## Intended use

Research and prototype triage only. Do not use the raw signals as proof of
authenticity, manipulation, attribution, identity or guilt.
