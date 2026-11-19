# Pratyaksh investigation demonstration

## Run the case

In **Cases → New case**, upload the local `Pratyaksh-Automated-Demo.zip`. Use “Suspected payment fraud” as the case title. The scenario is a complaint accompanied by several versions of a picture, a voice note and a short video. The question for the examiner is which files share content and which deserve further examination. The media alone cannot establish whether a payment occurred.

1. Open case progress. Nine files enter the evidence inventory. Inspect the SHA-256 value for an original and its exact copy.
2. Open Provenance & Comparison. Select the exact-copy edge, then a shared-region edge. Show the aligned points. A shared region supports common visual content. Creation order and authorship require additional evidence.
3. In Media Analysis, open a photo and run the scan. Expand **What influenced the image score?**. Each row is a fresh detector measurement after masking one quarter of the central 336 × 336 crop with the crop’s average colour. The signed change is the new score minus the original score. The result describes sensitivity to that particular change. A face box identifies an examined face. Neither measurement establishes where someone edited the file.
4. Open **Open investigation report** in case progress. Read the findings that need attention and any coverage gaps. Expand the method details for the evidence and run IDs. Print or save a PDF from the browser. The exact source revision is available as JSON and in the report ZIP. Reopening its saved brief requires no cloud AI key.
5. Let the examiner choose an unfamiliar file. Report the actual result and the scope, including abstentions and unsupported checks. The nine-file exercise tests the investigation workflow. Use separate labelled datasets to measure detection accuracy.

The bottom-right **Chat** button includes offline FAQs. With a connected case and backend provider key, a custom question uses saved case observations. Automatic case jobs resume after a local backend restart.

## Evidence for the presentation

| Question | Evidence available |
| --- | --- |
| Can the current photo classifier detect generated images? | 917 correct out of 1,000 OpenFake confirmation images. It missed 22 generated images and flagged 61 genuine images. |
| Does that transfer to another collection? | 343 correct out of 400 Mirage-Test images, including 38 misses and 19 false alarms. |
| Did the new training experiment help? | A nonlinear classifier trained on the same 10,000 frozen DDA embeddings scored 909/1,000 on the same confirmation split, with 30 misses and 61 false alarms. The deployed model remains the linear classifier. Reproduce the comparison with `PYTHONPATH=backend backend/.venv/bin/python backend/evaluation/compare_kernel_head.py backend/evaluation/results/dda-openfake-head-20261118`. |
| How well does voice screening work? | The pinned AASIST adapter scored 3,973 of 4,000 selected ASVspoof 2019 LA clips. Its benchmark threshold classified 3,878 correctly. A small language-transfer pilot found frequent false alarms on genuine Hindi and Hinglish speech. See [language pilot results](evaluation/indic-voice/README.md). In Media Analysis → Voice, choose **Hindi or Hinglish pilot** and run the scan. This opted-in classifier scored 63/63 Hindi and 62/64 Hinglish recordings in an additional original-audio holdout. [Adapted model and bandwidth tests](evaluation/indic-voice-adapted/bandwidth.md). |
| What can video screening establish? | The detector scores sampled frames and reports their timestamps. The trained LSTM scored 40 held-out clips and missed all 20 face swaps at its development cutoff. It reports an exploratory score for the opening face sequence. Automatic classification is disabled. |

## Pilot deployment roadmap for an investigation unit

**Supervised workstation pilot.** Run the prototype on a designated local workstation. Record the installed detector versions and asset hashes, test it with the reference case and keep the original transfers and their hashes independently. Use the offline case brief for sensitive cases. Analysts sign off on findings before release.

**Blind validation.** Split video by identity and source clip. Split speech by speaker and synthesis method. Have an independent evaluator hold the labels and freeze decision cutoffs before revealing them. Publish false alarms, missed manipulations, unscored inputs and the denominator by modality. Include ordinary phone photos and forwarded Hindi and Hinglish messages with consent.

**Controlled deployment.** Add authenticated examiner identities, role-based case access, encrypted storage and backups, independently retained audit anchors, retention controls and restore drills. Resolve research-only weight licences before operational distribution. Validate model upgrades on held-out cases and preserve the previous version for reproducing existing reports.

## Research references

- DF40 evaluates multiple manipulation families and domains. Use it to design separate tests for face edits and generated images. [DF40 paper](https://proceedings.neurips.cc/paper_files/paper/2024/hash/34239f60eca7ce9bee5280aaf81362d8-Abstract-Datasets_and_Benchmarks_Track.html)
- The FaceForensics++ authors demonstrate several manipulation techniques on video. [Authors’ video](https://www.youtube.com/watch?v=x2g48Q2I2ZQ)
- RISE studies model sensitivity to masked inputs. Pratyaksh uses four deterministic crop masks. RISE uses random masks to estimate pixel saliency. [RISE paper](https://arxiv.org/abs/1806.07421)
- BhashaBluff includes Hindi, English, code-mixed speech, noise and compression. Its authors provide a sample subset and describe access to the complete benchmark. [Authors’ dataset page](https://www.iab-rubric.org/resources/other-databases/bhashabluff)
