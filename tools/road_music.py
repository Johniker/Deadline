"""Render the archived v0.49 tracks as legacy-*.mp3 without replacing the current score.

Run python tools/road_music.py from the project root. Requires the same
NumPy, SciPy and imageio-ffmpeg installation as remix.py. Positions in
the arrangement are sixteenth notes on the 110 BPM grid of The Rush.
"""
import subprocess
import sys
from hashlib import sha256

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe

from remix import OUT, SOURCE_HASH, export
from score import BARS, SIZE, SR, STEP, TAU, Band, filt, gate, layer, seconds

# Each 8-bar phrase has a bass movement, a second ending, a set of
# syncopations and a sparse top line (bar, sixteenth, MIDI, duration).
# The lower fifths stay out of the range of the gun transients.
PARTS = {
    'desert': (
        'Dust Run', [33,33,34,31,33,29,31,28], [29,31,34,33],
        [[0,3,6,9,14],[0,2,6,11,13],[0,5,8,11],[0,3,7,10,14]],
        [(0,2,57,4),(0,8,64,5),(0,14,62,2),(1,1,60,6),(1,10,58,3),
         (2,0,58,6),(2,9,65,4),(3,3,62,8),(4,6,57,3),(4,10,60,3),
         (4,13,64,5),(5,5,65,5),(6,2,62,6),(6,10,58,3),(7,0,56,7)]),
    'snow': (
        'Cold Front', [33,29,36,31,33,29,26,28], [33,36,31,29],
        [[0,6,10,14],[0,3,7,12],[0,6,9,14],[0,4,10]],
        [(0,0,64,10),(0,12,60,4),(1,2,57,9),(2,6,55,4),(2,12,60,9),
         (3,8,59,6),(4,0,64,11),(4,13,67,5),(5,6,65,10),(6,3,62,7),
         (6,12,57,5),(7,4,59,9)]),
    'jungle': (
        'Under Canopy', [33,31,26,33,29,31,33,33], [26,29,31,28],
        [[0,3,7,10,13],[0,6,9,12],[0,3,6,11,14],[0,5,8,10,15]],
        [(0,3,57,4),(0,11,60,4),(1,2,55,5),(1,9,62,4),(2,6,53,4),
         (2,12,57,4),(3,3,52,5),(4,5,53,5),(4,11,60,3),(5,3,55,4),
         (5,10,62,4),(6,0,64,4),(6,6,60,5),(7,1,57,7)]),
    'forest': (
        'Black Pines', [33,33,29,28,33,36,34,28], [29,26,28,28],
        [[0,3,8,11],[0,6,9,14],[0,3,6,10,13],[0,6,10]],
        [(0,0,45,9),(0,12,52,5),(1,4,51,7),(2,2,53,10),(3,0,52,11),
         (4,6,57,8),(5,0,55,10),(5,13,52,4),(6,6,53,9),(7,4,47,10)])
}


def samples():
    source = OUT / 'the-rush-classic.mp3'
    if sha256(source.read_bytes()).hexdigest() != SOURCE_HASH:
        raise ValueError('Expected the original CC0 The Rush recording')
    # Four bass articulations from the intro. Resample them to play a
    # different rhythm and harmony, preserving the recorded pick attack.
    raw = subprocess.check_output([get_ffmpeg_exe(), '-v', 'error', '-i',
        str(source), '-t', '12', '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'])
    sound = np.frombuffer(raw, '<f4')
    return [sound[round(k*STEP*SR):round((k+6)*STEP*SR)] for k in (0, 3, 6, 8)]


