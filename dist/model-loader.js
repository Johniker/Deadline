import {TextureLoader} from './vendor/three.module.js';

const root=new URL('./assets/models/',import.meta.url);
export function modelPaths(file,mobile){
  if(!mobile||file==='rifle.glb'||file==='fire-rate.glb')return [file];
  return ['mobile/'+file.replace(/\.png$/,'.webp'),file];
}

// Bound simultaneous downloads AND decoding. Both compete with scene construction on Android.
const waiting=[];
let active=0;
async function limited(task){
  if(active>=3)await new Promise(resolve=>waiting.push(resolve));
  else active++;
  try{return await task();}
  finally{
    const next=waiting.shift();
    if(next)next();
    else active--;
  }
}

async function download(path){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
    const response=await fetch(new URL(path,root),{signal:controller.signal});
    if(!response.ok)throw Object.assign(new Error(path+' HTTP '+response.status),{status:response.status});
    return await response.arrayBuffer();
  }finally{clearTimeout(timer);}
}

export function loadAsset(file,mobile,decode,request=download){
  return limited(async()=>{
    let failure;
    for(const path of modelPaths(file,mobile)){
      for(let attempt=0;attempt<2;attempt++){
        try{return await decode(await request(path),path);}
        catch(error){
          failure=error;
          if(error.status===404||error.status===403)break;
          if(!attempt)await new Promise(resolve=>setTimeout(resolve,350));
        }
      }
      // When offline, avoid downloading an even larger file on a dead link.
      if(globalThis.navigator?.onLine===false)break;
    }
    throw failure;
  });
}

export function loadModel(loader,name,mobile){
  return loadAsset(name+'.glb',mobile,bytes=>loader.parseAsync(bytes,root.href));
}

export function loadAtlas(file,mobile){
  return loadAsset(file,mobile,async(bytes,path)=>{
    const type=path.endsWith('.webp')?'image/webp':'image/png';
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    try{return await new TextureLoader().loadAsync(url);}
    finally{URL.revokeObjectURL(url);}
  });
}
