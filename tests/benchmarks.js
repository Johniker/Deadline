import {Game,WEAPONS,weaponProfile} from '../dist/core.js';
import {seeded,collectorPolicy} from './policies.js';

// Deliberate stress fixture, not a naturally earned run. No bosses or dodging:
// this isolates the old "maxed rockets erase the normal horde from center" bug.
export function upgradedCamp({wave=7,weapon=3,seed=1,onEvent=()=>{}}={}){
  const game=new Game({random:seeded(seed),onEvent});game.start();
  for(let i=0;i<29;i++)game.grant(game.spawnTarget('squad'));
  for(let i=1;i<=3;i++){game.wave=WEAPONS[i].wave;game.grant(game.spawnTarget('weapon'));}
  for(let i=0;i<60;i++)game.grant(game.spawnTarget('speed'));
  game.selectWeapon(weapon);game.wave=wave;game.enemies=[];game.targets=[];game.bossQueue=[];
  game.nextBossAt=Infinity;game.leftTimer=Infinity;game.rightTimer=Infinity;
  game.spawnTimer=0;game.rushTimer=8;game.targetX=0;
  return game;
}
export function campResult(options){const game=upgradedCamp(options);let firstLoss=null;while(game.mode==='playing'&&game.time<(options?.maxTime||90)){game.step(1/60);if(game.casualties&&firstLoss===null)firstLoss=game.time;}return{wave:game.wave,weapon:game.equippedLevel(),mode:game.mode,time:Math.round(game.time),firstLoss:firstLoss===null?null:+firstLoss.toFixed(1),losses:game.casualties,hp:game.hp,kills:game.kills};}

// Earn every upgrade in a continuous run with finite steering speed.
export function collectorRun({seed=1,hz=60}={}){
  const g=new Game({random:seeded(seed)}),input=seeded(seed*17),unlocks=[];
  let next=0,goal=0,peak=0,kills=0,closeSeconds=0,denseSeconds=0;
  g.onEvent=e=>{
    if(e.type==='pickup'&&e.kind==='weapon'&&g.weaponLevel>unlocks.length)unlocks.push(g.wave);
    if(e.type==='kill'&&e.kind!=='boss'&&g.wave>=4&&g.wave<=10)kills++;
  };
  g.start();
  while(g.mode==='playing'&&g.time<620&&g.wave<23){
    if(g.time>=next){
      goal=collectorPolicy(g);
      next=g.time+.3*(.75+.5*input());
    }
    g.targetX+=Math.sign(goal-g.targetX)*Math.min(Math.abs(goal-g.targetX),34/hz);
    const wave=g.wave;
    g.step(1/hz);
    peak=Math.max(peak,g.enemies.length);
    if(!g.journey&&wave>=4&&wave<=10){
      if(g.enemies.some(e=>e.z>-4))closeSeconds+=1/hz;
      const edge=6-weaponProfile(g.equippedLevel()).range;
      if(g.enemies.filter(e=>e.z+e.radius>=edge).length>=6)denseSeconds+=1/hz;
    }
  }
  return {seed,hz,wave:g.wave,unlocks,peak,kills,denseSeconds:Math.round(denseSeconds),closeSeconds:Math.round(closeSeconds)};
}
