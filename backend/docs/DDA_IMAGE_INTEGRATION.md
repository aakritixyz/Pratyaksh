# DDA image scan integration

Current default: the OpenFake-adapted classifier on frozen DDA features. See [the current model card](DDA_OPENFAKE_MODEL_CARD.md) for installation, cutoff, 91.7% internal confirmation and 85.75% fresh external sample results. The pretrained-only cutoffs and results below are historical.


Normal `/api/d1/analyze-image`, the image-model check in `/api/d1/scan`, and the experimental sampled-frame video baseline use DDA. SBI remains a separate face-forgery check. Video uses at most four frames, never applies the still-image cutoff, and remains inconclusive. The explicit UFD comparison endpoint is retained only as a legacy research comparison.

DDA is the pretrained Dual Data Alignment DINOv2 ViT-L/14 with rank-8 LoRA, alpha 1. Source: https://github.com/roy-ch/Dual-Data-Alignment at 08d6b414a33826403b9096cfdb7758d5eae12dbb. The bundled DINOv2 runtime comes from revision 7764ea0f912e53c92e82eb78a2a1631e92725fc8. Apache licences are retained in each runtime directory. The copied DDA constructor is modified to build the backbone locally with pretrained=False; inference never downloads weights or modifies torch.hub.load.

Local checkpoint: `backend/models/dda/DDA.pth` (excluded from Git). SHA-256: b27a31d39374803ddeff02bfabb2be76e190b04300490cddfafb24f683f37e3e. Loading checks this hash and strictly loads the full checkpoint. Missing/incorrect weights produce an unavailable response, without silently falling back to UFD. Install the same verified checkpoint at this path on other machines.

Preprocessing matches the saved benchmark: EXIF orientation and RGB decoding, center crop 336, tensor conversion and CLIP mean/std normalization. Cutoff 0.5376907587051392 is taken unchanged from the saved development selection. The sigmoid output is a raw signal, not a probability of authenticity.

Saved pilot (`evaluation/results/dda-source-comparison-20261117/report.json`): 166/180 correct, 80 true positives, 86 true negatives, 4 false positives and 10 false negatives. The 180-image sample was reused in model comparisons, so this is not a new independent test. No universal accuracy is claimed.

Live endpoint smoke test on six user-supplied images succeeded. All six whole-image scores were below the frozen cutoff, including the three named fake-1, fake-2 and fake-3. File names are user labels, not independently verified ground truth. This illustrates misses and scope limits; SBI separately addresses face edits. The smoke test is not used to tune the cutoff.

Restart the backend from the Desktop checkout to load this adapter. Existing saved findings keep their original method and scores; run a new scan to obtain DDA findings.

## Expanded frozen-cutoff pilot

The larger run is recorded in `evaluation/results/dda-fresh-1000-20261117-v2/`: 1,000 scored / 1,000 selected, balanced 500 genuine and 500 generated, zero failures. Accuracy 86.6% (866 correct); synthetic recall 80.6% (403/500), false-alarm rate 7.4% (37/500), 97 generated images missed. Approximate 95% Wilson accuracy interval 84.35%–88.57%, assuming sample independence.

The fixed checkpoint, 336-pixel center crop and cutoff 0.5376907587051392 were retained. Selection excluded prior recorded IDs, exact decoded-pixel duplicates and close dHashes. Evaluation used small batches with algebraically merged LoRA weights for speed; score agreement on the four startup comparison images was within 0.0000074 and classifications agreed. No checkpoint or cutoff was changed. The manifest records exclusions, selected images, archive checksum and prior records screened. Predictions are saved individually.

This is unused local image content from the same benchmark used during earlier model selection. Pretraining overlap and identity/source independence are unknown. It is not a new external dataset or an independently validated production accuracy. Use 86.6% for this larger whole-image pilot instead of presenting the earlier 92.2% as general accuracy. Face swaps, audio and video require separate evaluation.

## External check: Mirage-Test

A fixed 400-image sample from Yunncheng/Mirage-Test (revision 820a191bb0844ae74a1bd9eb57b28268257a4053) yielded 60.75% accuracy: TP 55, TN 188, FP 12, FN 145, no scoring failures. Synthetic recall 27.5%, genuine false-alarm rate 6%. The same checkpoint, crop, normalization and cutoff were retained. This exposes poor generalisation to realistic generator variants. See DDA_EXTERNAL_VALIDATION_RESULTS.md for the full report and limits. Do not present the earlier same-benchmark 86.6% as universal accuracy.
