import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {loadAsset,modelPaths} from '../dist/model-loader.js';
import {initialCharacterNames,loadCharacterAssets,createRig} from '../dist/character-assets.js';
import {BOSSES} from '../dist/bosses.js';
import * as T from '../dist/vendor/three.module.js';
import {loadSettings} from '../dist/settings.js';
import {AudioEngine} from '../dist/audio.js';
import {Ranking} from '../dist/leaderboard.js';
import {mountRanking} from '../dist/leaderboard-ui.js';

test('sharp is retained on mobile and user choices override defaults',()=>{
  const values=new Map();
  const storage={get:(k,d)=>values.get(k)??d};
  assert.deepEqual(loadSettings(storage,true),{quality:'sharp',weather:true,shadows:false,limit:false});
  assert.equal(loadSettings(storage,false).shadows,true);
  for(const [k,v] of [['weather-enabled',false],['dynamic-shadows',true],['graphics-quality','economy'],['limit-fps',true]])values.set(k,v);
  assert.deepEqual(loadSettings(storage,true),{quality:'economy',weather:false,shadows:true,limit:true});
});

test('first load on a phone stays below 8 MB, with the original files available as fallback',()=>{
  const dir=new URL('../dist/assets/models/',import.meta.url);
  const files=[...initialCharacterNames(true).map(n=>n+'.glb'),'palm-tree.glb','architecture-atlas-v29.png',
    'terrain-atlas-v24.png','winter-boughs-v24.png','foliage-atlas-v23.png'];
  assert.equal(initialCharacterNames(false).length,11);
  assert.ok(!files.includes('chef.glb'));
  let size=0;
  for(const file of files){
    const paths=modelPaths(file,true);
    assert.equal(paths.at(-1),file);
    assert.ok(statSync(new URL(file,dir)).size>0);
    size+=statSync(new URL(paths[0],dir)).size;
  }
  assert.ok(size<8_000_000);
});

test('network hiccups retry and a missing WebP falls back to the original PNG',async()=>{
  const calls=[];
  const data=await loadAsset('atlas.png',true,x=>x,async path=>{
    calls.push(path);
    if(calls.length===1)throw Error('interrupted');
    if(path.endsWith('.webp'))throw Object.assign(Error('missing'),{status:404});
    return 17;
  });
  assert.equal(data,17);
  assert.deepEqual(calls,['mobile/atlas.webp','mobile/atlas.webp','atlas.png']);
});

test('no more than three assets are decoded at once, even across subsystems',async()=>{
  let active=0,peak=0;
  const decode=async()=>{
    peak=Math.max(peak,++active);
    await new Promise(resolve=>setImmediate(resolve));
    active--;
  };
  await Promise.all(Array.from({length:15},()=>loadAsset('test.glb',false,decode,async()=>1)));
  assert.equal(peak,3);
});

function useGlobals(t,overrides){
  for(const [key,value] of Object.entries(overrides)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
}

test('the mobile rigs and animation textures are usable, including deferred bosses',async t=>{
  // Decode real GLB meshes, skeletons and animation tracks. Only bitmap decoding is stubbed.
  const fetchBlob=globalThis.fetch;
  useGlobals(t,{
    self:globalThis,createImageBitmap:async()=>({width:1,height:1,close(){}}),
    requestAnimationFrame:cb=>setImmediate(cb),
    fetch:async(url,...args)=>String(url).startsWith('file:')?new Response(readFileSync(new URL(url))):fetchBlob(url,...args)
  });
  const {assets,crowds,requestModel}=await loadCharacterAssets(()=>{},true);
  assert.equal(assets.cop,undefined);
  let total=0;
  for(const batch of Object.values(crowds)){
    assert.equal(Object.keys(batch.clips).length,3);
    const frames=Object.values(batch.clips).reduce((a,c)=>a+c.count,0);
    for(const part of batch.parts){
      assert.equal(part.stride,part.count);
      for(const tex of [part.positionTexture,part.normalTexture]){
        assert.equal(tex.type,T.HalfFloatType);
        const data=tex.image.data;
        assert.ok(data.length>=frames*part.count*4);
        assert.ok(data.every(v=>(v&0x7c00)!==0x7c00));
        assert.equal(T.DataUtils.fromHalfFloat(data[frames*part.count*4-1]),1);
        total+=data.byteLength;
      }
    }
  }
  assert.ok(total<40_000_000);
  for(const b of BOSSES)requestModel(b.model);
  for(let i=0;i<100&&BOSSES.some(b=>!assets[b.model]);i++)await new Promise(r=>setTimeout(r,50));
  for(const b of BOSSES){
    const rig=createRig(assets[b.model],new T.Scene(),b.height);
    assert.ok(rig.actions.has(b.walk)&&rig.actions.has(b.attack));
    rig.play(b.walk);rig.update(.05);
  }
});

test('no sound is downloaded before the first gesture or while starting muted',async t=>{
  let calls=0;
  useGlobals(t,{fetch:async()=>{calls++;}});
  const audio=new AudioEngine();
  audio.enabled=false;
  audio.unlock();
  assert.equal(calls,0);
});

test('first loss asks for a nickname before replay, supports skipping and retry, then remembers the player',async t=>{
  const elements=new Map();
  const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
    assert.ok(!elements.has(id),'duplicate id '+id);
    elements.set(id,{
      classList:{toggle(){}},focus(){this.focused=true;},
      setCustomValidity(message){this.validation=message;},reportValidity(){},
      showModal(){this.open=true;},close(){this.open=false;this.onclose();},
      replaceChildren(){}
    });
  }
  const $=id=>elements.get(id);
  useGlobals(t,{document:{getElementById:$},window:{addEventListener(){}}});
  let attempts=0,results=0;
  const api={id:'mock',async submit(nickname,best){
    if(++attempts===1)throw Error('offline');
    return {top:[],self:{...best,nickname,place:1}};
  }};
  const storage=new Map(),run={wave:8,kills:100,score:4000,time:120,travelTime:5};
  const ui=mountRanking(new Ranking(storage,api)),done=()=>results++;
  ui.finish(run,done);
  assert.equal(results,0);
  assert.equal($('rank-name').focused,true);
  assert.equal($('rank-form').hidden,false);
  $('rank-skip').onclick();
  assert.equal(results,1);
  assert.equal(attempts,0);
  ui.finish(run,done);
  const send=async value=>{
    $('rank-name').value=value;
    $('rank-name').oninput();
    await $('rank-form').onsubmit({preventDefault(){}});
  };
  await send('!');
  assert.equal(attempts,0);
  await send('Лис-7');
  assert.equal(ui.isOpen,true);
  assert.ok($('rank-status').textContent);
  assert.equal(results,1);
  await send('Лис-7');
  assert.equal(ui.isOpen,false);
  assert.equal(results,2);
  const restored=new Ranking(storage,api);
  assert.equal(restored.nickname,'Лис-7');
  mountRanking(restored).finish({...run,wave:9},done);
  assert.equal(attempts,3);
  assert.equal(results,3);
  assert.equal($('ranking').open,false);
});
