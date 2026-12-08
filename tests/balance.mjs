import {Game,LANES} from '../dist/core.js';
for(let seed=1;seed<=5;seed++){
  let state=seed;const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
  const g=new Game({random});g.start();let steps=0;
  while(steps++<10800&&g.mode==='playing'){
    const warning=g.hazards.find(h=>!h.fired&&Math.abs(g.x-h.x)<2);
    const front=g.enemies.reduce((z,e)=>Math.max(z,e.z),-99);
    const rhythm=g.time%18;
    g.targetX=warning?(warning.x>0?LANES.squad:LANES.weapon):g.boss||front>0?0:rhythm<4?LANES.squad:rhythm<8?0:rhythm<14?LANES.weapon:0;
    g.step(1/60);
  }
  console.log(JSON.stringify({seed,mode:g.mode,time:Math.round(g.time),kills:g.kills,bosses:g.bosses,hp:g.hp,squad:g.squad,weapon:g.weaponLevel,speed:g.speedBoosts,targets:g.targetsBroken}));
}
