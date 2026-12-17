"""Build the five region mixes. See dist/assets/music/CREDITS.md for source and usage."""
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe
from score import Band, BARS, BPM, SR, SIZE, STEP, filt, layer, seconds

OUT = Path('dist/assets/music')
SOURCE_HASH = '25f3056aa69985f878fd70526b4661d3f0492f1c4adb1174dadea837ac265f5d'
# Track, melody voice, level, countermelody voice, level
WORLDS = {
    'afterglow': ('pulse', .153, 'brass', .14),
    'sunstrike': ('lute', .169, 'reed', .085),
    'white-current': ('glass', .136, 'bow', .2),
    'green-pulse': ('wood', .163, 'pulse', .09),
    'hollow-crown': ('bell', .112, 'brass', .156)
}
# A minor, C major, G major, F major. Every fourth bar lands in the same place.
CHORDS = [(45,52,60,64), (48,55,59,64), (43,50,59,62), (41,52,57,60)]
# Recurring theme. Each pair is a sixteenth offset and a MIDI pitch.
HOOK = [
    [(0,69),(6,76),(9,74),(14,72)], [(3,67),(6,71),(10,72)],
    [(0,71),(6,74),(11,69)], [(2,67),(6,64),(9,65),(14,67)],
    [(0,69),(6,76),(9,74),(14,72)], [(2,79),(5,76),(10,72)],
    [(0,74),(6,71),(11,67),(14,69)], [(0,65),(6,64)]
]
ANSWER = [
    [(3,64),(7,67),(10,69)], [(0,72),(6,67),(11,64)],
    [(3,62),(7,67),(10,71)], [(0,69),(9,67)],
    [(0,64),(3,67),(6,69),(12,72)], [(0,71),(3,72),(9,76)],
    [(0,74),(6,67),(10,71)], [(2,72),(6,69)]
]


def backing(source):
    if sha256(source.read_bytes()).hexdigest()!=SOURCE_HASH:
        raise ValueError('Expected the original The Rush recording, see CREDITS.md')
    args = [get_ffmpeg_exe(), '-v','error','-i',str(source),
            '-ar',str(SR),'-ac','2','-f','f32le','-']
    raw = np.frombuffer(subprocess.check_output(args), '<f4').reshape(-1,2)
    # Keep the original bass stabs. Leave an opening for the bridge at bar 32.
    order = [0,4,8,12,48,52,16,20,40,44,56,60]
    bar = 16*STEP*SR
    groove = np.empty((SIZE,2), dtype=np.float32)
    for i, b in enumerate(order):
        a, end = round(4*i*bar), round(4*(i+1)*bar)
        s = round(b*bar)
        part = raw[s:s+end-a].copy()
        start = round(order[(i+1)%len(order)]*bar)
        # Match the pickup leading into each new section.
        fade = np.linspace(0, 1, 960)[:,None]
        tail = raw[start-len(fade):start] if start else 0
        part[-len(fade):] = part[-len(fade):]*(1-fade)+tail*fade
        groove[a:end] = part*(.119/part.std())
    return filt(groove, 3900)


