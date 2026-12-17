import {GRAPHICS_QUALITIES} from './render-quality.js?v=0.29';

export function loadSettings(storage,limited){
  const quality=storage.get('graphics-quality','sharp');
  const soundtrack=storage.get('soundtrack');
  const style=storage.get('enemy-style');
  if(style==='worker')storage.set?.('enemy-style','classic');
  return {
    soundtrack:['original','dusk'].includes(soundtrack)?soundtrack:'classic',
    enemyStyle:style==='guardians'?'guardians':'classic',
    quality:GRAPHICS_QUALITIES.includes(quality)?quality:'sharp',
    weather:storage.get('weather-enabled',true)!==false,
    shadows:storage.get('dynamic-shadows',!limited)===true,
    limit:storage.get('limit-fps',false)===true
  };
}

export function mountSettings(storage,getScene,switchEnemies){
  const $=id=>document.getElementById(id);
  const dialog=$('settings-dialog');
  const limited=window.matchMedia('(pointer:coarse)').matches||window.innerWidth<800||navigator.deviceMemory<=4;
  const settings=loadSettings(storage,limited);
  const soundtrack=$('soundtrack');
  soundtrack.value=settings.soundtrack;
  soundtrack.onchange=()=>{
    settings.soundtrack=soundtrack.value;
    storage.set('soundtrack',settings.soundtrack);
  };
  const select=$('graphics-quality');
  select.value=settings.quality;
  select.onchange=()=>{
    settings.quality=select.value;
    storage.set('graphics-quality',settings.quality);
    getScene()?.setQuality(settings.quality);
  };
  for(const [id,key] of [['weather-enabled','weather'],['dynamic-shadows','shadows'],['limit-fps','limit']]){
    const checkbox=$(id);
    checkbox.checked=settings[key];
    checkbox.onchange=()=>{
      settings[key]=checkbox.checked;
      storage.set(id,settings[key]);
      getScene()?.setEffects(settings);
    };
  }
  const style=$('enemy-style'),done=$('settings-done'),hint=$('enemy-hint');
  function reflect(){
    hint.textContent=style.value==='guardians'
      ?'15 боссов по локациям и их уменьшенные копии.'
      :'Орда зомби и 8 классических боссов.';
    done.textContent=style.value===settings.enemyStyle?'ГОТОВО':'ПРИМЕНИТЬ';
  }
  style.onchange=reflect;
  for(const id of ['settings-open','pause-settings','error-settings']){
    $(id).onclick=()=>{
      style.value=settings.enemyStyle;
      reflect();
      dialog.showModal();
    };
  }
  let pending;
  $('enemy-cancel').onclick=()=>pending?.abort();
  dialog.oncancel=()=>pending?.abort();
  done.onclick=async()=>{
    if(style.value===settings.enemyStyle){dialog.close();return;}
    const choice=style.value;
    const task=pending=new AbortController();
    style.disabled=done.disabled=true;
    done.textContent='ЗАГРУЗКА…';
    $('enemy-cancel').hidden=false;
    const restore=()=>{
      style.disabled=done.disabled=false;
      $('enemy-cancel').hidden=true;
      pending=null;
      reflect();
    };
    task.signal.onabort=()=>{
      style.value=settings.enemyStyle;
      restore();
    };
    try{
      await switchEnemies(choice,p=>{
        if(!task.signal.aborted)done.textContent='ЗАГРУЗКА '+Math.round(p*100)+'%';
      },task.signal);
      if(task.signal.aborted)return;
      settings.enemyStyle=choice;
      storage.set('enemy-style',choice);
      restore();
      dialog.close();
    }catch(error){
      if(task.signal.aborted)return;
      restore();
      hint.textContent='Не удалось загрузить набор. Проверь соединение и повтори.';
      console.error(error);
    }
  };
  return settings;
}
