import {Game,LANES,weaponProfile,waveConfig} from '../dist/core.js';
export function seeded(seed){let state=seed;return()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};}
export function activePolicy(g,reaction=.12,switchWeapons=true){
  if(switchWeapons&&g.weaponLevel>0){const near=g.enemies.filter(e=>e.z>-18),cluster=near.length>=8&&near.some(e=>near.filter(other=>Math.hypot(e.x-other.x,e.z-other.z)<1.35).length>=4);g.selectWeapon(g.boss?1:g.weaponLevel>=3&&cluster?3:g.weaponLevel>=2&&near.length>=4?2:1);}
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
export function createTacticalController(){
  let objective=null,until=0;
  return g=>{
    // After the city, use the earned arsenal instead of always falling back
    // to the machine gun for bosses and ignoring every unlock after rockets.
    if(g.wave>3){
      if(g.equippedLevel()!==g.weaponLevel)g.selectWeapon(g.weaponLevel);
      return collectorPolicy(g);
    }
    const warning=g.hazards.find(h=>!h.fired&&h.age>.35);
    if(warning){objective=null;return Math.abs(warning.x)<2?LANES.squad:0;}
    const front=[...g.enemies].sort((a,b)=>(7.5-a.z)/a.speed-(7.5-b.z)/b.speed)[0];
    const arrival=front?(7.5-front.z)/front.speed:99;
    if(objective&&g.time<until&&arrival>3.5&&g.targets.some(t=>t.id===objective.id&&!t.dead))return objective.x;
    objective=null;
    const desired=Math.min(3,Math.floor(g.wave/2)),right=g.targets.filter(t=>t.kind!=='squad').sort((a,b)=>b.z-a.z)[0];
    const gunWaiting=g.targets.some(t=>t.kind==='weapon'&&t.z>-25);
    if(g.weaponLevel<desired&&gunWaiting&&right&&arrival>7&&!g.boss){
      const p=weaponProfile(g.equippedLevel()),power=g.damage*p.power*g.squad/(g.fireInterval*p.cadence);
      const cost=right.hp/power+(6-right.z)/p.speed+1;
      if(6-right.z<p.range&&cost<arrival-3){objective=right;until=g.time+Math.min(3,cost);return right.x;}
    }
    return activePolicy(g,.35);
  };
}
export function scenario({seed=1,policy='active',maxTime=360,afterThirdIdle=false}={}){
  const g=new Game({random:seeded(seed)}),checkpoints=[],tactical=createTacticalController();g.start();let wave=g.wave,parkTime=null,nextDecision=0,minHp=100,pressure=0,sideTime=0,peakEnemies=0,wavePressure=0,bossStarted=null,bossSeconds=null,bossMargin=null;
  while(g.mode==='playing'&&g.time<maxTime){
    if(afterThirdIdle&&g.bosses>=3&&parkTime===null)parkTime=g.time;
    if(policy==='center'||parkTime!==null)g.targetX=0;else if(g.time>=nextDecision){g.targetX=policy==='tactical'?tactical(g):activePolicy(g,policy==='human'?.35:.12);nextDecision=g.time+(['human','tactical'].includes(policy)?.3:0);}
    if(g.boss){if(bossStarted===null)bossStarted=g.time;bossSeconds=g.time-bossStarted;bossMargin=(5.5-g.boss.z)/waveConfig(g.wave).bossSpeed;}
    g.step(1/60);
    minHp=Math.min(minHp,g.hp);peakEnemies=Math.max(peakEnemies,g.enemies.length);if(g.enemies.some(e=>e.z>-4)||g.boss?.z>-10){pressure+=1/60;wavePressure+=1/60;}if(Math.abs(g.x)>2.1)sideTime+=1/60;
    if(g.wave!==wave){wave=g.wave;checkpoints.push({wave,t:Math.round(g.time),squad:g.squad,hp:g.hp,damage:+g.damage.toFixed(2),interval:+g.fireInterval.toFixed(3),weapon:g.weaponLevel,losses:g.casualties,missed:g.targetsMissed,peakEnemies,pressureSeconds:Math.round(wavePressure),bossSeconds:+bossSeconds?.toFixed(1),bossMargin:+bossMargin?.toFixed(1)});peakEnemies=0;wavePressure=0;bossStarted=null;}
  }
  return{seed,policy,mode:g.mode,time:Math.round(g.time),wave:g.wave,bosses:g.bosses,squad:g.squad,losses:g.casualties,hp:g.hp,minHp,recruits:g.recruits,speed:g.speedBoosts,weapon:g.weaponLevel,missed:g.targetsMissed,pressureSeconds:Math.round(pressure),sidePercent:Math.round(sideTime/g.time*100),parked:parkTime!==null,parkSeconds:parkTime===null?null:Math.round(g.time-parkTime),checkpoints};
}

// A player who seeks weapon pads and keeps the newest gun. Allow a short trip
// to the sides only when the leading enemy and the boss leave enough time.
export function collectorPolicy(g){
  if(g.wave<3)return activePolicy(g,.35,false);
  const warning=g.hazards.find(h=>!h.fired&&h.age>.39);
  const front=g.enemies.reduce((a,b)=>a&&a.z>b.z?a:b,null);
  const arrival=front?(7-front.z)/front.speed:99;
  const p=weaponProfile(g.equippedLevel());
  const pads=g.targets.filter(q=>q.z<5.4&&q.z>7-p.range).sort((a,b)=>b.z-a.z);
  const right=pads.find(q=>q.x>0),left=pads.find(q=>q.x<0);
  if(warning)return Math.abs(warning.x)<2?(right?LANES.weapon:LANES.squad):0;
  if(arrival>3.9){
    const power=g.damage*p.power*(g.squad+g.reserve)/(g.fireInterval*p.cadence);
    const enough=q=>q&&(!g.boss||(5.5-g.boss.z)/waveConfig(g.wave).bossSpeed>
      g.boss.hp/(power*(p.bossFactor||1))+(6-q.z)/p.speed+q.hp/power+1.4);
    if(enough(right)&&right.kind==='weapon'&&!g.weaponDrops.length)return right.x;
    if(enough(left)&&g.squad<24)return left.x;
    if(enough(right))return right.x;
    if(enough(left))return left.x;
  }
  return front&&front.z>-15?front.x:0;
}
