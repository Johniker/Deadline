"""Bake the game's eight rigged bosses into lightweight transparent loading loops.
Run from the repo root with Python (numpy, Pillow) and Node. No Blender or GPU needed.
"""
from io import BytesIO
from pathlib import Path
import json, struct, subprocess, sys
import numpy as np
from PIL import Image
from math import sin, cos, pi

SIZE, FRAMES = 240, 48
ASSETS = Path('dist/assets')
OUT = ASSETS/'dance'
OUT.mkdir(exist_ok=True)


def unit(x):
    return x / max(np.linalg.norm(x), 1e-8)


def turn(axis, angle):
    x, y, z = unit(axis)
    skew = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + sin(angle)*skew + (1-cos(angle))*skew@skew


def aim(a, b):
    return turn(np.cross(a, b), np.arccos(np.clip(unit(a) @ unit(b), -1, 1)))


# Tecktonik phrase, one arm per column of the dance floor, staggered by half a loop.
# Shoulder->elbow, elbow->wrist and wrist directions (outward, up, forward).
# Sweep across chest, roll the forearm past the temple, fold behind head, release.
ROLL = np.array([
    [[ .22,-.48,.91],[-.94, .16,.52],[-.87,-.25,.25]],
    [[ .64, .05,.90],[-.88, .43,.48],[-.95, .19,.28]],
    [[ .88, .53,.58],[-.54, .83,.43],[-.96, .44,.14]],
    [[ .59, .93,.16],[-.92, .40,.08],[-.75,-.16,-.51]],
    [[ .55, .91,-.19],[-.78,-.31,-.77],[-.92,-.40,-.12]],
    [[1.0, .35,-.28],[-.59, .26,-.78],[-.76,-.28,-.43]],
    [[1.0, .06,.26],[ .12,-.91,.54],[-.18,-.99,.23]],
    [[ .65,-.78,.28],[ .54,-.74,.61],[ .07,-.89,.36]],
    [[ .27,-.93,.17],[-.36,-.68,.78],[-.52,-.73,.46]],
    [[ .08,-.85,.62],[-.91, .21,.55],[-.88, .22,.27]],
    [[-.19,-.29,1.0],[-.95, .20,.35],[-.89,-.34,.16]],
    [[ .33,-.43,.93],[-.55, .83,.33],[-.44, .87,.17]],
    [[ .81, .07,.49],[-.72, .68,.38],[-.90, .28,.21]],
    [[ .90, .17,.44],[-.45,-.83,.56],[-.74,-.62,.26]],
    [[ .48,-.41,.84],[-.71,-.58,.65],[-.85,-.54,.35]],
    [[ .21,-.74,.53],[-.93, .12,.74],[-.65, .25,.47]],
])


def roll(t, side):
    pos = (t*len(ROLL)/(2*pi)+(8 if side<0 else 0))%len(ROLL)
    a,b,c,d = [ROLL[(int(pos)+i)%len(ROLL)] for i in (-1,0,1,2)]
    u = pos%1
    return (b+.5*u*((c-a)+u*(2*a-5*b+4*c-d+u*(3*b-3*c+d-a))))*[side,1,1]