def bass(bank, audio, at, root, duration, level, accent):
    t = seconds(duration*STEP)
    hz = 440*2**((root-69)/12)
    ph = TAU*hz*(t+.0011*(1-np.exp(-84*t)))
    sub = np.sin(ph)+.28*np.sin(2*ph+.4)+.11*np.sin(3*ph)
    grit = np.sin(ph*2+.65*np.sin(ph*3)*np.exp(-7*t))
    growl = np.tanh(grit*2.7+.35*np.sin(4*ph))
    clip = bank[accent]
    bite = np.interp(t*SR*hz/55, np.arange(len(clip)), clip, right=0)
    envelope = gate(t,.004,.042)*(.52+.48*np.exp(-7*t))
    sound = .52*sub + .28*growl + 1.65*bite
    audio.play(at, filt(sound, 1800)*envelope, level)


def instrument(band, at, key, beats, world, level, pan):
    t = seconds(beats*STEP+.28)
    hz = 440*2**((key-69)/12)
    p = TAU*hz*t
    noise = band.rng.normal(size=len(t))
    # A bent double course, a felt piano, resonant hardwood or low horns.
    if world=='desert':
        bend = -.004*hz*(1-np.exp(-38*t)) + .07*np.sin(31*t)
        env = gate(t,.003,.18)*np.exp(-3.2*t)
        tone = sum(np.sin((p*d+bend)*k)*np.exp(-1.1*(k-1)*t)*a
                   for d in (.996,1.005) for k,a in [(1,.44),(2,.31),(3,.23),(5,.12)])
        tone += .24*filt(noise, [550,3100],'bandpass')*np.exp(-76*t)
    elif world=='snow':
        env = gate(t,.012,.26)*np.exp(-1.25*t)
        tone = sum(a*np.sin(p*r+.32*np.sin(p*2)*np.exp(-21*t))*np.exp(-t*(r-1))
                   for r,a in [(1,.49),(1.003,.39),(2.001,.34),(3.005,.13),(4.015,.095)])
        tone += .1*filt(noise, [180,1600],'bandpass')*np.exp(-46*t)
    elif world=='jungle':
        env = gate(t,.003,.14)*np.exp(-4.4*t)
        tone = np.sin(p)+.41*np.sin(3.96*p)*np.exp(-15*t)+.21*np.sin(5.37*p)*np.exp(-34*t)
        tone += .36*filt(noise, [500,3500],'bandpass')*np.exp(-95*t)
    else:
        env = gate(t,.13,.32)*np.exp(-.81*t)
        tone = sum(np.tanh(1.7*np.sin(d*p-.008*hz*(1-np.exp(-31*t)))) for d in [.993,1,1.008])*.38
        tone += .25*np.sin(2*p+.24*np.sin(27*t))
    band.play(at, filt(tone, 2500)*env, level, pan, .67)


