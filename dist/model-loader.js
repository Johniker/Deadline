import {TextureLoader} from './vendor/three.module.js';

const root=new URL('./assets/models/',import.meta.url);
export function modelPaths(file,mobile){
  if(file==='rifle.glb'||file==='fire-rate.glb')return [file];
  const compact='mobile/'+file.replace(/\.png$/,'.webp');
  if(mobile)return [compact,file];
  // Full geometry on desktop. Keep the unpacked originals usable on older engines.
  if(file.endsWith('.png'))return ['fast/'+file.replace(/\.png$/,'.webp'),compact,file];
  if(typeof DecompressionStream!=='function')return [file];
  return ['fast/'+file+'.gz',compact,file];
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

// Slow transfers are fine while bytes are still arriving. An idle request
// must relinquish its slot so that an entire queue can't get stuck behind it.
async function download(path,onProgress){
  const controller=new AbortController();
  let timer;
  function heartbeat(){
    clearTimeout(timer);
    timer=setTimeout(()=>controller.abort(),15000);
  }
  heartbeat();
  try{
    const url=new URL(path,root);
    url.searchParams.set('v','0.56');
    const response=await fetch(url,{signal:controller.signal,cache:'force-cache'});
    if(!response.ok)throw Object.assign(new Error(path+' HTTP '+response.status),{status:response.status});
    heartbeat();
    if(!response.body||typeof TransformStream!=='function')return await response.arrayBuffer();
    const length=Number(response.headers.get('content-length'));
    let bytes=0;
    const stream=response.body.pipeThrough(new TransformStream({
      transform(chunk,target){
        heartbeat();
        bytes+=chunk.byteLength;
        if(length>0)onProgress?.(Math.min(1,bytes/length));
        target.enqueue(chunk);
      }
    }));
    return await new Response(stream).arrayBuffer();
  }finally{clearTimeout(timer);}
}

async function unpack(data,path){
  // Some servers already set Content-Encoding: gzip. Only inflate gzip bytes.
  if(!path.endsWith('.gz')||new Uint8Array(data)[0]!==0x1f)return data;
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function decodeAsset(data,path,decode){
  let timer;
  try{
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('Decode stalled: '+path)),15000);
    });
    return await Promise.race([unpack(data,path).then(bytes=>decode(bytes,path)),timeout]);
  }finally{clearTimeout(timer);}
}

export function loadAsset(file,mobile,decode,request=download,onProgress){
  return limited(async()=>{
    let failure;
    for(const path of modelPaths(file,mobile)){
      for(let attempt=0;attempt<2;attempt++){
        let data;
        try{
          data=await request(path,onProgress);
          return await decodeAsset(data,path,decode);
        }
        catch(error){
          failure=error;
          if(data||error.name==='AbortError'||error.status===404||error.status===403)break;
          if(!attempt)await new Promise(resolve=>setTimeout(resolve,350));
        }
      }
      // When offline, avoid downloading an even larger file on a dead link.
      if(globalThis.navigator?.onLine===false)break;
    }
    throw failure;
  });
}

export function loadModel(loader,name,mobile,onProgress){
  return loadAsset(name+'.glb',mobile,bytes=>loader.parseAsync(bytes,root.href),download,onProgress);
}

export function loadAtlas(file,mobile){
  return loadAsset(file,mobile,async(bytes,path)=>{
    const type=path.endsWith('.webp')?'image/webp':'image/png';
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    try{return await new TextureLoader().loadAsync(url);}
    finally{URL.revokeObjectURL(url);}
  });
}
