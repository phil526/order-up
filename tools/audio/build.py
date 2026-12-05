"""Cut, level and pack the Higgsfield recordings (5 Dec 2026).
  raw takes:  art/audio/raw/<name>_<take>.mp3   (downloaded generations; see sounds.json for prompts)
  effects ->  src/audio/recorded.ts  (mono 64 kbps mp3, base64, built into the page)
  music   ->  public/music/<name>.mp3 (stereo 112 kbps loop, served beside the page; too big to build in)
python3 tools/audio/build.py [effects|music|stats] [names...]
sounds.json may give an effect "take" (which raw file), "trim" [start, end] seconds and "gain" dB,
and a song "take" and "loop" [start, end] seconds (the loop is cross-faded so it repeats smoothly)."""
import base64
import json
import os
import re
import subprocess
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, 'art', 'audio', 'raw')
SPEC = json.load(open(os.path.join(ROOT, 'tools', 'audio', 'sounds.json')))
SR = 44100


def decode(path, ch=1):
    pcm = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-map', '0:a', '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32).reshape(-1, ch).copy()


def encode(x, rate, ch):
    p = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-',
                        '-map_metadata', '-1', '-b:a', rate, '-f', 'mp3', '-'], input=x.astype(np.float32).tobytes(), capture_output=True, check=True)
    return p.stdout


def raw_path(name, take):
    for ext in ('mp3', 'wav'):
        p = os.path.join(RAW, f'{name}_{take}.{ext}')
        if os.path.exists(p):
            return p
    return None


def rms_db(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)


def effect(name, e):
    path = raw_path(name, e.get('take', 0))
    if not path:
        return None
    x = decode(path)[:, 0]
    if 'trim' in e:
        a, b = e['trim']
        x = x[int(a * SR):int(b * SR)]
    else:
        # drop silence before the sound and after it fades below -45 dB of its peak
        env = np.convolve(np.abs(x), np.ones(256) / 256, 'same')
        on = np.where(env > env.max() * 10 ** (-45 / 20))[0]
        if len(on):
            x = x[max(0, on[0] - 64):min(len(x), on[-1] + 2048)]
    n = len(x)
    x = x - np.mean(x)
    fi, fo = min(64, n // 4), min(int(0.08 * SR), n // 3)
    x[:fi] *= np.linspace(0, 1, fi)
    x[n - fo:] *= np.linspace(1, 0, fo)
    # level: loud part at about -16 dB RMS, peaks under -1 dB
    loud = x[np.abs(x) > np.abs(x).max() * 0.05] if np.any(x) else x
    g = 10 ** ((-16 - rms_db(loud) + e.get('gain', 0)) / 20)
    g = min(g, 10 ** (-1 / 20) / (np.abs(x).max() + 1e-9))
    return encode((x * g)[:, None], '64k', 1), n / SR


def song(name, s):
    path = raw_path(name, s.get('take', 0))
    if not path:
        return None
    x = decode(path, 2)
    a, b = s.get('loop', [0.5, len(x) / SR - 2.5])
    i0, i1 = int(a * SR), int(b * SR)
    xf = int(s.get('xfade', 2.0) * SR)
    body = x[i0:i1].copy()
    # cross-fade the bit after the loop end into the loop start so it repeats without a bump
    tail = x[i1:i1 + xf]
    k = len(tail)
    if k:
        w = np.linspace(0, 1, k)[:, None]
        body[:k] = body[:k] * np.sqrt(w) + tail * np.sqrt(1 - w)
    peak = np.abs(body).max()
    g = min(10 ** ((-18 - rms_db(body)) / 20), 10 ** (-1 / 20) / (peak + 1e-9))
    return encode(body * g, '112k', 2), len(body) / SR


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    only = set(sys.argv[2:])
    if what in ('effects', 'all'):
        out = os.path.join(ROOT, 'src', 'audio', 'recorded.ts')
        old = {}
        if os.path.exists(out):
            old = dict(re.findall(r"^  (\w+): '(data:[^']+)',$", open(out).read(), re.M))
        total = 0
        for name, e in SPEC['effects'].items():
            if only and name not in only:
                continue
            r = effect(name, e)
            if not r:
                print(f'{name:9s} no take yet')
                continue
            mp3, dur = r
            old[name] = 'data:audio/mpeg;base64,' + base64.b64encode(mp3).decode()
            print(f'{name:9s} {dur:4.2f} s {len(mp3) // 1024:3d} KB')
        lines = ['// Cozy sound effects generated with Higgsfield (mirelo text-to-audio), cut and levelled by',
                 '// tools/audio/build.py into small mono mp3s. Prompts: tools/audio/sounds.json.',
                 'export const REC: Record<string, string> = {']
        for name in SPEC['effects']:
            if name in old:
                lines.append(f"  {name}: '{old[name]}',")
                total += len(old[name])
        lines.append('};')
        open(out, 'w').write('\n'.join(lines) + '\n')
        print('recorded.ts', total // 1024, 'KB of base64')
    if what in ('music', 'all'):
        os.makedirs(os.path.join(ROOT, 'public', 'music'), exist_ok=True)
        for name, s in SPEC['music'].items():
            if only and name not in only:
                continue
            r = song(name, s)
            if not r:
                print(f'{name:9s} no take yet')
                continue
            mp3, dur = r
            open(os.path.join(ROOT, 'public', 'music', name + '.mp3'), 'wb').write(mp3)
            print(f'music {name:8s} loop {dur:5.1f} s {len(mp3) // 1024} KB')


if __name__ == '__main__':
    main()
