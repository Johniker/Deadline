import {biomeForWave} from './biomes.js?v=0.39';

const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const endings={city:'пройден',desert:'пройдена',snow:'пройден',jungle:'пройдены',forest:'пройден'};

export function clearedTitle(wave){
  const region=biomeForWave(wave);
  return region.name+' '+endings[region.id];
}

// Use the simulation clock so pausing, restarting or changing tab cannot
// leave an old medal on screen or skip it while the game is paused.
export function medalPose(seconds){
  const enter=ease((seconds-.08)/.41),leave=ease((seconds-2.53)/.74);
  const punch=Math.sin(Math.PI*clamp((seconds-.32)/.43));
  return {opacity:enter*(1-leave),scale:.78+.22*enter+.055*punch,
    y:14*(1-enter)-leave*22,shine:clamp((seconds-.52)/.76)};
}

export function bossVisibility(b){
  if(!b||b.dead||b.hp<=0)return 0;
  return b.hp<b.maxHp?1:ease((b.z+30)/6);
}

const markup=`
  <div class="boss-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" hidden>
    <div class="boss-gauge"><i></i><b></b></div>
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 1 31 16 16 31 1 16Z" stroke="#101c31" stroke-width="2.8" stroke-linejoin="round" fill="#822136"/>
      <path d="M16 3 29 16 16 29 3 16Z" stroke="#ff9d67" stroke-width="1.4" fill="none"/>
      <path fill="#fff2cb" fill-rule="evenodd" d="M11 20a7.5 7.5 0 1 1 10 0v2l-2 1v-2h-1v3h-4v-3h-1v2l-2-1Zm-.5-6q0 6 5 2Zm11 0-5 2q5 4 5-2ZM16 17l-1.6 3h3.2Z"/>
    </svg>
  </div>
  <div class="region-clear" role="status" hidden>
    <div class="clear-art" aria-hidden="true">
      <svg viewBox="0 0 320 112">
        <defs>
          <linearGradient id="dl-trim" x2="0" y2="1">
            <stop stop-color="#fffad4"/><stop offset=".36" stop-color="#ffdc73"/><stop offset=".66" stop-color="#f29726"/><stop offset="1" stop-color="#ffe392"/>
          </linearGradient>
          <linearGradient id="dl-enamel" x2="0" y2="1">
            <stop stop-color="#419aba"/><stop offset=".5" stop-color="#205477"/><stop offset="1" stop-color="#0b233f"/>
          </linearGradient>
          <g id="dl-wing" stroke="#122843" stroke-width="3.5" stroke-linejoin="round">
            <path fill="url(#dl-trim)" d="M136 41 22 21l18 19 94 18Zm-3 19L50 47l17 16 67 11Zm2 16-58-6 15 13 48 6Z"/>
            <path d="m31 25 103 18M58 50l74 12M86 73l48 6" fill="none" stroke="#fff1a7" stroke-width="2"/>
          </g>
          <path id="dl-spark" d="M0-10 2-2 9 0 2 2 0 10-2 2-9 0-2-2Z" fill="#ffefab"/>
        </defs>
        <use href="#dl-wing"/><use href="#dl-wing" transform="translate(320 0) scale(-1 1)"/>
        <path d="m160 4 44 14-4 42q-3 25-40 46-37-21-40-46l-4-42Z" fill="url(#dl-trim)" stroke="#102843" stroke-width="5" stroke-linejoin="round"/>
        <path d="m160 13 36 11-4 35q-2 19-32 38-30-19-32-38l-4-35Z" fill="url(#dl-enamel)" stroke="#934410" stroke-width="2"/>
        <path d="m160 15 34 10-2 17-64 8-2-25Z" fill="#a2f9ff" opacity=".19"/>
        <path d="m160 25 9 17 20 3-14 14 3 20-18-9-18 9 3-20-14-14 20-3Z" fill="url(#dl-trim)" stroke="#142b42" stroke-linejoin="round" stroke-width="4"/>
        <path d="m160 25 9 17 20 3-29 8Zm-29 20 20-3 9 11Zm11 34 3-20 15-6Zm36 0-18-9V53Z" fill="#fff6ad"/>
        <path d="m160 53-9-11 9-17Zm0 0 29-8-14 14Zm0 0v17l-18 9Z" fill="#ed9622"/>
        <use href="#dl-spark" x="199" y="20"/><use href="#dl-spark" transform="translate(99 12) scale(.66)"/><use href="#dl-spark" transform="translate(73 87) scale(.52)"/>
      </svg>
      <i></i>
    </div>
    <strong></strong>
    <span></span>
  </div>`;

