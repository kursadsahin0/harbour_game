"""Cozy 96 BPM D-major cue for the LAST HARBOR brag video, with SFX on the same beat grid."""
import numpy as np, wave, sys

SR = 48000
DUR = 638 / 30  # = video length
N = int(SR * DUR)
B = 60 / 96            # beat
S16 = B / 4
t_all = np.arange(N) / SR
mix = {k: np.zeros(N) for k in ("pad", "arp", "bass", "drums", "sfx")}

def hz(m): return 440 * 2 ** ((m - 69) / 12)

def add(bus, start, sig, gain=1.0):
    i = int(start * SR)
    if i >= N: return
    j = min(N, i + len(sig))
    mix[bus][i:j] += sig[: j - i] * gain

def env(n, a, d, sustain=0.0, r=0.0):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * (sustain + (1 - sustain) * np.exp(-t / max(d, 1e-4)))
    if r:
        rel = int(r * SR); e[-rel:] *= np.linspace(1, 0, rel)
    return e

def lp(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR); y = np.zeros_like(x); s = 0.0
    for i in range(len(x)):
        s = (1 - a) * x[i] + a * s; y[i] = s
    return y

def lp_fast(x, cutoff, passes=2):
    # cheap smoothing via repeated moving average (keeps the python loop off long buffers)
    k = max(1, int(SR / cutoff / 2))
    for _ in range(passes):
        x = np.convolve(x, np.ones(k) / k, mode="same")
    return x

# chords per bar (4 beats = 2.5 s): D Bm G A  D Bm G A  D
CH = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]] * 2 + [[62, 66, 69]]
ROOT = [38, 35, 31, 33] * 2 + [38]
bars = int(np.ceil(DUR / (4 * B)))

for b in range(min(bars, len(CH))):
    st = b * 4 * B
    ln = 4 * B + 0.4 if b < len(CH) - 1 else DUR - st
    n = int(ln * SR); tt = np.arange(n) / SR
    pad = np.zeros(n)
    for m in CH[b]:
        f = hz(m)
        for det in (-0.12, 0.12):
            ph = 2 * np.pi * f * (1 + det / 100) * tt
            pad += 0.5 * np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.07 * np.sin(3 * ph)
    pad *= env(n, 0.35, 99, 1.0, 0.45)
    add("pad", st, pad, 0.05)

    # bass from bar 2: root on beats 1 and 3, syncopated pickup on the "and" of 4
    if b >= 1:
        for bt, m_off, l in ((0, 0, 1.6 * B), (2, 0, 1.4 * B), (3.5, 7, 0.45 * B)):
            n2 = int(l * SR); t2 = np.arange(n2) / SR; f = hz(ROOT[b] + m_off)
            sig = (np.sin(2 * np.pi * f * t2) + 0.25 * np.sin(4 * np.pi * f * t2)) * env(n2, 0.006, 0.5, 0.35, 0.05)
            add("bass", st + bt * B, sig, 0.32)

    # plucked arpeggio (8ths) from bar 1, 16th sparkle during bars 4-6 (fishing + growth)
    pattern = [0, 1, 2, 1, 2, 3, 2, 1]
    tones = CH[b] + [CH[b][0] + 12]
    step = B / 2
    count = 8
    if 3 <= b <= 5:
        step = B / 4; count = 16; pattern = [0, 1, 2, 3, 2, 1, 2, 3] * 2
    if b == len(CH) - 1:
        count = 4
    for k in range(count):
        m = tones[pattern[k % len(pattern)]] + 12
        n3 = int(0.5 * SR); t3 = np.arange(n3) / SR; f = hz(m)
        tri = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * t3))
        sig = (0.75 * tri + 0.25 * np.sin(4 * np.pi * f * t3)) * env(n3, 0.003, 0.16)
        add("arp", st + k * step, sig, 0.10 if step < B / 2 else 0.13)

# drums: soft kick on 1 and 3 from bar 3, shaker on off-beats from bar 4; stop for the end card ring-out
def kick():
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 70 * np.exp(-t / 0.04)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.14)
rng = np.random.default_rng(7)
def shaker():
    n = int(0.09 * SR); x = rng.standard_normal(n)
    x = x - lp_fast(x, 4000); return x * env(n, 0.004, 0.025)
end_t = 30 * B
for beat in range(int(DUR / B) + 1):
    tb = beat * B
    if tb >= end_t: break
    if beat >= 8 and beat % 2 == 0: add("drums", tb, kick(), 0.42)
    if beat >= 12: add("drums", tb + B / 2, shaker(), 0.05)

# --- SFX, all on the 16th grid, in key (D major) ---
def q(t): return round(t / S16) * S16
def bell(m, gain, dec=1.6):
    n = int(3.2 * SR); t = np.arange(n) / SR; f = hz(m)
    parts = [(1, 1.0, dec), (2.0, 0.5, dec * 0.7), (2.76, 0.32, dec * 0.5), (5.4, 0.18, dec * 0.3)]
    sig = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in parts)
    return sig * np.minimum(1, t / 0.004) * gain
def plop():
    n = int(0.3 * SR); t = np.arange(n) / SR
    f = 900 * np.exp(-t / 0.05) + 250
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.07)
    nz = lp_fast(rng.standard_normal(n), 2500) * env(n, 0.001, 0.05)
    return body * 0.8 + nz * 0.6
def swish(l=0.35):
    n = int(l * SR); x = rng.standard_normal(n); x = lp_fast(x, 3000)
    t = np.arange(n) / SR; e = np.sin(np.pi * t / l) ** 2
    return x * e
def sparkle(start, notes, gain):
    for i, m in enumerate(notes):
        add("sfx", start + i * S16 / 2, bell(m, gain, 0.5), 1)

add("sfx", 0.0, bell(74, 0.22, 2.2))                 # lighthouse bell on the hook
add("sfx", q(8.03) - 0.25, swish(0.3), 0.10)          # rod swing
add("sfx", q(8.03) + 0.05, plop(), 0.16)              # bobber lands
add("sfx", q(9.2), plop(), 0.10)                      # bite
sparkle(q(9.55), [74, 78, 81, 86], 0.10)              # perfect hit
sparkle(q(11.02), [81, 86], 0.08)                     # catch
for cut in (4 * B, 8 * B, 12 * B, 20 * B, 25 * B, 30 * B):
    add("sfx", cut - 0.18, swish(0.24), 0.05)         # soft air on each cut
add("sfx", 25 * B, bell(69, 0.20, 2.0))               # lighthouse lights
add("sfx", 30 * B, bell(74, 0.22, 2.6))               # end card
add("sfx", 30 * B + B, bell(81, 0.12, 2.4))

# --- mix ---
gains = {"pad": 1.0, "arp": 0.9, "bass": 1.0, "drums": 0.9, "sfx": 0.85}
out = sum(mix[k] * g for k, g in gains.items())
# gentle sidechain-ish dip of pad/arp under kicks is skipped; just a fade in/out
fi = int(0.04 * SR); out[:fi] *= np.linspace(0, 1, fi)
fo = int(1.2 * SR); out[-fo:] *= np.linspace(1, 0, fo) ** 1.5
# stereo: arp and sparkle slightly wide via tiny delay
L = out.copy(); R = out.copy()
d = int(0.012 * SR); R[d:] = out[:-d] * 0.6 + out[d:] * 0.4
st = np.stack([L, R], 1)
st = np.tanh(st * 1.4) / np.tanh(1.4)
st *= 0.89 / np.max(np.abs(st))
pcm = (st * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("ok", DUR)
