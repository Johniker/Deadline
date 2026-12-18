"""Render DEADLANE's checkpoint impact. Requires NumPy and FFmpeg.
python tools/medal.py <VSCO-2-CE sample folder> [ffmpeg binary]
CC0 percussion samples at 440300901dfe9275fd84e0b7763af1f8443ae62e.
"""
from functools import lru_cache
from pathlib import Path
import subprocess
import sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 32000
T = np.arange(round(RATE * 1.84)) / RATE
# The HUD starts the sample as text becomes visible. The badge settles
# about a quarter second later, just as the light starts moving across it.
HIT = .253
CYMBAL = 'susp_hit_softmall_mp'
MALLET = 'EthnicLargeMallet_hit_f_1'
RNG = np.random.default_rng(550)
TAU = np.pi * 2


def ffmpeg(*args, pcm=None):
    cmd = [binary, '-nostdin', '-v', 'error', '-y', *map(str, args)]
    return subprocess.run(cmd, check=True, input=pcm, stdout=subprocess.PIPE).stdout


def curve(x):
    return .5 - .5*np.cos(np.clip(x, 0, 1)*np.pi)


def pan(mono, side):
    return np.outer(mono, np.sqrt([1-side, 1+side]))


@lru_cache(None)
def source(name):
    raw = ffmpeg('-i', files[name], '-t', 3, '-ac', 1, '-ar', RATE, '-f', 'f32le', '-')
    x = np.frombuffer(raw, '<f4').astype(float)
    start = max(0, np.argmax(abs(x) > abs(x).max()*.08) - 128)
    return x[start:] / abs(x).max()


def drum(name, start, pitch, length, side=0, reverse=False):
    x = source(name)
    time = T-start
    index = (length-time if reverse else time)*RATE*2**(pitch/12)
    sample = np.interp(index, np.arange(len(x)), x, left=0, right=0)
    attack, release = (length*.85, .032) if reverse else (.002, length*.62)
    return pan(sample*curve(time/attack)*curve((length-time)/release), side)


def noise(low, high):
    freqs = np.fft.rfftfreq(len(T), 1/RATE)
    band = (1-np.exp(-(freqs/low)**4)) / (1+(freqs/high)**4)
    x = np.fft.irfft(np.fft.rfft(RNG.normal(size=len(T)))*band)
    return x / x.std()


def latch(start, pitch):
    # The spring and two short metal contacts of a sliding bolt.
    t = np.maximum(0, T-start)
    x = .38*noise(800, 4900)*np.exp(-t/.006)
    for freq, level, decay in [(414,.25,.04),(921,.14,.026),(1587,.09,.062),(3035,.06,.03)]:
        x += level*np.sin(TAU*freq*pitch*t)*np.exp(-t/decay)
    return x*curve(t/.00045)


def checkpoint():
    # A stroke into the downbeat, then two heavier overlapping drum skins.
    x = .31*drum(CYMBAL, 0, -8, HIT+.012, -.18, reverse=True)
    x += .14*drum(MALLET, .008, -3, .32, .15)
    x += pan(.60*latch(.014, .87)+.27*latch(.069, 1.05), -.17)
    x += .78*drum(MALLET, HIT, -5, .76)
    x += .65*drum('bdrum_f_1', HIT-.009, .1, .9)
    x += .18*drum(CYMBAL, HIT+.005, -9, 1.04, .32)
    x += pan(1.13*latch(HIT+.002, 1.18)+.58*latch(HIT+.036, .92), .12)
    x += pan(.44*latch(HIT+.116, 1.22)+.27*latch(HIT+.128, 1.41), -.24)
    t = np.maximum(0, T-HIT)
    body = 65.4*t+1.67*(1-np.exp(-t/.021))
    thud = np.tanh(1.7*np.sin(TAU*body)+.53*np.sin(TAU*body*2))
    x += pan(.50*thud*curve(t/.003)*np.exp(-t/.17), 0)

    # Spread the release across the stereo field. Keep the weight in
    # the midrange on a phone, with one pitched resonance, no melody.
    for side in (-.7, .7):
        air = noise(220, 1370)*.057 + noise(1700, 4600)*.023
        sweep = curve(T/HIT)*np.exp(-t/.26)
        phase = TAU*(130.81+side*.39)*(t-.0014*(1-np.exp(-t/.058)))
        ring = .68*np.sin(phase)+.44*np.sin(1.5*phase)+.21*np.sin(3*phase)
        ring = np.tanh(ring*2.35)*curve(t/.045)*np.exp(-t/.32)
        glow = (.49*np.sin(phase*4)+.26*np.sin(phase*6)+.29*np.sin(phase*2))*curve(t/.23)*np.exp(-t/.44)
        x += pan(air*sweep + .153*ring + .175*glow, side)
    return x


def master(stereo, output):
    # Reflections use a shared mono input and decorrelated left/right tails.
    n = 1 << (len(T)*2-1).bit_length()
    f = np.fft.rfftfreq(n, 1/RATE)
    eq = (1-np.exp(-(f/59)**3)) / (1+(f/8700)**4)
    eq *= 1+.43*np.exp(-((f-1150)/940)**2)
    mono = np.fft.rfft(stereo.mean(axis=1), n)
    for i in range(2):
        ir = RNG.normal(size=len(T))*np.exp(-T/.33)*curve((T-.019)/.022)
        ir *= .41 / np.linalg.norm(ir)
        for t, gain in [(.023,.16),(.052,.13),(.089,.12),(.148,.07)]:
            ir[round(RATE*(t+i*.006))] += gain
        hall = mono*np.fft.rfft(ir,n)/(1+(f/4100)**2)
        direct = np.fft.rfft(stereo[:,i],n)
        stereo[:,i] = np.fft.irfft((direct+hall)*eq,n)[:len(T)]
    stereo *= (curve(T/.004)*curve((T[-1]-T)/.27))[:, None]
    stereo = np.tanh(stereo/np.percentile(abs(stereo),98.8))
    stereo *= .81/abs(stereo).max()
    print(output.name, 'RMS', round(np.sqrt(np.mean(stereo**2)),3))
    ffmpeg('-f','f32le','-ar',RATE,'-ac',2,'-i','-','-map_metadata','-1',
           '-codec:a','libmp3lame','-b:a','112k',output,pcm=stereo.astype('<f4').tobytes())


if __name__ == '__main__':
    files = {path.stem:path for path in Path(sys.argv[1]).rglob('*.wav')}
    binary = sys.argv[2] if len(sys.argv)>2 else 'ffmpeg'
    master(checkpoint(), ROOT/'dist/assets/sfx/medal.mp3')
