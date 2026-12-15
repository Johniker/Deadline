import {GRAPHICS_QUALITIES} from './render-quality.js?v=0.29';

export function loadSettings(storage,limited){
  const quality=storage.get('graphics-quality','sharp');
  return {
    quality:GRAPHICS_QUALITIES.includes(quality)?quality:'sharp',
    weather:storage.get('weather-enabled',true)!==false,
    shadows:storage.get('dynamic-shadows',!limited)===true,
    limit:storage.get('limit-fps',false)===true
  };
}

export function mountSettings(storage,getScene){
  const $=id=>document.getElementById(id);
  const dialog=$('settings-dialog');
  const limited=window.matchMedia('(pointer:coarse)').matches||window.innerWidth<800||navigator.deviceMemory<=4;
  const settings=loadSettings(storage,limited);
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
  for(const id of ['settings-open','pause-settings','error-settings']){
    $(id).onclick=()=>dialog.showModal();
  }
  $('settings-done').onclick=()=>dialog.close();
  return settings;
}
