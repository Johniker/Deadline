import {mountBattleHud} from './battle-hud.js?v=0.53';
import {mountSettings} from './settings.js?v=0.47';
import {mountRanking} from './leaderboard-ui.js?v=0.31';
import {Game,weaponName,WEAPONS} from './core.js?v=0.51';
import {AudioEngine,combatAudioState} from './audio.js?v=0.56';
import {storage,watchVisibility} from './platform.js?v=0.29';
import {biomeForWave} from './biomes.js?v=0.39';
import {rosterForStyle} from './bosses.js?v=0.39';
const $=id=>document.getElementById(id);
const icons={
  gear:'<path d="m9.5 4 .5-2h4l.5 2 2.4 1.4 2.1-.6 2 3.4-1.6 1.7v4.2l1.6 1.7-2 3.4-2.1-.6-2.4 1.4-.5 2h-4l-.5-2-2.4-1.4-2.1.6-2-3.4 1.6-1.7V9.9L3 8.2l2-3.4 2.1.6Z"/><circle cx="12" cy="12" r="3.5"/>',
  cup:'<path d="M7 3h10v5c0 4-2 7-5 7S7 12 7 8Z"/><path d="M7 5H3v2c0 3 2 5 5 5m9-7h4v2c0 3-2 5-5 5m-4 3v5m-4 1h8"/>',
  sound:'<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 6 6m0-6-6 6"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  squad:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v3"/>',
  crosshair:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
  mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 3v6"/>',
  hand:'<path d="M9 13V5a2 2 0 0 1 4 0v7-3a2 2 0 0 1 4 0v3-1a2 2 0 0 1 4 0v6c0 3-3 5-6 5h-3c-2 0-3-1-4-3l-4-5a2 2 0 0 1 3-2l2 1Z"/>',
  power:'<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>',
  bolt:'<path d="m12 3-7 9h6l-1 9 9-12h-6l1-6Z"/><path d="M3 4h4m-5 4h3m12 10h4m-4 4h3"/>',
  heart:'<path d="M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 0 9 8 15 8-6 12-11 8-15Z"/><path d="M7 12h3l2-4 2 7 2-3h3"/>',
  rifle:'<path d="M2 11h20v3h-6l-3 4H9l2-4H6l-4 3v-6Zm5 0V8h7v3m2 0V7m3 4V8M5 5l3 3"/>',
  machine:'<path d="M2 9h20v4H2zm4 0V6h6v3m-2 4-2 5h4l2-5m3 0 3 6M2 15h2"/>',
  plasma:'<circle cx="12" cy="12" r="4"/><ellipse cx="12" cy="12" rx="11" ry="5" transform="rotate(-35 12 12)"/>',
  rocket:'<path d="M8 16C6 9 14 3 21 3c0 7-6 15-13 13ZM9 9 5 10 2 14l6-1m7 2-1 4-4 3 1-6m-5 2-3 3"/><circle cx="15" cy="9" r="2"/>',
  rail:'<path d="m3 14 11-11m-4 18L21 10M5 19 21 3m-5 0h5v5M3 16l5 5"/>',
  tesla:'<path d="M13 2 4 14h7l-1 8 10-13h-7zM3 5h3m12 14h3"/>',
  nova:'<circle cx="12" cy="12" r="9"/><path d="m12 3 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/>',
  skull:'<path d="M7 16a8 8 0 1 1 10 0v5H7v-5Z"/><circle cx="8.5" cy="10" r="1.5"/><circle cx="15.5" cy="10" r="1.5"/><path d="m11 15 1-2 1 2m-3 6v-3m4 3v-3"/>',
  wave:'<path d="m4 8 3 3 5-7 5 7 3-3-2 12H6L4 8Z"/><path d="M8 16h8"/>'
};
const svg=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.power}</svg>`;
for(const[id,icon]of Object.entries({'settings-open':'gear','settings-icon':'gear','rank-icon':'cup','result-cup':'cup',sound:'sound',pause:'pause','weapon-icon':'rifle','wave-icon':'wave','bestiary-icon':'skull','pause-symbol':'pause','result-symbol':'skull'}))$(id).innerHTML=svg(icon);
const ranking=mountRanking();
const audio=new AudioEngine();audio.enabled=storage.get('sound',true);audio.musicVolume=storage.get('music-volume',.26);audio.effectsVolume=storage.get('effects-volume',.72);audio.hordeVolume=storage.get('horde-volume',.45);let scene,announcementTimer,toastTimer,prev=performance.now(),keys=new Set();
const battleHud=mountBattleHud($('hud'),wave=>audio.playMedal(wave));
const settings=mountSettings(storage,()=>scene,switchEnemies);
const show=(id,on=true)=>$(id).classList.toggle('hidden',!on);
const clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
function soundButton(){$('sound').innerHTML=svg(audio.enabled?'sound':'mute');$('sound').setAttribute('aria-label',audio.enabled?'Выключить звук':'Включить звук');}
soundButton();
function announce(title,small,boss=false){clearTimeout(announcementTimer);$('announcement').classList.toggle('boss-entry',boss);$('announcement').innerHTML=`<small>${small}</small>${title}`;$('announcement').classList.add('show');announcementTimer=setTimeout(()=>$('announcement').classList.remove('show'),2200);}
function toast(text,loss=false){clearTimeout(toastTimer);if($('announcement').classList.contains('boss-entry'))$('announcement').classList.remove('show');$('toast').textContent=text;$('toast').classList.toggle('loss',loss);$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1900);}
// A browser gesture unlocks menu music; starting a run crossfades into the battle arrangement.
for(const type of ['pointerdown','keydown'])document.addEventListener(type,e=>{if(!e.target.closest?.('#settings-open,#sound,dialog'))audio.unlock();},{once:true});
for(const[id,property,key]of [['music-volume','musicVolume','music-volume'],['effects-volume','effectsVolume','effects-volume'],['horde-volume','hordeVolume','horde-volume']]){const slider=$(id),value=$(id+'-value');slider.value=Math.round(audio[property]*100);value.value=slider.value+'%';slider.addEventListener('input',()=>{audio[property]=Number(slider.value)/100;value.value=slider.value+'%';storage.set(key,audio[property]);});}
document.addEventListener('visibilitychange',()=>audio.setForeground(!document.hidden));window.addEventListener('focus',()=>audio.setForeground(true));window.addEventListener('pagehide',event=>event.persisted?audio.setForeground(false):audio.dispose());window.addEventListener('pageshow',event=>{if(event.persisted)audio.setForeground(!document.hidden);});
const game=new Game({enemyStyle:settings.enemyStyle,onEvent:e=>{
  scene?.event(e);audio.event(e);
  if(e.type==='blast')scene?.blast(e);
  if(e.type==='boss')announce(e.name, 'БОСС ПРИБЛИЖАЕТСЯ',true);
  if(e.type==='rush')announce('НАТИСК!', 'ПРИКРОЙ ФЛАНГИ');
  if(e.type==='journeyStart'){
    clearTimeout(announcementTimer);clearTimeout(toastTimer);
    $('announcement').classList.remove('show');$('toast').classList.remove('show');
  }
  if(e.type==='journeyEnd')announce(biomeForWave(e.wave).name.toUpperCase(),'НОВАЯ ЛОКАЦИЯ · ВОЛНА '+e.wave);
  if(e.type==='bossDefeated'&&!e.finalBoss)announce(`ВОЛНА ${e.wave}`, 'БОСС ПОВЕРЖЕН!');
  if(e.type==='hurt'&&e.demoted)toast(`Нашивки −${e.demoted}${e.lost?' · потери '+e.lost:''}`,true);
  else if(e.type==='hurt'&&e.lost)toast(`−${e.lost} ${e.lost===1?'боец':'бойцов'}`,true);
  if(e.type==='pickup')toast(e.gained&&e.chain>1?`+1 боец · серия ×${e.chain}`:e.text);
  if(e.type==='weaponChanged')toast(e.text);
  if(e.type==='pause')show('pause-screen');if(e.type==='resume')show('pause-screen',false);
  if(e.type==='warning')toast('Уходи от удара!',true);
  if(e.type==='finish'){
    show('hud',false);show('pause',false);$('result-desc').textContent='Собирай усиления по бокам и возвращайся к орде.';$('result-wave').textContent=game.wave;$('result-time').textContent=clock(game.time+game.travelTime);$('result-score').textContent=game.score.toLocaleString('ru-RU');const old=storage.get('record-v5',0),record=Math.max(old,game.score);storage.set('record-v5',record);$('record').textContent=game.score>old?'НОВЫЙ РЕКОРД!':'РЕКОРД: '+record.toLocaleString('ru-RU');
    ranking.finish(game,()=>{show('result');$('replay').focus({preventScroll:true});});
  }
}});
function start(){if(!scene||!assetsReady)return;audio.unlock();scene.characters.galleryIndex=null;show('bestiary-screen',false);keys.clear();clearTimeout(announcementTimer);clearTimeout(toastTimer);$('announcement').classList.remove('show');$('toast').classList.remove('show');document.body.classList.add('in-game');for(const id of ['menu','footer','pause-screen','result'])show(id,false);show('hud');show('pause');game.start();}
$('start').addEventListener('click',start);$('replay').addEventListener('click',start);$('restart-pause').addEventListener('click',start);$('resume').addEventListener('click',()=>game.resume());$('pause').addEventListener('click',()=>game.pause());
$('back-menu').addEventListener('click',()=>{game.reset();game.mode='menu';document.body.classList.remove('in-game');show('result',false);show('hud',false);show('pause',false);for(const id of ['menu','footer'])show(id);$('start').focus({preventScroll:true});});
$('sound').addEventListener('click',()=>{audio.enabled=!audio.enabled;if(audio.enabled)audio.unlock();storage.set('sound',audio.enabled);soundButton();});
$('weapon-select').addEventListener('click',()=>{if(game.mode==='playing')game.cycleWeapon();});
const canvas=$('game');canvas.addEventListener('pointerdown',e=>{if(game.mode==='playing'&&!game.journey){audio.unlock();canvas.setPointerCapture(e.pointerId);game.targetX=scene.pointerX(e.clientX);}});canvas.addEventListener('pointermove',e=>{if(game.mode==='playing'&&!game.journey&&(e.pointerType==='mouse'||e.buttons))game.targetX=scene.pointerX(e.clientX);});
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||e.target.closest?.('#open-ranking,#result-ranking,#settings-open,#pause-settings,#error-settings'))return;if(e.target.matches?.('input,select,textarea')&&!['Escape','KeyP'].includes(e.code))return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();keys.add(e.code);if(!e.repeat&&game.mode==='playing'){if(e.code==='KeyQ')game.cycleWeapon();if(/^Digit[1-7]$/.test(e.code))game.selectWeapon(Number(e.code.slice(-1))-1);}if(e.code==='Escape'||e.code==='KeyP'){game.mode==='playing'?game.pause():game.resume();}if(e.code==='Enter'&&game.mode==='menu')start();});document.addEventListener('keyup',e=>keys.delete(e.code));watchVisibility(()=>{keys.clear();game.pause();audio.setForeground(false);});
let assetsReady=false;
let percent=0;
function progress(value){
  if(!$('loader'))return;
  const next=Math.round(value);
  if(next<=percent)return;
  percent=next;
  $('percent').textContent=percent+'%';
  $('percent').setAttribute('aria-valuenow',percent);
  $('retry-boot').hidden=true;
}
function reveal(){
  $('loader')?.remove();
  document.body.classList.remove('booting');
}
$('start').disabled=true;$('bestiary').disabled=true;
function loadingFailure(error,network=false){
  assetsReady=false;
  if(network){
    $('error-title').textContent='ЗАГРУЗКА ПРЕРВАЛАСЬ';
    $('error-message').textContent='Проверь соединение и повтори загрузку. Для слабого устройства выбери экономную графику.';
  }
  reveal();
  show('error');
  console.error(error);
}
canvas.addEventListener('webglcontextlost',()=>{game.pause();loadingFailure(new Error('WebGL context lost'));});
progress(3);
async function loadScene(){
  // Keep controls hidden until the first frame has compiled and rendered.
  const {GameScene}=await import('./scene.js?v=0.56');
  try{
    scene=new GameScene(canvas,p=>{
      progress(8+87*p);
    },settings);
  }catch(error){loadingFailure(error);return;}
  await scene.ready;
  if(scene.renderer.getContext().isContextLost())return;
  await new Promise(requestAnimationFrame);
  scene.render(game,0);
  if(scene.renderer.getContext().isContextLost())return;
  progress(100);
  await new Promise(requestAnimationFrame);
  assetsReady=true;
  reveal();
  $('start').disabled=false;
  $('bestiary').disabled=false;
}
const boot=loadScene().catch(error=>loadingFailure(error,true));
async function switchEnemies(style,onProgress,signal){
  await boot;
  if(signal.aborted)return;
  if(!assetsReady||!scene)throw Error('Scene unavailable');
  await scene.characters.switchStyle(style,onProgress,signal);
  if(signal.aborted)return;
  game.setEnemyStyle(style);
  scene.applyTextureFiltering();
  if(scene.characters.galleryIndex!==null)gallery(0);
}

const descriptions=['Мутировавший мясник в окровавленном фартуке. Тяжёлый шаг и широкий замах.','Раздувшийся носитель заразы. За его спиной собирается орда.','Бывший полицейский. Форма не спасла его от заражения.','Иссохший бегун. Длинные руки и резкие выпады.','Заражённый повар. Ненасытная пасть и грязный китель.','Огромный заражённый в рваном костюме. Самый тяжёлый шаг.','Рабочий в старом комбинезоне. Сброшенные цепи его больше не держат.','Иссохший носитель в истлевшем костюме. Восьмой рубеж первой серии.'];
const biomes=$('boss-biomes');
function gallery(index){
  const roster=rosterForStyle(scene.characters.style);
  const n=(index+roster.length)%roster.length,b=roster[n];
  scene.characters.galleryIndex=n;
  biomes.hidden=!b.biome;
  $('bestiary-wave').textContent=b.biome
    ?'ВОЛНА '+(n+1)+' / '+roster.length+'   ·   '+biomeForWave(n+1).name.toUpperCase()
    :'БОСС '+(n+1)+' / '+roster.length;
  $('bestiary-name').textContent=b.name;
  $('bestiary-desc').textContent=b.description||descriptions[n];
  for(const [i,button] of Array.from(biomes.children).entries())button.setAttribute('aria-pressed',String(i===Math.floor(n/3)));
  show('menu',false);show('footer',false);show('bestiary-screen');
}
for(const [i,button] of Array.from(biomes.children).entries())button.onclick=()=>gallery(i*3);
$('bestiary').onclick=()=>{if(assetsReady)gallery(0);};$('boss-prev').onclick=()=>gallery(scene.characters.galleryIndex-1);$('boss-next').onclick=()=>gallery(scene.characters.galleryIndex+1);$('bestiary-back').onclick=()=>{scene.characters.galleryIndex=null;show('bestiary-screen',false);show('menu');show('footer');};$('boss-voice').onclick=()=>{audio.unlock();audio.voice(rosterForStyle(scene.characters.style)[scene.characters.galleryIndex].voice);scene.characters.attackTime=scene.characters.attackDuration=1.6;if(!audio.enabled)toast('Включи звук в верхнем углу.');};
function hud(){
  audio.sync(combatAudioState(game,settings.soundtrack));
  $('damage-flash').style.opacity=game.hitFlash*.7;$('wave-number').textContent=`ВОЛНА ${game.journey?.fromWave??game.wave}`;
  show('weapon-select',game.weaponLevel>0);
  const control=$('weapon-select'),selected=WEAPONS[game.equippedLevel()];
  if(control.dataset.kind!==selected.profile.kind){
    control.dataset.kind=selected.profile.kind;
    control.title=weaponName(game.equippedLevel())+' · Сменить оружие · Q или 1–7';
    control.setAttribute('aria-label',control.title);
    $('weapon-icon').innerHTML=svg(selected.profile.kind);
    control.style.background='linear-gradient(#364d78,#19304f)';
    control.style.color='#'+selected.color.toString(16).padStart(6,'0');
  }
}
let hudTime=0;function frame(now){
  if(!assetsReady||document.hidden){prev=now;requestAnimationFrame(frame);return;}
  if((settings.limit||game.mode!=='playing')&&now-prev<1000/30-1){requestAnimationFrame(frame);return;}
  const dt=Math.min((now-prev)/1000,.05);prev=now;if(game.mode==='playing'){let direction=0;if(keys.has('ArrowLeft')||keys.has('KeyA'))direction--;if(keys.has('ArrowRight')||keys.has('KeyD'))direction++;if(direction&&!game.journey)game.targetX=Math.max(-4.9,Math.min(4.9,game.targetX+direction*dt*9));game.step(dt);}scene.render(game,dt,audio.beat);battleHud(scene,game,dt);hudTime+=dt;if(hudTime>.06){hudTime=0;hud();}requestAnimationFrame(frame);}requestAnimationFrame(frame);
