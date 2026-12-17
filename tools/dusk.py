"""Original alternative score for DeadLane. Run python tools/dusk.py from the repo root.
48 bars, 110 BPM. The backing and every part share a sample grid with the first score.
"""
import numpy as np
from score import Band, BARS, SIZE, STEP, TAU, filt, gate, layer, seconds
from remix import export

# A pedal with a falling semitone and a suspended dominant in the turnaround.
# Bass, string voices and the four-note call use MIDI pitches.
PROGRESSION = [
    (33, (45,52,60)), (33, (45,52,59)), (34, (46,53,62)), (33, (45,52,60)),
    (29, (41,48,57)), (29, (41,52,57)), (31, (43,50,58)), (28, (40,47,56))
]
CALL = [
    [(0,64),(6,63),(7,64),(11,60)], [(2,59),(6,57)],
    [(0,65),(6,64),(10,62)], [(2,60),(5,59),(10,57)],
    [(0,60),(6,64),(11,65)], [(0,64),(6,60)],
    [(0,62),(3,60),(6,58),(11,57)], [(0,59),(6,56)]
]
RESPONSE = [
    [(0,57),(3,60),(6,64),(14,63)], [(0,64),(7,59),(10,60)],
    [(0,58),(6,60),(7,62),(12,65)], [(2,64),(9,60)],
    [(0,65),(3,64),(6,60)], [(0,57),(6,60),(11,64)],
    [(0,62),(6,58),(9,57)], [(0,56),(6,59),(12,56)]
]
PARTS = {
    'city': ('Last Signal','felt',.18),
    'desert': ('Buried Sun','lute',.185),
    'snow': ('Black Ice','glass',.115),
    'jungle': ('Undertow','wood',.17),
    'forest': ('Fallen Chapel','bell',.126)
}


def bass_note(band, pos, key, length, level):
    t = seconds(length*STEP)
    p = TAU*440*2**((key-69)/12)*(t+.004*(1-np.exp(-66*t)))
    # The sub stays centred. Detuned harmonics carry the rhythm on small speakers.
    bite = np.exp(-13*t)
    teeth = sum(np.sin(p*k)*np.cos(.0042*k*p)/k for k in range(2,12))
    drive = np.tanh((1.6+3*bite)*(teeth+.52*np.sin(2*p)))
    upper = filt(drive,520)+bite*filt(drive,[490,2100],'bandpass')
    rasp = np.tanh(teeth*3.25 + .96*np.sin(3*p+.28*np.sin(.22*p)))
    rasp = filt(rasp,[430,1850],'bandpass')*(.5+.5*np.cos(18*t))
    tone = np.sin(p)*.89 + .52*upper + .17*np.sin(3*p) + .36*rasp
    band.play(pos, tone*gate(t,.006,.054)*(.52+.48*np.exp(-4.4*t)),level)


def felt(band,pos,key,length,level,pan):
    t = seconds(length*STEP)
    p = TAU*440*2**((key-69)/12)*t
    # Dampened string pairs, a short hammer transient and an inharmonic tail.
    tone = np.zeros_like(t)
    for k,g in enumerate([1,.57,.27,.12,.19,.076,.054,.03],1):
        ph = k*p*(1+.00017*k*k)
        tone += g*np.sin(ph)*np.cos(.0019*ph)*np.exp(-(1.37+k*k*.122)*t)
    hammer = filt(band.rng.normal(size=len(t)),[350,3500],'bandpass')
    tone += .86*hammer*np.exp(-93*t)
    band.play(pos, tone*gate(t,.002,.12), level, pan, .67)


def iron(band,pos,level,pan):
    t = seconds(1.48)
    noise = band.rng.normal(size=len(t))
    metal = sum(np.sin(TAU*f*t)*np.exp(-d*t) for f,d in
                [(217,4.7),(649,6.1),(1044,7),(1870,10),(2571,9)])
    metal += 2.2*filt(noise,[1200,6800],'bandpass')*np.exp(-24*t)
    band.play(pos,metal*gate(t,.002,.06),level,pan,.51)


