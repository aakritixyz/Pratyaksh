# Temporal face-swap pilot

The LSTM scored all 40 held-out clips. At the development cutoff of 0.77493751 it missed all 20 swaps and correctly left all 20 camera recordings unflagged. Accuracy and balanced accuracy were both 50%. The whole-frame UFD mean baseline also missed all 20 swaps at its own development cutoff. The bundled LSTM returns an exploratory score and the examined timestamps. Automatic classification is disabled.

We paired ten original utterances with ten HQ swaps per source subject. Both classes used the same H.264 normalization. Three source/target pairs supplied 60 training clips, one separate pair supplied 20 development clips, and two further pairs supplied 40 test clips. Repeated recordings from the same pair are correlated. This pilot covers one face-swap method. [VidTIMIT](https://conradsanderson.id.au/vidtimit/) · [DeepfakeTIMIT](https://zenodo.org/records/4068245)

With the CLIP encoder frozen, the LSTM trained for eight epochs. Epoch one achieved 100% balanced accuracy on the single development pair and was selected before test extraction. The candidate cutoff failed on the two unseen pairs. A future cutoff needs additional independent development identities and a fresh test set.

The [split manifest](split.json) records every clip and identity group. [Predictions](test-predictions.json) retain the clip hashes, timestamps and both scores. The [model manifest](../../../backend/checkpoints/temporal-video/manifest.json) records the checkpoint identity, cutoff and confusion counts.

To reproduce from the project root, place DeepfakeTIMIT.tar.gz and the six VidTIMIT subject ZIPs named in split.json in the source folder. Use a fresh output directory.

```sh
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.prepare_temporal_pilot /path/to/source backend/evaluation/media/temporal-replay
PYTHONPATH=backend backend/.venv/bin/python -m evaluation.train_temporal_video --device mps --manifest backend/evaluation/media/temporal-replay/manifest.json --output backend/evaluation/results/temporal-replay
```
