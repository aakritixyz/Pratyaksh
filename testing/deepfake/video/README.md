# Video test evidence

- `04-motion-test.mp4` is a five-second silent decoding/playback fixture. It is
  not a deepfake benchmark.
- `05-veo-known-false-negative.mp4` is a user-supplied, user-declared fully
  synthetic Veo example. Its JSON sidecar records the SHA-256, provenance of the
  label and the existing sampled-frame UFD false negative.

The Veo example is a regression case, not an evaluation dataset. Never tune a
cutoff on it and then report performance on the same file.
