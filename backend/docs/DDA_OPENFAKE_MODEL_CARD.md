# Pratyaksh adapted whole-image classifier

The default photo scan now uses a learned OpenFake classification head on the frozen pretrained DDA image encoder. SBI remains a separate face-forgery check. Video mode also applies this model to sampled frames. The cited still-image results do not measure video or temporal performance.

## Measured results

| Evaluation | Adapted head | Pretrained DDA | Images scored |
| --- | --- | --- | --- |
| Within-OpenFake confirmation holdout | 91.7% | 79.1% | 1,000 / 1,000 |
| Fresh Mirage-Test sample | 85.75% | 57% | 400 / 400 |

Both models were compared on the same images with their previously selected cutoffs, without adjusting thresholds on either test sample. These are sample-specific accuracies, not confidence percentages for an uploaded image.

Confirmation: 478 generated images caught, 22 missed; 439 genuine images correctly cleared by this check and 61 falsely flagged. Synthetic recall 95.6%, genuine false-alarm rate 12.2%. Approximate 95% Wilson accuracy interval: 89.83–93.25%.

Fresh external sample: 162 generated images caught, 38 missed; 181 genuine images correctly cleared and 19 falsely flagged. Synthetic recall 81%, genuine false-alarm rate 9.5%. Approximate 95% Wilson accuracy interval: 81.98–88.84%. All 400 selected files were scored. Intervals assume independent samples; related source content can make them optimistic.

Aggregate records: [training and confirmation](dda-openfake-training-metrics.json), [external comparison](dda-openfake-external-metrics.json). Historical pretrained-only pilot results remain in their dated reports and should not be confused with this adapted model.

## Data and training

- Source: ComplexDataLab/OpenFake, core/train, revision `00b2f0ae3f5f7684c4b00f794f4c500076a9355d`.
- Acquired 12,000 rendered image assets: 10,000 training (5,000 genuine + 5,000 generated), 1,000 tuning and 1,000 confirmation. Training contains 73 synthetic generator tags.
- These are Hugging Face dataset-server rendered assets, which may be resized or re-encoded, rather than original parquet image bytes. Acquisition manifest and decoded-content checks remain locally with the dataset.
- Recorded prompt groups stay in the same split. Exact decoded-pixel duplicates and close perceptual hashes were screened. Broader source and identity independence is unverified.
- DDA backbone: DINOv2 ViT-L/14 with pretrained rank-8 LoRA, alpha 1. Encoder parameters remain frozen. Only a standardized-feature logistic classifier was fitted; this is not training a foundation model from scratch or updating the full backbone.
- Regularization candidates C = 0.001, 0.01, 0.1, 1; selected C = 1 using tuning data. Cutoff `0.23291051387786865` selected under a tuning false-alarm budget of 10%. Actual confirmation false-alarm rate was 12.2%; the budget is not a guarantee on new data.
- Features: 336-pixel center crop and CLIP normalization; float16 MPS encoder computation, float32 normalization and classification. LoRA weights are algebraically merged for inference. CPU fallback uses float32 and is not the precision used for the quoted pilot numbers.
- Training command: `python -m evaluation.train_dda_openfake_head --help` describes the local manifest and output arguments. Saved feature arrays, manifests, selection and per-image predictions remain under evaluation/results and are excluded from Git.

External data: Yunncheng/Mirage-Test revision `820a191bb0844ae74a1bd9eb57b28268257a4053`, seed 20261121, 200 genuine and 200 generated images across Animal, Human, Object and Scene. Selection excluded recorded prior test IDs and training hashes. Mirage results had already informed earlier project investigation; this is a fresh sample within that benchmark, not a blind independent evaluation by a third party. DDA pretraining overlap is unknown. Performance on unseen generators, face swaps, phone photos and screenshots remains uncertain.

## Runtime and reproducibility

Bundled head: `backend/checkpoints/dda-openfake-head.pt` (14,977 bytes).

Head SHA-256: `b783b7c60f2507bd83086adf95adf11d004c0c73fa8bde4407168b29dbe62580`.

Required pretrained backbone SHA-256: `b27a31d39374803ddeff02bfabb2be76e190b04300490cddfafb24f683f37e3e`.

From the repository root, run `backend/.venv/bin/python backend/setup_dda_model.py`. This installs the pinned pretrained backbone (~1.26 GB) separately; it is excluded from Git. The installer and runtime check both hashes and the head's backbone, preprocessing and cutoff metadata. Missing or incompatible weights produce unavailable findings, without silently substituting another detector.

The normal image scan uses this head in one click. Technical findings retain model version, score and limitations. A high signal means the review cutoff was crossed; a low signal does not establish authenticity. The score is not a calibrated probability or percentage of AI-generated pixels. Previous saved runs retain their original scores and method versions. Restart the backend and run a new scan to use this model.

Cached-feature replay reproduced every one of the 1,000 confirmation decisions with maximum score difference 1.2e-7. This validates the exported head calculation, not accuracy on arbitrary images.

## Use limits and licences

OpenFake is distributed under CC-BY-NC-4.0; retain attribution and noncommercial restrictions for this research prototype and review terms before redistribution or deployment. Refer to each source dataset's terms for evaluation assets. The repository does not redistribute the training/evaluation images or the large backbone checkpoint. Bundled DDA and DINOv2 inference source retains upstream licences and revision notices.

This is a research prototype for review assistance. It can miss generated images and flag genuine images. Whole-image AI-generation detection does not establish identity, source uploader, a particular generator, or whether a face was swapped. SBI and provenance evidence have different scopes and do not turn this score into a combined authenticity verdict.