def kit_bar(kit, pump, world, bar, quiet, lift):
    a,b = 16*bar,bar%8
    kicks = [[0,6,10],[0,3,7,10],[0,6,9,14],[0,3,7,10,15]][b%4]
    if quiet:
        kicks = [0,10] if world!='jungle' else [0,6,11]
    for k in kicks:
        kit.hit(a+k, 'kick', .77 if k==0 else .58)
        layer(pump,a+k,np.exp(-seconds(.27)*15))
    for k in ([8] if quiet else [4,12]):
        kit.hit(a+k+.045,'snare',.39 if k==4 else .44,0,.91)
        kit.hit(a+k+.121,'tom',.14,-.12,1.16)
        kit.hit(a+k+.09,'brush',.18,.32)
    if b in [1,3,5,7] and not quiet:
        kit.hit(a+10.98,'snare',.087,-.29,.89)
    if b in [0,4] and not quiet:
        kit.hit(a,'wash',.075,.37)
    for k in range(0,16,1 if lift else 2):
        drift = .06*(k%2)+kit.rng.uniform(-.02,.02)
        if quiet and k%4!=2:
            continue
        sound = 'open' if k==14 and b%2 else 'brush' if k%2 else 'hat'
        kit.hit(a+k+drift,sound,[.055,.052,.095,.037][k%4]*kit.rng.uniform(.85,1.2),.36*(-1)**(k//2))
    hits = {'desert':[3,7,10,13], 'snow':[6,14], 'jungle':[2,5,7,9,12,14], 'forest':[0,6,11]}[world]
    for i,k in enumerate(hits):
        pitch = [.68,1.12,1.47,.8][(b+i)%4]
        kit.hit(a+k+.035,'tom',(.225 if world=='jungle' else .142)*(.78+.18*(i%2)),.54*(-1)**i,pitch)
        if world in ['desert','jungle']:
            kit.hit(a+k+.56,'brush',.086,-.48*(-1)**i)
    if b==7 and not quiet:
        for i,k in enumerate([10,11,13,14,15,15.5]):
            kit.hit(a+k,'tom' if i!=2 else 'snare',.13+.024*i,.53-.21*i,1.41-.155*i)


def render(world, bank):
    title, progression, ending, motifs, hook = PARTS[world]
    seed = 1200 + list(PARTS).index(world)*10
    kit, low, color = Band(seed), Band(seed+1), Band(seed+2)
    pump = np.zeros(SIZE,dtype=np.float32)
    for bar in range(BARS):
        a,b,section = 16*bar,bar%8,bar//8
        quiet = section==3 and b<4
        lift = section in [2,4] or (section==5 and b<6)
        alternate = section in (1,3,5) and b>=4
        root = ending[b-4] if alternate else progression[b]
        kit_bar(kit, pump, world, bar, quiet, lift)
        pattern = [0,6,12] if quiet else motifs[(b+section//2)%4]
        for j,k in enumerate(pattern):
            gap = pattern[j+1]-k if j+1<len(pattern) else 16-k
            note = root+7 if k>=13 and b in [1,5,7] else root
            bass(bank,low,a+k,note,min(3.9,gap-.18),.49 if j==0 else .42,(bar+j)%4)
        # Gently moving fifths. The short responses leave the center open for shots.
        for j,key in enumerate([root+12,root+19,root+24]):
            color.note(a-.3,key,18,'pad',.091 if not quiet else .14,[-.65,.53,.27][j])
        if lift or b in (3,7):
            for j,k in enumerate(([2,6,10,14] if world=='snow' else [3,6,11])):
                color.note(a+k,root+(19 if j%2 else 12),3.6,'bow',.14,.36*(-1)**j)
        if alternate:
            for j,k in enumerate([2,10] if b!=7 else [0,6,12]):
                instrument(color,a+k,root+24+(7 if (j+b)%2 else 0),5,world,.166,.28*(-1)**j)
        elif section!=1 or b<2:
            for measure,k,key,dur in hook:
                if measure!=b or (section==0 and b<2) or (quiet and k>5):
                    continue
                shift = -12 if section==3 and key>=57 else 0
                level = .21 if world in ('forest','snow') else .245
                instrument(color,a+k+(.07 if b%2 else 0),key+shift,dur,world,level,.22*(-1)**b)
        if b==7:
            t = seconds(16*STEP)
            wash = filt(color.rng.normal(size=len(t)), [900,4400], 'bandpass')
            color.play(a,wash*(t/t[-1])**4*gate(t,.01,.025),.092,.3,.43)
            color.hit(a+15.93,'wash',.13,-.54)
    # Room and delay tails wrap in Band.mix. A short kick envelope gives
    # the bass space without pumping the entire master or the game's SFX.
    drums = filt(kit.mix(),10400)
    bassline = low.dry*(1-.5*np.minimum(1,pump[:,None]))
    instruments = filt(color.mix(),112,'highpass')*(1-.18*pump[:,None])
    mix = np.zeros_like(kit.dry)
    for layer_audio, rms in [(drums,.091),(bassline,.103),(instruments,.062)]:
        mix += layer_audio*(rms/layer_audio.std())
    mix = .88*np.tanh(filt(mix,31,'highpass')*1.25)
    mix *= .146/mix.std()
    export('legacy-'+world,mix,title,'DeadLane / tebruno99','128k')


if __name__=='__main__':
    clips = samples()
    for region in sys.argv[1:] or PARTS:
        render(region,clips)