def backing():
    kit, band = Band(521), Band(522)
    pulse = np.zeros(SIZE,dtype=np.float32)
    for bar in range(BARS):
        a,b = bar*16, bar%8
        root,chord = PROGRESSION[b]
        bridge = 24<=bar<28
        push = 12<=bar<24 or bar>=36
        if b==0:
            kit.hit(a,'wash',.075,-.45)
            iron(kit,a,.036,.4)
        kicks = [[0,6,10],[0,3,7,10],[0,6,9,14],[0,3,6,10]][b%4]
        if bridge:
            kicks = [0,10]
        for k in kicks:
            kit.hit(a+k,'kick',.585 if k==0 else .44)
            layer(pulse,a+k,np.exp(-seconds(.22)*18))
        for k in ([8] if bridge else [4,12]):
            kit.hit(a+k+.035,'snare',.272,.04,.84)
            kit.hit(a+k+.046,'tom',.14,-.095,.84)
            if k==12 and b%2:
                iron(kit,a+k,.022,-.36)
        for k in range(0,16,2):
            if not bridge or k%4==2:
                kit.hit(a+k,'open' if k==14 and b%2 else 'hat',
                        kit.rng.uniform(.102,.133) if k%4 else .06,(-1)**(k//2)*.38)
            if push and k%4==2:
                kit.hit(a+k+1.12,'brush',.091,-.32)
        if b%2 and not bridge:
            kit.hit(a+11.06,'snare',.072,-.36,1.14)
        if b in (3,7):
            for j,k in enumerate([11,13,14,15,15.5] if b==7 else [13,14,15]):
                kit.hit(a+k,'tom',.141+.022*j,.5-.22*j,1.48-.19*j)
            t=seconds(11*STEP)
            hiss=filt(kit.rng.normal(size=len(t)),[1500,5400],'bandpass')
            kit.play(a+5,hiss*(t/t[-1])**3,.141,.32,.5)

        bass = [0,3,6,10,14] if b%2==0 else [0,6,8,11]
        if bridge:
            bass = [0,8]
        for j,k in enumerate(bass):
            length=(bass+[16])[j+1]-k
            lift = 12 if (k==14 or (k==8 and push)) else 0
            bass_note(band,a+k,root+lift,length-.13,.244 if k in kicks else .186)
        for j,key in enumerate(chord):
            band.note(a-.58,key,19,'pad',.091,(j-1)*.63)
        if not bridge:
            for j,k in enumerate([0,2,3,6,8,10,11,14] if push else [0,3,6,10,14]):
                idx = [0,1,0,2,0,1,0,2][j] if push else [0,1,0,2,1][j]
                band.note(a+k,chord[idx],2.65,'bow',.206 if idx==0 else .158,.25*(-1)**j)
        if b in (0,2,6) or bridge:
            band.note(a+.12,chord[0],7,'brass',.117,-.31,-.23)
            band.note(a+.09,chord[1],6.68,'brass',.086,.31,-.07)
        if b in (1,5,7):
            felt(band,a+6,chord[1],9,.079,-.34)
        # Bowed-metal swells lead into the phrase without another percussive hit.
        if b in (1,5,7):
            t=seconds(12*STEP)
            rising=np.sin(np.pi*t/t[-1])**2
            for side in (-1,1):
                ph=TAU*(329.63*t+side*(.91*t+.28*np.sin(3.2*t)))
                scrape=(np.sin(ph)+.48*np.sin(2.013*ph)+.23*np.sin(3.012*ph))
                air=filt(band.rng.normal(size=len(t)),[1200,3500],'bandpass')
                band.play(a+8,rising*(scrape+air),.021,side*.73,.83)
    duck = 1-.39*pulse[:,None]
    mix = kit.mix()+duck*band.mix()
    mix = .883*np.tanh(mix*(.213/mix.std()))
    return mix,duck


def melody(world):
    _,voice,volume = PARTS[world]
    band = Band(755+list(PARTS).index(world))
    for bar in range(BARS):
        a,b,section = bar*16, bar%8, bar//8
        _,chord=PROGRESSION[b]
        line=(CALL if section in (0,2,4) else RESPONSE)[b]
        if section==3 and b<4:
            line = line[::2]
        if world=='city':
            # A distant response to the piano, like a radio signal.
            for j,k in enumerate([2,5,8,11,14] if b%2==0 else [3,6,9]):
                band.note(a+k,chord[(j+1)%3]+12,3,'pulse',.069,(-1)**j*.6)
            if b in (0,2,4,6):
                felt(band,a+.03,line[0][1]+12,8,.112,-.21)
            if b in (1,3,7):
                band.note(a+.1,chord[1]+12,12,'brass',.096,-.3,-.24)
        elif world=='desert':
            if b in (0,3):
                line=[(0,57),(3,58),(5,57),(10,64),(14,65)]
            if b in (2,5,7):
                band.note(a,chord[1]+12,10,'reed',.075,-.3,-.84)
            for j,k in enumerate([0,3,6,9,10,14]):
                band.hit(a+k,'rim' if j in (1,4) else 'tom',.125 if j%2==0 else .094,
                         (-1)**j*.46,[.94,1.3,1.45][j%3])
        elif world=='snow':
            for j,k in enumerate([2,6,8,10,14]):
                band.note(a+k,chord[(j+1)%3]+24,4,'glass',.044,(-1)**j*.67)
            t=seconds(29*STEP)
            wind=filt(band.rng.normal(size=len(t)),[350,2450],'bandpass')
            band.play(a-10,wind*np.sin(np.pi*t/t[-1])**2,.081,(-1)**b*.63,.53)
            if b%2:
                band.note(a+1,chord[2],13,'pad',.136,-.34)
        elif world=='jungle':
            for j,k in enumerate([0,3,5,6,9,11,14,15]):
                band.hit(a+k+.04,'rim' if j%3==2 else 'tom',.146 if j%2 else .117,
                         (-1)**j*.6,[1.45,1.24,.98,.79][(j+b)%4])
                band.hit(a+k+.52,'brush',.114,(-1)**j*.74)
            if b in (0,4,6):
                band.note(a+4,chord[2]+12,7,'reed',.068,-.54,-1.2)
            line=[(k+.57,key) for k,key in line]
        else:
            if b%2==0:
                iron(band,a+3,.029,.52)
            for j,k in enumerate([0,6,10]):
                band.note(a+k,chord[j%2],5,'brass',.097,(-1)**j*.37)
            line=[(k,key-12) for k,key in line if k<14]
        for j,(k,key) in enumerate(line):
            gap=(line[j+1][0] if j+1<len(line) else 17)-k
            accent=1 if j==0 else .61 if gap<2 else .82
            if section==2 and b>=4:
                key+=12
            if section==4 and j>1:
                continue
            if section==5 and j==0:
                band.note(a+k,key-12,5,'bow',.168,-.29)
            if voice=='felt':
                felt(band,a+k,key,min(12,gap+3),volume*accent,.13)
            else:
                band.note(a+k,key,min(10,gap+1.4),voice,volume*accent,.14,
                          -.92 if voice=='lute' and j==0 else 0)
    return band.mix()


def render_parts(duck):
    for world,(title,_,_) in PARTS.items():
        music=duck*melody(world)
        music=.58*np.tanh(music*(.126/music.std()))
        export('dusk-'+world,music,title,'DeadLane','96k')


if __name__=='__main__':
    base,duck=backing()
    export('dusk-pulse',base,'Dusk','DeadLane','128k')
    render_parts(duck)
