# Hindi and Hinglish voice screening experiments

The offline command below uses the bandwidth-augmented head. See its [final evaluation](bandwidth.md). The measurements in this initial experiment describe the original full-band training run.

The adapted classifier correctly classified 56 of 59 Hindi recordings and all 80 Hinglish recordings in the main test. It flagged 3 of 20 genuine Hindi recordings. All 39 scored synthetic Hindi clips and all 40 synthetic Hinglish clips crossed the cutoff. One additional Hindi test clip was too short. The Hindi balanced accuracy was 92.5%.

## What was trained

The official AASIST waveform encoder was frozen. The trained classifier uses its 160-dimensional embedding and 90 linear-frequency cepstral statistics from the opening 64,600 samples at 16 kHz. Training used 446 clips. Development used 134 clips to select a linear or radial-basis classifier, feature subset and cutoff using the lower of the two language balanced accuracies. The selected linear classifier uses both feature types and a zero decision margin. Three of the 722 downloaded clips were under one second. The portable checkpoint stores numerical coefficients and the pinned backbone identity.

## What the test covers

Hindi testing used publisher-labelled clean BhashaBluff test recordings. Some had already been inspected in an earlier evaluation of the original model. No test recording was used for fitting or threshold selection. Hindi training also used FLEURS read speech and generated Hindi speech. [BhashaBluff](https://www.iab-rubric.org/resources/other-databases/bhashabluff) · [Hindi FLEURS subset](https://huggingface.co/datasets/SayantanJoker/fleurs-hindi-filtered)

Hinglish training used a conversational corpus and generated speech. Development held out synthetic personas. Test synthetic speech came from the Rani bilingual corpus, a generator and voice absent from training. Genuine test recordings came from new rows of the same conversational corpus. We selected genuine recordings with both scripts in the transcript. The opening window was not transcribed separately. Speaker identity and source conversation independence could not be verified, and corpus or recording conditions can predict the label. Performance on messages, new speakers and other generators can differ substantially. [CoSHE](https://huggingface.co/datasets/Trelis/CoSHE-500) · [Training TTS corpus](https://huggingface.co/datasets/BH-Builds/indic-audio) · [Rani bilingual corpus](https://huggingface.co/datasets/nameissakthi/hindi-english-bilingual)

## Reproduction and offline use

From the Desktop project root, use the backend environment with FFmpeg, the pinned AASIST model, SciPy, scikit-learn and joblib. The local trainer ran with PyTorch 2.15.0, NumPy 2.5.4, SciPy 1.18.1 and scikit-learn 1.9.1.

```sh
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.score_indic_voice /path/to/recording.wav
```

To reproduce training, use a fresh result folder. The manifest includes the exact source IDs, labels, split assignments and byte hashes. Restoring it checks every file against its hash. The prediction margin is in classifier units.

```sh
backend/.venv/bin/python -m backend.evaluation.download_indic_voice docs/evaluation/indic-voice-adapted/clips.jsonl backend/evaluation/media/indic-replay
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.train_indic_voice backend/evaluation/media/indic-replay/clips.jsonl backend/evaluation/results/indic-replay
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.check_indic_voice_transfer backend/evaluation/media/indic-replay backend/evaluation/results/indic-replay
```

## Additional checks on the first head

On the same original test clips the pretrained AASIST cutoff got 28/59 Hindi and 46/80 Hinglish correct. The language-adapted classifier also scored 64/64 on a supplementary Hindi set consisting of 32 additional FLEURS clips and 32 FreeVC24 outputs from IndicSynth. These 32 synthetic clips cover one voice-conversion system. [IndicSynth](https://huggingface.co/datasets/vdivyasharma/IndicSynth)

Reducing bandwidth to 8 kHz and upsampling back to 16 kHz dropped the first head to 21/59 Hindi and 43/80 Hinglish correct. The resampling check simulates bandwidth loss only. Real phone calls can also include noise, packet loss and codecs.
