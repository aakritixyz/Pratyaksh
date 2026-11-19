"""Opening-window AASIST and linear-frequency cepstral features."""
import numpy as np
import torch
from scipy.fft import dct
from scipy.signal import stft

from audio_probe import prepare_aasist_input


def features(probe, samples):
    waveform = prepare_aasist_input(samples)
    with torch.inference_mode():
        embedding, _ = probe.model(torch.from_numpy(waveform).reshape(1, -1))
    _, _, spectrum = stft(waveform, fs=16000, nperseg=400, noverlap=240, nfft=512)
    power = np.abs(spectrum) ** 2
    bands = power[1:].reshape(64, 4, -1).mean(axis=1)
    active = bands.sum(axis=0) > max(bands.sum(axis=0).max() * .001, 1e-12)
    if active.sum() < 2:
        raise ValueError("Too little speech energy")
    logs = np.log(np.maximum(bands[:, active], 1e-12))
    cepstra = dct(logs - logs.mean(axis=0), axis=0, norm="ortho")[1:31]
    acoustics = np.concatenate([cepstra.mean(axis=1), cepstra.std(axis=1),
                                np.abs(np.diff(cepstra, axis=1)).mean(axis=1)])
    return np.r_[embedding[0].numpy(), acoustics]