def rhythm():
    kit = Band(344)
    bed = Band(345)
    pump = np.zeros(SIZE)
    for bar in range(BARS):
        a, b = 16*bar, bar%8
        chord = CHORDS[b%4]
        bridge = 32<=bar<36
        peak = 8<=bar<16 or 24<=bar<32 or bar>=40
        if b==0:
            kit.hit(a,'wash',.094,-.25)
        kicks = [[0,6,10], [0,3,7,10], [0,6,9,14], [0,3,7,10]][b%4]
        if bridge:
            kicks = [0,10]
        for k in kicks:
            kit.hit(a+k,'kick',.52 if k==0 else .405)
            layer(pump,a+k,np.exp(-seconds(.22)*17))
        for k in ([8] if bridge else [4,12]):
            kit.hit(a+k+.044,'snare',.36)
        if b in (1,4,6):
            kit.hit(a+11,'snare',.088,-.22,.92)
        for k in range(0,16,1 if peak else 2):
            dt = (.075 if k%2 else 0)+kit.rng.uniform(-.027,.027)
            if not bridge or k%4==2:
                kit.hit(a+k+dt, 'open' if k%8==6 else 'hat',
                        (.123 if k%4==2 else .064)*kit.rng.uniform(.8,1.1), (-1)**(k//2)*.35)
        if b==7:
            for j, k in enumerate([10,11,13,14,15,15.5]):
                kit.hit(a+k, 'tom' if j<4 else 'snare', .098+j*.018, j*.18-.48, 1.65-j*.16)
            t = seconds(STEP*16)
            kit.play(a, filt(kit.rng.normal(size=len(t)), [1800,6800], 'bandpass')*(t/t[-1])**3,.178)
        for j, key in enumerate(chord):
            bed.note(a-.5,key,19,'pad',.091,(j-1.5)*.49)
        if not bridge:
            for k, key in [(0,chord[0]),(3,chord[1]),(6,chord[2]),(10,chord[1]),(14,chord[2])]:
                bed.note(a+k, key, 2.8, 'bow', .167 if k%2==0 else .12, .17)
    return kit.mix(), bed.mix(), (1-.32*pump[:,None])

def colors(world):
    voice, level, reply, reply_level = WORLDS[world]
    band = Band(108+list(WORLDS).index(world))
    for bar in range(BARS):
        a,b = bar*16, bar%8
        chord = CHORDS[b%4]
        section = bar//8
        # The same contour answers the hook in a new register and a new voice.
        call = (ANSWER if section in (1,4) else HOOK)[b]
        if section==3:
            call = [(k, note-12) for k,note in call]
        if world=='sunstrike':
            for j,k in enumerate([0,3,6,9,10,14] if b%2==0 else [0,6,9,11,14]):
                band.hit(a+k, 'rim' if j in (1,4) else 'tom',
                         .126 if j%2==0 else .094, (-1)**j*.48, [1.01,1.3,1.49][j%3])
            if b in (0,4):
                call = [(0,69),(5,71),(6,72),(10,76),(13,77),(14,76)]
            if b in (3,7):
                call = [(0,69),(4,67),(7,65),(10,64)]
        elif world=='green-pulse':
            for j,k in enumerate([0,3,5,6,9,11,14,15]):
                band.hit(a+k+.035, 'rim' if j%3==2 else 'tom', .139 if j%2 else .09,
                         (-1)**j*.54, [1.58,1.25,1.04,.85][(j+b)%4])
                band.hit(a+k+.52,'brush',.104,(-1)**j*.7)
            if section%2==0:
                call = [[(0,69),(3,72),(6,76),(10,72),(13,69)],
                        [(1,67),(5,72),(11,76),(14,79)],
                        [(0,74),(3,71),(6,67),(11,62)],
                        [(1,65),(4,69),(7,72),(10,69)]][b%4]
            else:
                call = [(k+1 if k%4==0 else k,note) for k,note in call]
        elif world=='white-current':
            # Retain the little glass arpeggios and stereo gusts of the snow theme.
            for j,c in enumerate([0,1,3,1,2,1,3,2]):
                band.note(a+j*2,chord[c]+12,3,'glass',.048,(-1)**j*.64)
            for pan in (-.68,.68):
                t = seconds(30*STEP)
                air = filt(band.rng.normal(size=len(t)), [500,2450], 'bandpass')
                band.play(a-11,air*np.sin(np.pi*t/t[-1])**2,.055,pan)
            if b%2==0:
                call = [(0,81),(6,79),(10,76),(14,74)]
        elif world=='hollow-crown':
            for j,k in enumerate([0,6,10]):
                band.note(a+k, chord[0]+(7 if j==1 else 0), 5, 'brass', .103, (-1)**j*.35)
            call = [[(0,57),(6,64),(10,60)], [(3,67),(8,64),(14,60)],
                    [(0,59),(6,62),(11,57)], [(0,53),(10,64)]][b%4] if section%2==0 else [
                    (k, key-12) for k,key in call if k<14]
        else:
            for j,k in enumerate([2,5,8,11,14]):
                band.note(a+k,chord[(j+b)%4]+12,3,'pulse',.061,(-1)**j*.62)

        for j,(k,key) in enumerate(call):
            length = (call[j+1][0] if j+1<len(call) else 17)-k
            if (section==2 and b<4) or (section==4 and j%2):
                continue
            if b==7 and k>=10:
                break
            accent = 1 if j==0 else .84 if length>1 else .63
            band.note(a+k,key,min(9,length+1.6),voice,level*accent,.13,
                      -.83 if voice=='lute' and j==0 else 0)
        if b%2 or section in (2,4,5):
            for k,key in [(0,chord[1]),(9,chord[2])]:
                octave = 12 if reply in ('reed','bow') else 0
                band.note(a+k,key+octave,7.8,reply,reply_level,-.23,-.52 if reply=='reed' else 0)
    return band.mix()


def export(name, samples, title, artist, bitrate):
    mix = filt(samples, 31, 'highpass')
    fade = np.linspace(0, 1, 110)[:, None]
    mix[:len(fade)] *= fade
    mix[-len(fade):] *= fade[::-1]
    path = OUT/(name+'.mp3')
    subprocess.run([get_ffmpeg_exe(),'-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',
        '-codec:a','libmp3lame','-b:a',bitrate,'-metadata','title='+title,
        '-metadata','artist='+artist,'-metadata','album=DeadLane',str(path)],
        input=mix.astype('<f4').tobytes(), check=True)
    print(path, BPM, round(len(mix)/SR,3), path.stat().st_size, flush=True)


def render(kit, bed, duck, base):
    # The shared bus plays continuously. Only the quieter instrumental stems crossfade.
    rhythm_bus = kit + duck*(base + bed*.86)
    rhythm_bus = .9*np.tanh(rhythm_bus*(.204/rhythm_bus.std()))
    export('the-rush', rhythm_bus, 'The Rush (DeadLane mix)', 'DeadLane / tebruno99', '128k')
    for name in WORLDS:
        melody = duck*colors(name)
        melody = .72*np.tanh(melody*(.097/melody.std()))
        export(name, melody, name.replace('-', ' ').title(), 'DeadLane', '96k')


if __name__=='__main__':
    source = Path(sys.argv[1])
    if source.resolve()==(OUT/'the-rush.mp3').resolve():
        raise ValueError('Keep the original recording outside the output folder')
    base = backing(source)
    render(*rhythm(), base)
