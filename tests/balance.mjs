import {Game} from '../dist/core.js';
for(let seed=1;seed<=5;seed++){
  let state=seed;const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
  const g=new Game({random});g.start();let steps=0;
  while(steps++<15000&&!['won','lost'].includes(g.mode)){
    if(g.mode==='upgrade'){g.chooseUpgrade(g.choice.find(x=>x.id==='damage')?.id||g.choice[0].id);continue;}
    const danger=g.hazards.find(h=>!h.fired&&Math.abs(g.x-h.x)<2);
    const closest=[...g.enemies].sort((a,b)=>b.z-a.z)[0];
    g.targetX=danger?(danger.x>0?-3.8:3.8):closest?closest.x:g.boss?g.boss.x:0;
    g.step(1/60);
  }
  console.log(JSON.stringify({seed,mode:g.mode,time:Math.round(g.time),kills:g.kills,hp:g.hp,squad:g.squad,damage:g.damage,steps}));
}