def dance(name):
    data = (ASSETS/'models/mobile'/f'{name}.glb').read_bytes()
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:end])
    def view(i):
        v = doc['bufferViews'][i]
        j = end + 8 + v.get('byteOffset', 0)
        return data[j:j+v['byteLength']]
    def read(i):
        a = doc['accessors'][i]
        typ = {5121:'u1', 5123:'u2', 5125:'u4', 5126:'f4'}[a['componentType']]
        n = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        size = np.dtype(typ).itemsize
        stride = doc['bufferViews'][a['bufferView']].get('byteStride',size*n)
        return np.ndarray((a['count'],n),typ,view(a['bufferView']),a.get('byteOffset',0),(stride,size))
    tex = Image.open(BytesIO(view(doc['images'][0]['bufferView']))).convert('RGB')
    p = doc['meshes'][0]['primitives'][0]
    pos, normal, uv, joints, weights = [read(p['attributes'][k]) for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')]
    indices = read(p['indices'])
    skin = doc['skins'][0]
    bones = skin['joints']
    bind = np.linalg.inv(read(skin['inverseBindMatrices']).reshape(-1,4,4))[:,3,:3]
    ids = {doc['nodes'][n]['name'].split(':')[-1]: i for i,n in enumerate(bones)}
    point = lambda k: bind[ids[k]]
    height = pos[:,1].max()
    X,Y,Z = np.eye(3)
    def frame(t):
        sway,beat = sin(t), sin(t*6)
        angles = {}
        # Each matrix rotates a bone in bind space. Children inherit the moving joint pivot.
        angles['Hips'] = turn(Y,-.16*sway)
        angles['Spine'] = turn(Y,.24*cos(2*t))@turn(Z,-.13*sway)@turn(X,.09-.08*beat)
        angles['Spine2'] = turn(Y,.46*sway)@turn(Z,-.15*sway)@turn(X,.08-.075*beat)
        angles['Head'] = turn(Y,.15*sway)@turn(Z,.13*sin(t*3))@turn(X,.05+.14*cos(t*6))
        move = height*(X*.075*sway-Y*(.058+.029*beat))
        for side,d in [('Left',1),('Right',-1)]:
            upper,lower_arm,palm = roll(t,d)
            arm,fore,hand = side+'Arm',side+'ForeArm',side+'Hand'
            # Allow for wide torsos. Keep the elbow bent, even halfway between poses.
            shoulder = angles['Spine2']
            if name in ('butcher','bloater','brute'):
                # The rounder rigs have less reach past the abdomen.
                low = np.clip(.52-upper[1],0.,1.)
                upper += low*np.array([d*.44,0,.24])
                lower_arm += low*np.array([.28*d,.09,.75])
                palm += low*np.array([.14*d,0,.38])
            angles[arm] = shoulder@aim(point(fore)-point(arm),upper)
            angles[fore] = shoulder@aim(point(hand)-point(fore),lower_arm)
            angles[hand] = shoulder@aim(point(hand)-point(fore),palm)
            for finger in ('Index','Middle','Ring','Pinky'):
                for j in (1,2,3):
                    angles[hand+finger+str(j)] = turn(X,.24*j)@angles[hand]
            hip,knee,foot = [side+k for k in ('UpLeg','Leg','Foot')]
            u,v = point(knee)-point(hip),point(foot)-point(knee)
            a,b = np.linalg.norm(u),np.linalg.norm(v)
            step = max(0,-d*sway)**6
            lift = .86*step if d<0 else .44*step
            target = point(foot)+height*lift*(.055*d*X+.32*Y+.19*Z)
            delta = target - point('Hips') - move - angles['Hips']@(point(hip)-point('Hips'))
            dist = min(a+b-.0001,np.linalg.norm(delta))
            axis = unit(delta)
            forward = Z+.24*d*X
            length = (a*a-b*b+dist*dist)/(2*dist)
            lower = axis*length + unit(forward-axis*(forward@axis))*np.sqrt(max(0,a*a-length*length))
            angles[hip],angles[knee],angles[foot] = aim(u,lower),aim(v,delta-lower),turn(X,-.28*step)
        matrices = np.empty((len(bones),3,4))
        def walk(node,rotation,shift):
            i = bones.index(node)
            R = angles.get(doc['nodes'][node]['name'].split(':')[-1], rotation)
            offset = shift+(rotation-R)@bind[i]
            matrices[i] = np.column_stack((R,offset))
            for child in doc['nodes'][node].get('children',[]):
                if child in bones:
                    walk(child,R,offset)
        walk(bones[ids['Hips']],np.eye(3),move)
        m = np.einsum('ij,ijkl->ikl',weights,matrices[joints])
        P = np.einsum('ijk,ik->ij',m[:,:,:3],pos)+m[:,:,3]
        N = np.einsum('ijk,ik->ij',m[:,:,:3],normal)
        view = turn(X,.09)@turn(Y,.18*sin(t))
        return np.column_stack((P@view.T,N@view.T))
    frames = np.stack([frame(i*2*pi/FRAMES) for i in range(FRAMES)])
    width = max(abs(frames[:,:,0]).max()*2,np.ptp(frames[:,:,1]))*1.065
    frames[:,:,0] = .5+frames[:,:,0]/width
    frames[:,:,1] = .97-(frames[:,:,1]-frames[:,:,1].min())/width
    header = struct.pack('<6I',SIZE,FRAMES,len(pos),len(indices),*tex.size)
    packet = header+indices.astype('u4').tobytes()+tex.tobytes()+uv.tobytes()+frames.astype('f4').tobytes()
    rgba = subprocess.check_output(['node','tools/dance-render.cjs'],input=packet)
    stride = SIZE*SIZE*4
    images = [Image.frombytes('RGBA',(SIZE,SIZE),rgba[i:i+stride]) for i in range(0,len(rgba),stride)]
    assert len(images)==FRAMES
    if __debug__ and '--preview' in sys.argv:
        for i in range(0,FRAMES,3):
            images[i].save(f'{name}-{i}.png')
    images[0].save(OUT/f'{name}.webp',save_all=True,append_images=images[1:],loop=0,duration=46,quality=75,method=4)
    print(name,(OUT/f'{name}.webp').stat().st_size,flush=True)


for slug in [s for s in sys.argv[1:] if s!='--preview'] or 'butcher cop chef brute bloater overalls rotten-suit runner'.split():
    dance(slug)
