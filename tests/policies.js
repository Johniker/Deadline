import {Game,LANES,weaponProfile,waveConfig} from '../dist/core.js';
export function seeded(seed){let state=seed;return()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};}
export function activePolicy(g,reaction=.12){
  if(g.weaponLevel>0){const count=g.enemies.filter(e=>e.z>-18).length;g.selectWeapon(g.boss?1:g.weaponLevel>=3&&count>=8?3:g.weaponLevel>=2&&count>=4?2:1);}
  const warning=g.hazards.find(h=>!h.fired&&h.age>reaction);
  if(warning)return Math.abs(warning.x)<2?LANES.squad:0;
  const ordered=[...g.enemies].sort((a,b)=>(7.5-a.z)/a.speed-(7.5-b.z)/b.speed);
  const front=ordered[0],arrival=front?(7.5-front.z)/front.speed:99;
  if(arrival>7){
    const profile=weaponProfile(g.equippedLevel()),power=g.damage*profile.power*g.squad/(g.fireInterval*profile.cadence);
    const left=g.targets.filter(t=>t.kind==='squad').sort((a,b)=>b.z-a.z)[0];
    const right=g.targets.filter(t=>t.kind!=='squad').sort((a,b)=>b.z-a.z)[0];
    const affordable=t=>{if(!t||6-t.z>profile.range-1)return false;const cost=t.hp/power+Math.max(0,6-t.z)/profile.speed+2.5;if(cost>=arrival)return false;if(g.boss){const bossNeed=g.boss.hp/power+Math.max(0,6-g.boss.z-profile.range)/waveConfig(g.wave).bossSpeed;return bossNeed+cost+3<(5.5-g.boss.z)/waveConfig(g.wave).bossSpeed;}return true;};
    if(right?.kind==='weapon'&&g.weaponLevel<g.wave&&affordable(right))return LANES.weapon;
    if(g.squad<Math.min(26,3+g.wave*4)&&affordable(left))return LANES.squad;
    if(right&&affordable(right)&&(right.kind==='speed'?g.speedBoosts<g.wave*2+1:g.weaponLevel<g.wave))return LANES.weapon;
  }
  return front&&front.z>-13?front.x:0;
}
export function scenario({seed=1,policy='active',maxTime=360,afterThirdIdle=false}={}){
  const g=new Game({random:seeded(seed)}),checkpoints=[];g.start();let wave=g.wave,parkTime=null,nextDecision=0,minHp=100,pressure=0,sideTime=0;
  while(g.mode==='playing'&&g.time<maxTime){
    if(afterThirdIdle&&g.bosses>=3&&parkTime===null)parkTime=g.time;
    if(policy==='center'||parkTime!==null)g.targetX=0;else if(g.time>=nextDecision){g.targetX=activePolicy(g,policy==='human'?.35:.12);nextDecision=g.time+(policy==='human'?.3:0);}
    g.step(1/60);
    minHp=Math.min(minHp,g.hp);if(g.enemies.some(e=>e.z>-4)||g.boss?.z>-10)pressure+=1/60;if(Math.abs(g.x)>2.1)sideTime+=1/60;
    if(g.wave!==wave){wave=g.wave;checkpoints.push({wave,t:Math.round(g.time),squad:g.squad,hp:g.hp,damage:+g.damage.toFixed(2),interval:+g.fireInterval.toFixed(3),weapon:g.weaponLevel,losses:g.casualties,missed:g.targetsMissed});}
  }
  return{seed,policy,mode:g.mode,time:Math.round(g.time),wave:g.wave,bosses:g.bosses,squad:g.squad,losses:g.casualties,hp:g.hp,minHp,recruits:g.recruits,speed:g.speedBoosts,weapon:g.weaponLevel,missed:g.targetsMissed,pressureSeconds:Math.round(pressure),sidePercent:Math.round(sideTime/g.time*100),parked:parkTime!==null,parkSeconds:parkTime===null?null:Math.round(g.time-parkTime),checkpoints};
}
