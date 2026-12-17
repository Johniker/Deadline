"""Instruments for the DeadLane suite. All positions are in sixteenths.
Run remix.py to render the full mixes. No instruments are synthesized in-game.
"""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR, BPM, BARS = 44100, 110, 48
STEP = 15/BPM
SIZE = round(SR*STEP*16*BARS)
TAU = np.pi*2


def filt(sound, hz, kind='lowpass', order=2):
    return sosfilt(butter(order, hz, kind, output='sos', fs=SR), sound, axis=0)


def seconds(duration):
    return np.arange(round(duration*SR))/SR


def gate(t, attack, release):
    return np.minimum(1, t/attack)*np.minimum(1, (t[-1]-t)/release)


def layer(bus, start, samples):
    """Wrap the tails of notes, delays and reverb onto the next downbeat."""
    i = round(start*STEP*SR) % SIZE
    k = min(len(samples), SIZE-i)
    bus[i:i+k] += samples[:k]
    bus[:len(samples)-k] += samples[k:]


class Band:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.dry = np.zeros((SIZE, 2), dtype=np.float32)
        self.send = np.zeros_like(self.dry)

    def play(self, pos, sound, level, pan=0, wet=0):
        stereo = (sound*level)[:, None]*np.sqrt([1-pan, 1+pan])
        layer(self.dry, pos, stereo)
        if wet:
            layer(self.send, pos, stereo*wet)

    def mix(self):
        # A short early reflection and a filtered, gradually widening echo.
        t = seconds(2.4)
        for ch in range(2):
            dry = self.send[:, ch]
            ir = filt(self.rng.normal(size=len(t)), [280, 5800], 'bandpass')
            ir *= np.exp(-2.95*t)*gate(t, .11, .16)
            ir[t < .028] = 0
            tail = fftconvolve(dry, ir/np.linalg.norm(ir))
            layer(self.dry[:, ch], 0, tail*.78)
            echo = filt(self.send[:, 1-ch], [300, 4100], 'bandpass')
            for beats, level in [(.22, .21), (3, .46), (6, .2), (9, .09)]:
                layer(self.dry[:, ch], beats+.07*ch, echo*level)
        return self.dry

    def hit(self, pos, kind, level, pan=0, pitch=1):
        t = seconds(1.3 if kind=='wash' else .48)
        noise = self.rng.normal(size=len(t))
        wet = .04
        if kind=='kick':
            p = TAU*(51*t + 1.94*(1-np.exp(-64*t)) + .61*(1-np.exp(-285*t)))
            wave = np.tanh(1.62*np.sin(p))*np.exp(-10*t)
            wave += (.22*noise+.28*np.sin(p*3))*np.exp(-205*t)
            wet = 0
        elif kind=='snare':
            p = TAU*(181*t + .84*(1-np.exp(-76*t)))*pitch
            body = (.86*np.sin(p)+.31*np.sin(1.47*p))*np.exp(-21*t)
            snap = filt(noise, [970, 10400], 'bandpass')
            # Three short offsets give the backbeat a soft clap behind the snare.
            tail = sum(np.exp(-6000*(t-i)**2) for i in (.009, .021, .036))
            wave = np.tanh(body+snap*(.88*np.exp(-15*t)+.36*tail))
            wet = .17
        elif kind in ('tom', 'rim'):
            p = TAU*(pitch*147*t+.61*(1-np.exp(-55*t)))
            wave = (np.sin(p)+.43*np.sin(1.59*p)+.31*np.sin(2.16*p))*np.exp(-14*t)
            wave += .4*filt(noise, [470, 5100], 'bandpass')*np.exp(-65*t)
            if kind=='rim':
                wave = (.72*np.sin(4*p)+.54*np.sin(6.41*p)+noise*.38)*np.exp(-53*t)
            wet = .32
        else:
            body = filt(noise, [6900, 15300], 'bandpass')
            wave = body*np.exp(-{'hat':64, 'open':14, 'brush':33, 'wash':4}[kind]*t)
            if kind=='brush':
                wave *= np.minimum(1, t/.016)
            wet = .15
        self.play(pos, wave*gate(t, .0007, .015), level, pan, wet)

    def note(self, pos, key, length, kind, level, pan=0, slide=0):
        t = seconds(STEP*length)
        hz = 440*2**((key-69)/12)
        # Exponentially settling pitch bends, then a small delayed vibrato.
        p = TAU*hz*(t+slide*.059*.045*(1-np.exp(-t/.045)))
        p += .00048*hz*np.sin(TAU*5.2*t)*np.minimum(1, t/.28)
        rand = self.rng
        wet, attack, release = .43, .005, .072
        if kind in ('pad', 'bow', 'brass'):
            # Independent string players with slightly different pitch, phase and bow noise.
            wave = np.zeros_like(t)
            for detune in (-.007, -.002, .003, .008):
                phase = p*(1+detune)+rand.uniform(-np.pi, np.pi)
                for k in range(1, 10):
                    wave += np.sin(phase*k)*(.24/k)
            wave += .044*filt(rand.normal(size=len(t)), [560, 2100], 'bandpass')
            if kind=='pad':
                wave = filt(wave, 1080)
                attack, release, wet = .23, .42, .61
            elif kind=='brass':
                wave = np.tanh(wave*2.7+.23*np.sin(p/2))
                wave *= .5+.5*np.exp(-3.2*t)
                attack, release = .043, .19
            else:
                wave *= np.exp(-6.3*t)
                attack, wet = .024, .28
        elif kind=='lute':
            # Paired strings with a moving plectrum position and resonant wooden body.
            pick = rand.uniform(.16,.27)
            wave = np.zeros_like(t)
            for k in range(1, min(22, int(14500/hz))):
                partial = p*k*(1+.000018*k*k)
                strength = np.sin(np.pi*k*pick)*np.exp(-(2.86+.44*k)*t)/k**.84
                wave += (.76*np.sin(partial)+.59*np.sin(partial*1.0037))*strength
            wave += .28*filt(rand.normal(size=len(t)), [800, 5700], 'bandpass')*np.exp(-112*t)
            wave += .44*filt(wave, [350, 970], 'bandpass')
            attack, wet = .0015, .47
        elif kind in ('glass', 'wood', 'bell'):
            decay = {'glass':2.65, 'wood':5.8, 'bell':1.69}[kind]
            wave = np.sin(p)*np.exp(-decay*t)
            overtones = {'glass':(2.01, 3.98, 5.43), 'wood':(2, 3.97, 8.86),
                         'bell':(1.5, 2.006, 2.71)}[kind]
            for k, ratio in enumerate(overtones):
                wave += .43/(k+1)*np.sin(p*ratio)*np.exp(-(decay+3+2*k)*t)
            wave += .16*rand.normal(size=len(t))*np.exp(-167*t)
            if kind=='wood':
                wave += .3*np.sin(p*.997)*np.exp(-8*t)
            wet = .61
        elif kind=='reed':
            breath = filt(rand.normal(size=len(t)), [1300, 4900], 'bandpass')
            wave = np.sin(p)+.22*np.sin(2*p)+.12*np.sin(3*p)+.18*breath
            wave *= .76+.24*np.sin(5.5*t)
            attack, wet, release = .064, .72, .18
        elif kind=='pulse':
            wave = np.sin(p+1.67*np.sin(2*p)*np.exp(-7*t))+.3*np.sin(p*1.006)
            wave *= np.exp(-3.8*t)
            wet = .53
        else:
            raise ValueError(kind)
        self.play(pos, wave*gate(t, attack, release), level, pan, wet)