export function mountBattleHud(host,onReveal){
  host.insertAdjacentHTML('beforeend',markup);
  const meter=host.querySelector('.boss-meter'),fill=meter.querySelector('b'),chip=meter.querySelector('i');
  const medal=host.querySelector('.region-clear'),title=medal.querySelector('strong'),waves=medal.querySelector('span'),glint=medal.querySelector('i');
  let point,lastBoss,lastRegion,soundedRun,previousHp,trail;

  function health(scene,b,dt){
    const opacity=bossVisibility(b);
    const actor=scene.characters.currentBoss;
    if(!opacity||actor?.id!==b.id){
      if(!meter.hidden)meter.hidden=true;
      lastBoss=null;
      return;
    }
    // Project the same rendered rig as the game, including road rebases,
    // flying bosses and camera movement. Only the active boss gets a bar.
    const position=actor.rig.group.position;
    point??=position.clone();
    point.copy(position);
    // Pass slightly below the rig's neutral height because the run leans forward.
    point.y+=actor.variant.height*.97;
    point.project(scene.camera);
    const {width:w,height:h}=scene;
    const x=(1+point.x)*w*.5,y=(1-point.y)*h*.5;
    if(point.z>1||point.z< -1||y<18||x<0||x>w){meter.hidden=true;return;}
    const hp=clamp(b.hp/b.maxHp);
    if(lastBoss!==b){
      meter.setAttribute('aria-label','Здоровье босса · '+b.name);
      lastBoss=b;previousHp=null;trail=hp;
    }
    // Anchor the lower edge above the silhouette. No layout reads per frame.
    meter.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y-5)+'px,0) translate(-50%,-100%)';
    meter.style.opacity=opacity;
    if(previousHp!==hp){
      fill.style.transform='scaleX('+hp+')';
      meter.setAttribute('aria-valuenow',Math.ceil(hp*100));
      previousHp=hp;
    }
    trail=hp+Math.max(0,trail-hp)*Math.exp(-dt*5.8);
    if(trail-hp<.001)trail=hp;
    chip.style.transform='scaleX('+trail+')';
    if(meter.hidden)meter.hidden=false;
  }

  function award(run,reduce){
    if(!run||run.elapsed>=3.27){
      if(!medal.hidden)medal.hidden=true;
      lastRegion=null;
      return;
    }
    if(lastRegion!==run){
      title.textContent=clearedTitle(run.fromWave);
      waves.textContent='Волны '+(run.fromWave-2)+' – '+run.fromWave;
      medal.classList.toggle('long-title',title.textContent.length>20);
      lastRegion=run;
    }
    const p=medalPose(run.elapsed);
    medal.style.opacity=p.opacity;
    medal.style.transform=reduce?'translate(-50%,-50%)':
      'translate(-50%,-50%) translateY('+p.y+'px) scale('+p.scale+')';
    glint.style.transform='translateX('+(p.shine*770)+'%) skew(-24deg)';
    glint.style.opacity=reduce?0:Math.sin(p.shine*Math.PI)*.74;
    if(medal.hidden)medal.hidden=false;
    // The title is becoming readable. The impact lands as the badge settles.
    // Keep this separate from lastRegion, which is cleared on pause.
    if(soundedRun!==run&&p.opacity>=.44&&run.elapsed<.6){
      soundedRun=run;
      onReveal?.(run.fromWave);
    }
  }
  return (scene,game,dt)=>{
    const active=game.mode==='playing';
    health(scene,active&&!game.journey?game.boss:null,dt);
    award(active?game.journey:null,scene.reducedMotion);
  };
}
