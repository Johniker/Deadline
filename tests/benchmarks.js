import {Game} from '../dist/core.js';
import {seeded} from './policies.js';

// Deliberate stress fixture, not a naturally earned run. No bosses or dodging:
// this isolates the old "maxed rockets erase the normal horde from center" bug.
export function upgradedCamp({wave=7,weapon=3,seed=1,onEvent=()=>{}}={}){
  const game=new Game({random:seeded(seed),onEvent});game.start();
  for(let i=0;i<29;i++)game.grant(game.spawnTarget('squad'));
  for(let i=0;i<3;i++)game.grant(game.spawnTarget('weapon'));
  for(let i=0;i<60;i++)game.grant(game.spawnTarget('speed'));
  game.selectWeapon(weapon);game.wave=wave;game.enemies=[];game.targets=[];game.bossQueue=[];
  game.nextBossAt=Infinity;game.leftTimer=Infinity;game.rightTimer=Infinity;
  game.spawnTimer=0;game.rushTimer=8;game.targetX=0;
  return game;
}
export function campResult(options){const game=upgradedCamp(options);let firstLoss=null;while(game.mode==='playing'&&game.time<(options?.maxTime||90)){game.step(1/60);if(game.casualties&&firstLoss===null)firstLoss=game.time;}return{wave:game.wave,weapon:game.equippedLevel(),mode:game.mode,time:Math.round(game.time),firstLoss:firstLoss===null?null:+firstLoss.toFixed(1),losses:game.casualties,hp:game.hp,kills:game.kills};}
