import {Game,BALANCE,weaponName,weaponProfile,waveConfig} from './core.js?v=0.10';
import {GameScene} from './scene.js?v=0.10';
import {AudioEngine} from './audio.js?v=0.10';
import {storage,watchVisibility} from './platform.js?v=0.10';
import {BOSSES} from './bosses.js?v=0.10';
const $=id=>document.getElementById(id);
const icons={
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
  rifle:'<path d="M2 11h20v3h-6l-3 4H9l2-4H6l-4 3v-6Zm5 0V8h7v3m2 0V7m3 4V8M5 5l3 3"/>'
};
const svg=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.power}</svg>`;
$('sound').innerHTML=svg('sound');$('pause').innerHTML=svg('pause');$('squad-icon').innerHTML=svg('squad');$('kill-icon').innerHTML=svg('crosshair');$('weapon-icon').innerHTML=svg('rifle');$('control-icon').innerHTML=svg('mouse');$('drag-icon').innerHTML=svg('hand');
const audio=new AudioEngine();audio.enabled=storage.get('sound',true);let scene,announcementTimer,toastTimer,prev=performance.now(),keys=new Set();
const show=(id,on=true)=>$(id).classList.toggle('hidden',!on);
const clock=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
function soundButton(){$('sound').innerHTML=svg(audio.enabled?'sound':'mute');$('sound').setAttribute('aria-label',audio.enabled?'Выключить звук':'Включить звук');}
soundButton();
function announce(title,small){clearTimeout(announcementTimer);$('announcement').innerHTML=`<small>${small}</small>${title}`;$('announcement').classList.add('show');announcementTimer=setTimeout(()=>$('announcement').classList.remove('show'),2200);}
function toast(text,loss=false){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.toggle('loss',loss);$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1900);}
const game=new Game({onEvent:e=>{
  scene?.event(e);audio.event(e);
  if(e.type==='blast')scene?.blast(e);
  if(e.type==='boss')announce(e.name, `БОСС ВОЛНЫ ${e.number}`);
  if(e.type==='rush')announce('Натиск', 'ПРИКРОЙ ФЛАНГИ');
  if(e.type==='bossDefeated')announce(`Волна ${e.wave}`, 'БОСС ПОВЕРЖЕН · ОРДА УСИЛИВАЕТСЯ');
  if(e.type==='hurt'&&e.lost)toast(`Потери: −${e.lost}`,true);
  if(e.type==='pickup')toast(e.text);
  if(e.type==='weaponChanged')toast(e.text);
  if(e.type==='pause')show('pause-screen');if(e.type==='resume')show('pause-screen',false);
  if(e.type==='warning')toast('Удар по полосе! Уходи в сторону.');
  if(e.type==='finish'){
    show('result');show('pause',false);show('boss-hud',false);$('result-eyebrow').textContent='СИГНАЛ ПОТЕРЯН';$('result-title').textContent='Отряд потерян.';$('result-desc').textContent=`Волна ${game.wave} · пропущено усилений: ${game.targetsMissed}. Переводи огонь на фланги и выбирай момент для пополнения.`;$('result-kills').textContent=game.kills;$('result-time').textContent=clock(game.time);$('result-score').textContent=game.score.toLocaleString('ru-RU');const old=storage.get('record-v5',0),record=Math.max(old,game.score);storage.set('record-v5',record);$('record').textContent=game.score>old?'НОВЫЙ РЕКОРД · '+record.toLocaleString('ru-RU'):'ЛУЧШИЙ РЕЗУЛЬТАТ · '+record.toLocaleString('ru-RU');$('replay').focus({preventScroll:true});
  }
}});
function start(){if(!scene||!assetsReady)return;audio.unlock();scene.characters.galleryIndex=null;show('bestiary-screen',false);keys.clear();document.body.classList.add('in-game');for(const id of ['menu','footer','scene-tag','pause-screen','result'])show(id,false);show('hud');show('pause');$('tutorial').style.opacity=1;game.start();toast('Центр — орда. По бокам — усиления за урон.');}
$('start').addEventListener('click',start);$('replay').addEventListener('click',start);$('restart-pause').addEventListener('click',start);$('resume').addEventListener('click',()=>game.resume());$('pause').addEventListener('click',()=>game.pause());
$('back-menu').addEventListener('click',()=>{game.reset();game.mode='menu';document.body.classList.remove('in-game');show('result',false);show('hud',false);show('pause',false);for(const id of ['menu','footer','scene-tag'])show(id);$('start').focus({preventScroll:true});});
$('sound').addEventListener('click',()=>{audio.unlock();audio.enabled=!audio.enabled;storage.set('sound',audio.enabled);soundButton();});
$('weapon-select').addEventListener('click',()=>{if(game.mode==='playing')game.cycleWeapon();});
const canvas=$('game');canvas.addEventListener('pointerdown',e=>{if(game.mode==='playing'){audio.unlock();canvas.setPointerCapture(e.pointerId);game.targetX=scene.pointerX(e.clientX);}});canvas.addEventListener('pointermove',e=>{if(game.mode==='playing'&&(e.pointerType==='mouse'||e.buttons))game.targetX=scene.pointerX(e.clientX);});
document.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))e.preventDefault();keys.add(e.code);if(!e.repeat&&game.mode==='playing'){if(e.code==='KeyQ')game.cycleWeapon();if(/^Digit[1-4]$/.test(e.code))game.selectWeapon(Number(e.code.slice(-1))-1);}if(e.code==='Escape'||e.code==='KeyP'){game.mode==='playing'?game.pause():game.resume();}if(e.code==='Enter'&&game.mode==='menu')start();});document.addEventListener('keyup',e=>keys.delete(e.code));watchVisibility(()=>{keys.clear();game.pause();});
let assetsReady=false;const startContent=$('start').innerHTML;$('start').disabled=true;$('bestiary').disabled=true;
try{scene=new GameScene(canvas,p=>{$('start').textContent=`ПОДГОТОВКА ОПЕРАЦИИ · ${Math.round(p*100)}%`;});scene.ready.then(()=>{assetsReady=true;$('start').innerHTML=startContent;$('start').disabled=false;$('bestiary').disabled=false;}).catch(error=>{show('error');console.error(error);});}catch(error){show('error');console.error(error);}
const descriptions=['Мутировавший мясник в окровавленном фартуке. Тяжёлый шаг и широкий замах.','Раздувшийся носитель заразы. За его спиной собирается орда.','Бывший полицейский. Форма не спасла его от заражения.','Иссохший бегун. Длинные руки и резкие выпады.','Заражённый повар. Ненасытная пасть и грязный китель.','Огромный заражённый в рваном костюме. Самый тяжёлый шаг.','Рабочий в старом комбинезоне. Сброшенные цепи его больше не держат.','Иссохший носитель в истлевшем костюме. Восьмой рубеж первой серии.'];
function gallery(index){scene.characters.galleryIndex=(index+8)%8;const n=scene.characters.galleryIndex,b=BOSSES[n];$('bestiary-wave').textContent=`ВОЛНА ${String(n+1).padStart(2,'0')} / 08`;$('bestiary-name').textContent=b.name;$('bestiary-desc').textContent=descriptions[n];show('menu',false);show('scene-tag',false);show('footer',false);show('bestiary-screen');}
$('bestiary').onclick=()=>{if(assetsReady)gallery(0);};$('boss-prev').onclick=()=>gallery(scene.characters.galleryIndex-1);$('boss-next').onclick=()=>gallery(scene.characters.galleryIndex+1);$('bestiary-back').onclick=()=>{scene.characters.galleryIndex=null;show('bestiary-screen',false);show('menu');show('scene-tag');show('footer');};$('boss-voice').onclick=()=>{audio.unlock();audio.voice(scene.characters.galleryIndex);scene.characters.attackTime=scene.characters.attackDuration=1.6;if(!audio.enabled)toast('Включи звук кнопкой в верхнем углу.');};
function hud(){
  const profile=weaponProfile(game.equippedLevel());$('squad-count').textContent=String(game.squad).padStart(2,'0');$('kill-count').textContent=String(game.kills).padStart(3,'0');$('power').textContent=(game.damage*profile.power/BALANCE.startDamage*BALANCE.startInterval/(game.fireInterval*profile.cadence)).toFixed(1)+'×';$('health').textContent=Math.ceil(game.hp);$('health-fill').style.width=game.hp+'%';$('health-fill').style.background=game.hp<30?'#ee886b':'#d5fa58';$('damage-flash').style.opacity=game.hitFlash*.7;
  $('wave-number').textContent=`ВОЛНА ${String(game.wave).padStart(2,'0')}`;$('wave-name').textContent=game.boss?`БОСС ВОЛНЫ ${game.wave}`:`БОСС ЧЕРЕЗ ${clock(Math.max(0,game.nextBossAt-game.time))}`;const effect=profile.kind==='rocket'?'ВЗРЫВ ПО ПЛОЩАДИ':profile.kind==='plasma'?'ПРОБИТИЕ 2 ЦЕЛЕЙ':`ТЕМП ${Math.round(BALANCE.startInterval/(game.fireInterval*profile.cadence)*100)}%`;$('weapon-level').textContent=`${effect} · ${game.weaponLevel>0?'Q / НАЖМИ ДЛЯ СМЕНЫ':'ПОТЕРИ '+game.casualties}`;$('weapon-name').textContent=weaponName(game.equippedLevel());$('weapon-select').setAttribute('aria-label','Сменить оружие. Выбрано: '+weaponName(game.equippedLevel()));
  const bar=$('wave-track').firstElementChild,delay=game.wave===1?BALANCE.firstBossDelay:BALANCE.bossDelay;bar.className='current';bar.style.setProperty('--progress',game.boss?1-game.boss.hp/game.boss.maxHp:Math.min(1,1-(game.nextBossAt-game.time)/delay));
  show('boss-hud',!!game.boss&&game.mode==='playing');if(game.boss){const hp=Math.max(0,game.boss.hp/game.boss.maxHp*100);$('boss-fill').style.width=hp+'%';$('boss-percent').textContent=Math.ceil(hp)+'%';$('boss-title').textContent=`${game.boss.name} · ${Math.max(0,Math.ceil((5.5-game.boss.z)/waveConfig(game.wave).bossSpeed))} С ДО РУБЕЖА`;}if(game.time>9)$('tutorial').style.opacity=0;
}
let hudTime=0;function frame(now){const dt=Math.min((now-prev)/1000,.05);prev=now;if(game.mode==='playing'){let direction=0;if(keys.has('ArrowLeft')||keys.has('KeyA'))direction--;if(keys.has('ArrowRight')||keys.has('KeyD'))direction++;if(direction)game.targetX=Math.max(-4.9,Math.min(4.9,game.targetX+direction*dt*9));game.step(dt);}scene?.render(game,dt);hudTime+=dt;if(hudTime>.06){hudTime=0;hud();}requestAnimationFrame(frame);}requestAnimationFrame(frame);
