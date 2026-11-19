# Voice classifier with bandwidth augmentation

Training used the original and an 8 kHz version of each of 446 training recordings. The same two views of 134 separate development recordings selected the kernel classifier and cutoff. Feature inputs were frozen AASIST embeddings and acoustic statistics. The decision margin is available in the exported findings. The same cutoff applies to both languages and both bandwidths.

| Set | Language | Correct / scored | Accuracy | Balanced accuracy | Genuine flagged | Synthetic missed |
|---|---|---:|---:|---:|---:|---:|
| Earlier holdout, original | Hindi | 53 / 59 | 89.8% | 85.0% | 6 / 20 | 0 / 39 |
| Earlier holdout, original | Hinglish | 76 / 80 | 95.0% | 95.0% | 4 / 40 | 0 / 40 |
| Earlier holdout, 8 kHz | Hindi | 54 / 59 | 91.5% | 87.5% | 5 / 20 | 0 / 39 |
| Earlier holdout, 8 kHz | Hinglish | 73 / 80 | 91.2% | 91.2% | 7 / 40 | 0 / 40 |
| Additional holdout, original | Hindi | 63 / 63 | 100.0% | 100.0% | 0 / 32 | 0 / 31 |
| Additional holdout, original | Hinglish | 62 / 64 | 96.9% | 96.9% | 2 / 32 | 0 / 32 |
| Additional holdout, 8 kHz | Hindi | 63 / 63 | 100.0% | 100.0% | 0 / 32 | 0 / 31 |
| Additional holdout, 8 kHz | Hinglish | 59 / 64 | 92.2% | 92.2% | 5 / 32 | 0 / 32 |

The additional holdout contained 128 newly selected files. One Hindi clip was shorter than the one-second minimum and was excluded. Hash checks rejected duplicate decoded opening windows. The two bandwidths are paired versions of the same recordings. They must not be counted as independent cases.

The earlier holdout exposed the bandwidth problem in the first model and serves as a regression check for this model. The additional set was reserved before the second model was tested. Hindi combined genuine FLEURS rows and BhashaBluff synthesis folders. Hinglish combined CoSHE mixed-transcript rows and Rani bilingual synthetic speech. Speakers, collection conditions and voices may recur across splits. Code switching was checked in transcripts at clip level. The 8 kHz round trip does not simulate an entire telephone network. Real-world accuracy on new callers, codecs and synthesis systems remains unmeasured.

[Research checkpoint](../../../backend/checkpoints/indic-voice-bandwidth.json) · [Public sources and initial experiments](README.md) · [Additional holdout results by file](bandwidth-reserve-results.json)

To reproduce the bandwidth run, restore the main clips as described in the [training instructions](README.md), then run the following from the project root.

```sh
backend/.venv/bin/python -m backend.evaluation.download_indic_voice docs/evaluation/indic-voice-adapted/reserve.json backend/evaluation/media/indic-replay --reserve
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.train_indic_voice backend/evaluation/media/indic-replay/clips.jsonl backend/evaluation/results/indic-bandwidth-replay --augment-bandwidth
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.test_indic_voice_reserve backend/evaluation/media/indic-replay backend/evaluation/results/indic-bandwidth-replay
```
