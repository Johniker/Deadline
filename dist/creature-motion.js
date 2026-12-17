import * as T from './vendor/three.module.js';

// Bind space is in centimetres, +Z faces the player. LeftHand is the stone socket.
export function makeSkeleton(){
  const bones=[],joints={};
  function bone(name,parent,x,y,z){
    const b=new T.Bone();
    b.name=name;
    b.position.set(x,y,z);
    if(parent){
      const p=bones[joints[parent]];
      b.position.sub(p.getWorldPosition(new T.Vector3()));
      p.add(b);
    }
    joints[name]=bones.length;
    bones.push(b);
  }
  bone('Hips',null,0,84,0);
  bone('Spine','Hips',0,98,0);
  bone('Chest','Spine',0,122,0);
  bone('Head','Chest',0,158,12);
  bone('Jaw','Head',0,169,22);
  for(const s of [-1,1]){
    const f=s===1?'Left':'Right';
    bone(f+'Arm','Chest',s*43,145,3);
    bone(f+'Elbow',f+'Arm',s*56,108,6);
    bone(f+'Hand',f+'Elbow',s*60,76,23);
    bone(f+'Thigh','Hips',s*16,84,0);
    bone(f+'Knee',f+'Thigh',s*20,47,5);
    bone(f+'Foot',f+'Knee',s*22,13,0);
  }
  bones[0].updateMatrixWorld(true);
  return {bones,joints};
}

const turn=Math.PI*2;
function pose(mode,u,variant){
  const run=mode==='Run',moving=mode==='Walk'||run;
  const phase=u*turn,step=Math.sin(phase),stride=moving?(run?1.12:.84):0;
  const breath=Math.sin(phase*(moving?2:1));
  const sway=stride*step,roll=Math.cos(phase);
  const frost=variant.biome==='snow',wild=variant.biome==='jungle'||variant.biome==='forest';
  const hit=mode==='Attack';
  // Release coincides with the 42% mark of the warning in bossRockPose.
  const ease=(a,b)=>T.MathUtils.smoothstep(u,a,b);
  const wind=hit?ease(.02,.29)*(1-ease(.29,.50)):0;
  const toss=hit?ease(.29,.48)*(1-ease(.54,.96)):0;
  const fall=mode==='Death'?ease(0,.84):0;
  const rise=hit?ease(.04,.31)*(1-ease(.43,.88)):0;
  const bob=moving?stride*(2.5*Math.cos(2*phase)-2.5):breath*.7;
  const angles={
    Hips:[0,.13*sway,.027*sway],
    Spine:[(run?.19:.075)+.025*breath-.21*wind+.34*toss+.38*fall,-.25*sway-.43*wind+.53*toss,-.055*stride*roll+.13*rise],
    Chest:[-.04+.02*breath+.2*fall,-.09*sway,.035*sway],
    Head:[-.12-.024*breath-.13*rise+.1*toss-.44*fall,-.07*step+.13*sway+.17*wind,-.055*roll*(wild?1.6:1)],
    Jaw:[.06+.05*breath+.32*rise+.15*fall,0,0]
  };
  for(const s of [-1,1]){
    const f=s===1?'Left':'Right',k=s*step,lift=Math.max(0,s*roll)*stride;
    const drive=stride*k;
    const cast=s===1;
    angles[f+'Thigh']=[-.52*drive-.42*lift-.6*fall,0,s*.035];
    angles[f+'Knee']=[.055+.83*lift+.72*fall,0,0];
    angles[f+'Foot']=[.22*drive-.26*lift-.03,s*.06,0];
    angles[f+'Arm']=[.56*drive-.07-.055*breath+(cast?-2.68*wind-.68*toss:.5*wind-.53*toss),.14*drive,s*(.09+.054*roll+(frost?.10:0)+(cast?-.38*wind+.12*toss:.24*wind))];
    angles[f+'Elbow']=[-.28-.16*stride-.15*s*roll+(cast?-.57*wind+.26*toss:-.08),s*.13,-s*.10];
    angles[f+'Hand']=[.12+.08*s*roll+(cast?.19*wind:0),s*.13,-s*.05];
  }
  return {angles,position:[sway*2-(3*rise),84+bob-14*fall,1.3*breath+3*toss]};
}

export function makeClips(variant,adjustPose){
  return Object.entries({Idle:3.4,Walk:1.55,Run:1.03,Attack:1.6,Death:1.25}).map(([mode,duration])=>{
    const count=mode==='Attack'?36:24;
    const frames=Array.from({length:count+1},(_,i)=>{
      const frame=pose(mode,i/count,variant);
      adjustPose?.(frame,mode,i/count);
      return frame;
    });
    const times=frames.map((_,i)=>duration*i/count);
    const tracks=[new T.VectorKeyframeTrack('Hips.position',times,frames.flatMap(f=>f.position))];
    const q=new T.Quaternion(),e=new T.Euler();
    for(const bone of Object.keys(frames[0].angles)){
      const keys=frames.flatMap(f=>q.setFromEuler(e.set(...f.angles[bone],'ZXY')).toArray());
      tracks.push(new T.QuaternionKeyframeTrack(bone+'.quaternion',times,keys));
    }
    return new T.AnimationClip(mode,duration,tracks);
  });
}
