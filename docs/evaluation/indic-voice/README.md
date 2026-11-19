# Hindi and Hinglish voice screening

The deployed AASIST adapter scored the opening 64,600 samples at 16 kHz. We applied the previously frozen ASVspoof development threshold of 0.5417414307594299, counting higher scores as synthetic. The labels in these files were used only for evaluation.

| Recorded language | Submitted | Scored | Genuine flagged | Synthetic detected | Correct among scored | Balanced accuracy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Hindi | 52 | 51 | 20/20 | 22/31 | 22/51 (43.1%) | 35.5% |
| Hinglish | 48 | 48 | 23/24 | 21/24 | 22/48 (45.8%) | 45.8% |

One synthetic Hindi clip was shorter than the one-second intake minimum. The Hindi clips came from the clean test portion of the BhashaBluff public sample, using the real folders and four synthesizer folders. Within each folder we sorted public file IDs by SHA-256 before taking a bounded subset. The full collection includes other conditions. [BhashaBluff, IIT Jodhpur](https://www.iab-rubric.org/resources/other-databases/bhashabluff)

The Hinglish genuine sample uses conversational CoSHE recordings with mixed-script transcripts. We considered 15 rows at offsets 0, 120, 240 and 360 and selected 24 by hashed row ID. Synthetic examples came from the bi_multiLingual series of the Rani TTS corpus, selected by hashed path from the first 200 wavs directory entries. Language labels refer to the clip; code switching within the detector's opening window was not manually verified. Genuine and synthetic recordings came from different collections and include repeated speakers. This is a source-confounded transfer pilot. It does not estimate population accuracy or establish a suitable language-specific cutoff. [Soket Labs, repackaged by Trelis, CC BY-NC 4.0](https://huggingface.co/datasets/Trelis/CoSHE-500) · [Rani bilingual speech, CC BY 4.0](https://huggingface.co/datasets/nameissakthi/hindi-english-bilingual)

The JSON files retain source IDs, byte hashes, labels, raw scores and exclusions. Reproduce either set from the project root using the pinned local model and FFmpeg.

```sh
PYTHONPATH=backend backend/.venv/bin/python backend/evaluation/replay_indic_voice.py docs/evaluation/indic-voice/hindi.json
PYTHONPATH=backend backend/.venv/bin/python backend/evaluation/replay_indic_voice.py docs/evaluation/indic-voice/hinglish.json
```
