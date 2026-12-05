"""Find a whole-bar loop in a generated song (no ears needed, so it is measured):
tempo from the onset envelope, then the start/end pair (whole bars apart) whose sound matches best.
python3 tools/audio/loopfind.py art/audio/raw/menu_0.mp3 [bpm hint]"""
import subprocess
import sys

import numpy as np
from scipy.signal import stft

SR = 22050


def decode(path):
    pcm = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32)


def main():
    x = decode(sys.argv[1])
    hint = float(sys.argv[2]) if len(sys.argv) > 2 else 0
    hop = 220   # 100 frames a second
    f, t, Z = stft(x, SR, nperseg=1024, noverlap=1024 - hop)
    S = np.log1p(np.abs(Z) * 100)
    on = np.maximum(0, np.diff(S, axis=1)).sum(0)
    on = (on - on.mean()) / (on.std() + 1e-9)
    fps = SR / hop
    # tempo: autocorrelation peak between 70 and 170 bpm
    ac = np.correlate(on, on, 'full')[len(on) - 1:]
    lags = np.arange(len(ac)) / fps
    best, bpm = -1e9, 0
    for b in np.arange(70, 170, 0.25):
        lag = 60 / b
        i = int(round(lag * fps))
        s = ac[i] + 0.5 * ac[2 * i] + 0.5 * ac[4 * i] if 4 * i < len(ac) else -1e9
        if hint:
            s -= abs(b - hint) * 5
        if s > best:
            best, bpm = s, b
    beat = 60 / bpm
    bar = 4 * beat
    dur = len(x) / SR
    # loudness to avoid a fade-out tail
    rms = np.sqrt(np.convolve(x ** 2, np.ones(SR) / SR, 'same'))
    loud = rms[::SR // 10]
    end_ok = dur - 4   # generated songs end with a final chord
    ref = np.median(loud)
    for k in range(len(loud) - 1, 0, -1):
        if loud[k] > ref * 0.7:
            end_ok = min(end_ok, k / 10)
            break
    # feature: mel-ish band energies per frame
    bands = np.array_split(np.arange(S.shape[0]), 24)
    F = np.stack([S[b].mean(0) for b in bands])
    w = int(1.0 * fps)  # compare 1 s windows
    res = []
    for a in np.arange(0.3, 12, 0.02):
        ia = int(a * fps)
        for n in range(4, 64):
            L = n * bar
            if L < 40:
                continue
            e = a + L
            if e + 2.2 > end_ok:
                break
            ie = int(e * fps)
            if ie + w >= F.shape[1]:
                break
            d1 = np.mean((F[:, ia:ia + w] - F[:, ie:ie + w]) ** 2)       # what follows the seam
            d0 = np.mean((F[:, ia - w // 2:ia] - F[:, ie - w // 2:ie]) ** 2) if ia > w // 2 else d1   # what leads in
            res.append((d1 + d0, a, e, n))
    res.sort()
    print(f'bpm {bpm:.2f}  bar {bar:.3f} s  usable to {end_ok:.1f} of {dur:.1f} s')
    for r in res[:5]:
        print(f'  loop {r[1]:.2f} -> {r[2]:.2f}  ({r[3]} bars, {r[2] - r[1]:.1f} s)  score {r[0]:.4f}')


if __name__ == '__main__':
    main()
