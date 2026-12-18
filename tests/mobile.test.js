import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {loadAsset,modelPaths} from '../dist/model-loader.js';
import {initialCharacterNames,loadCharacterAssets,createRig,AnimatedBatch} from '../dist/character-assets.js';
import {BOSSES,GUARDIANS,bossForWave} from '../dist/bosses.js';
import {biomeForWave} from '../dist/biomes.js';
import {Game} from '../dist/core.js';
import {makeWorker} from '../dist/worker.js';
import {sculptArm} from '../dist/worker-hands.js';
import {CharacterStage} from '../dist/character-stage.js';
import * as T from '../dist/vendor/three.module.js';
import {loadSettings} from '../dist/settings.js';
import {AudioEngine} from '../dist/audio.js';
import {Ranking} from '../dist/leaderboard.js';
import {mountRanking} from '../dist/leaderboard-ui.js';

test('sharp is retained on mobile and user choices override defaults',()=>{
  const values=new Map();
  const storage={get:(k,d)=>values.get(k)??d};
  assert.deepEqual(loadSettings(storage,true),{soundtrack:'classic',enemyStyle:'classic',quality:'sharp',weather:true,shadows:false,limit:false});
  assert.equal(loadSettings(storage,false).shadows,true);
  assert.equal(loadSettings({get:()=> 'unknown'},false).soundtrack,'classic');
  assert.equal(loadSettings({get:key=>key==='soundtrack'?'original':undefined},true).soundtrack,'original');
  assert.equal(loadSettings({get:key=>key==='soundtrack'?'dusk':undefined},true).soundtrack,'dusk');
  for(const [k,v] of [['weather-enabled',false],['dynamic-shadows',true],['graphics-quality','economy'],['limit-fps',true]])values.set(k,v);
  assert.deepEqual(loadSettings(storage,true),{soundtrack:'classic',enemyStyle:'classic',quality:'economy',weather:false,shadows:true,limit:true});
});

test('first load on a phone stays below 8 MB, with the original files available as fallback',()=>{
  const dir=new URL('../dist/assets/models/',import.meta.url);
  const files=[...initialCharacterNames(true).map(n=>n+'.glb'),'palm-tree.glb','architecture-atlas-v29.png',
    'terrain-atlas-v24.png','winter-boughs-v24.png','foliage-atlas-v23.png'];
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

test('desktop startup stays below 9 MB with all crowd rigs and the menu boss',()=>{
  const dir=new URL('../dist/assets/models/',import.meta.url);
  const names=initialCharacterNames(false);
  assert.deepEqual(names,['survivor','rifle','fire-rate','overalls','runner','bloater','butcher','rotten-suit']);
  const files=[...names.map(n=>n+'.glb'),'palm-tree.glb','architecture-atlas-v29.png',
    'terrain-atlas-v24.png','winter-boughs-v24.png','foliage-atlas-v23.png'];
  const size=files.reduce((sum,file)=>sum+statSync(new URL(modelPaths(file,false)[0],dir)).size,0);
  assert.ok(size<9_000_000);
  for(const name of new Set([...BOSSES.map(b=>b.model),'survivor','palm-tree'])){
    const glb=readFileSync(new URL(name+'.glb',dir));
    const packed=gunzipSync(readFileSync(new URL('fast/'+name+'.glb.gz',dir)));
    const json=data=>JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
    const before=json(glb),after=json(packed);
    assert.equal(packed.readUInt32LE(8),packed.length);
    assert.deepEqual(after.materials,before.materials);
    const images=new Set(before.images.map(i=>i.bufferView));
    const bytes=(data,v)=>{const start=28+data.readUInt32LE(12)+(v.byteOffset||0);return data.subarray(start,start+v.byteLength);};
    for(const [i,v] of before.bufferViews.entries()){
      if(!images.has(i))assert.ok(bytes(glb,v).equals(bytes(packed,after.bufferViews[i])),name+' '+i);
    }
  }
});

test('both raw gzip and transparent HTTP decompression work, failures fall back to smaller assets',async()=>{
  const compressed=readFileSync(new URL('../dist/assets/models/fast/butcher.glb.gz',import.meta.url));
  const plain=gunzipSync(compressed);
  for(const bytes of [compressed,plain]){
    const result=await loadAsset('butcher.glb',false,data=>Buffer.from(data),async()=>Uint8Array.from(bytes).buffer);
    assert.ok(result.equals(plain));
  }
  for(const failure of ['idle','corrupt']){
    const calls=[];
    const result=await loadAsset('butcher.glb',false,(_,path)=>path,async path=>{
      calls.push(path);
      if(!path.endsWith('.gz'))return plain;
      if(failure==='idle')throw new DOMException('Stalled','AbortError');
      return Uint8Array.from([31,139,8]).buffer;
    });
    assert.equal(result,'mobile/butcher.glb');
    assert.deepEqual(calls,['fast/butcher.glb.gz','mobile/butcher.glb']);
  }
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

test('a stream that is slow but making progress keeps its slot past 20 seconds',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let responseSignal,stream;
  useGlobals(t,{fetch:async(url,{signal})=>{
    responseSignal=signal;
    return new Response(new ReadableStream({start(controller){stream=controller;}}),{headers:{'content-length':'3'}});
  }});
  const updates=[];
  const data=loadAsset('rifle.glb',false,bytes=>new Uint8Array(bytes),undefined,p=>updates.push(p));
  for(let i=1;i<=3;i++){
    await new Promise(resolve=>setImmediate(resolve));
    t.mock.timers.tick(10000);
    assert.equal(responseSignal.aborted,false);
    stream.enqueue(Uint8Array.of(i));
  }
  stream.close();
  assert.deepEqual([...await data],[1,2,3]);
  assert.deepEqual(updates,[1/3,2/3,1]);
});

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
  const army=new AnimatedBatch(crowds.survivor,new T.Group(),64);
  const kit=army.parts.filter(p=>p.mesh.geometry.attributes.soldierRank);
  assert.deepEqual(kit.map(p=>p.mesh.material.name).sort(),['Camo','Helmet_Olive','Olive_Drab']);
  const pose=rank=>({x:0,z:0,time:0,clip:'Idle_Gun',rank});
  army.update([pose(2),pose(1),pose(0)]);
  assert.deepEqual([...army.ranks.array.slice(0,3)],[2,1,0]);
  assert.ok(kit.every(p=>p.mesh.geometry.attributes.soldierRank===army.ranks));
  army.update([pose(0),pose(0)]);
  assert.equal(army.ranks.getX(0),0);
  assert.equal(army.ranks.getX(1),0);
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

test('classic mobs and bosses are the default, guardians follow the entire 15-wave route',()=>{
  assert.equal(new Game().enemyStyle,'classic');
  const writes=[];
  const oldSettings={get:key=>key==='enemy-style'?'worker':undefined,set:(k,v)=>writes.push([k,v])};
  assert.equal(loadSettings(oldSettings,true).enemyStyle,'classic');
  assert.deepEqual(writes,[['enemy-style','classic']]);
  assert.ok(initialCharacterNames(true).includes('overalls'));
  assert.equal(loadSettings({get:()=> 'unknown'},false).enemyStyle,'classic');
  assert.equal(loadSettings({get:key=>key==='enemy-style'?'guardians':undefined},true).enemyStyle,'guardians');
  assert.equal(BOSSES.length,8);
  assert.equal(GUARDIANS.length,15);
  assert.equal(new Set(GUARDIANS.map(b=>b.model)).size,15);
  for(let wave=1;wave<=25;wave++){
    const variant=bossForWave(wave,'guardians');
    assert.equal(variant.biome,biomeForWave(wave).id);
    assert.equal(variant.tier,(wave-1)%3);
    assert.equal(bossForWave(wave),BOSSES[(wave-1)%8]);
    assert.equal(variant,GUARDIANS[(wave-1)%15]);
    assert.ok(variant.voice>=0&&variant.voice<8);
  }
  assert.deepEqual(initialCharacterNames(true,'guardians'),['survivor','rifle','fire-rate']);
});

test('switching in pause preserves damage, wave, queues, position and score',()=>{
  const game=new Game({random:()=>.42});
  game.start();
  game.spawnBoss(game.bossQueue[0]);
  game.boss.hp-=30;
  game.score=125;
  game.pause();
  const ids=()=>[game.boss,...game.bossQueue].map(b=>[b.id,b.wave,b.hp,b.z,b.attack]);
  const before=ids(),enemies=JSON.stringify(game.enemies);
  for(const style of ['guardians','classic']){
    game.setEnemyStyle(style);
    assert.deepEqual(ids(),before);
    assert.equal(game.mode,'paused');
    assert.equal(game.score,125);
    assert.equal(JSON.stringify(game.enemies),enemies);
    for(const b of [game.boss,...game.bossQueue]){
      const def=bossForWave(b.wave,style);
      assert.equal(b.name,def.name);
      assert.equal(b.voice,def.voice);
    }
  }
});

test('worker arms are closed surfaces with five independently animated fingers per hand',()=>{
  for(const small of [true,false]){
    const asset=makeWorker(small);
    const mesh=asset.scene.getObjectByName('RoadWorker05');
    if(small)assert.ok(mesh.geometry.index.count/3<5000);
    const {skinIndex,skinWeight}=mesh.geometry.attributes;
    const bound=new Set();
    for(let i=0;i<skinIndex.count;i++){
      if(skinWeight.getX(i)>.01)bound.add(skinIndex.getX(i));
      if(skinWeight.getY(i)>.01)bound.add(skinIndex.getY(i));
    }
    for(const side of [-1,1]){
      const hand=side<0?'RightHand':'LeftHand';
      for(const digit of ['Index','Middle','Ring','Little','Thumb']){
        let parent=mesh.skeleton.getBoneByName(hand);
        for(const joint of ['Base','Middle','Tip']){
          const name=hand+digit+joint;
          const bone=mesh.skeleton.getBoneByName(name);
          assert.equal(bone.parent,parent,name);
          assert.ok(bound.has(mesh.skeleton.bones.indexOf(bone)),name);
          for(const clip of asset.animations){
            const track=clip.tracks.find(track=>track.name===name+'.quaternion');
            assert.ok(track?.values.some((v,i)=>Math.abs(v-track.values[i%4])>.001),clip.name+' '+name);
          }
          parent=bone;
        }
      }
      sculptArm({small,polygons(vertices,faces){
        // A closed arm has two oppositely oriented faces at each edge,
        // including both sides of each web and the socket of the thumb.
        const edges=new Set(),n=vertices.length;
        for(const face of faces)for(const [i,a] of face.entries()){
          const b=face[(i+1)%face.length],key=a*n+b;
          assert.ok(!edges.has(key));
          edges.add(key);
        }
        for(const key of edges)assert.ok(edges.has((key%n)*n+Math.floor(key/n)));
        assert.equal(n-edges.size/2+faces.length,2);
      }},side,()=>0xbcb069);
    }
  }
});

test('worker jaw moves the lower teeth inside the mouth without pulling the upper row',()=>{
  for(const small of [true,false]){
    const mesh=makeWorker(small).scene.getObjectByName('RoadWorker05');
    const g=mesh.geometry,{position,skinWeight,skinIndex}=g.attributes;
    const jaw=mesh.skeleton.getBoneByName('Jaw'),index=mesh.skeleton.bones.indexOf(jaw);
    const lower=[],upper=[];
    for(let i=0;i<position.count;i++){
      const weight=skinWeight.getX(i)+skinWeight.getY(i);
      if(Math.abs(weight-1)>1e-5)assert.fail('Unbound vertex '+i);
      if(Math.abs(position.getX(i))>4||position.getZ(i)<42)continue;
      const y=position.getY(i);
      if(y>148&&y<152&&skinIndex.getX(i)===index)lower.push(i);
      if(y>155&&y<158&&skinIndex.getX(i)===mesh.skeleton.bones.indexOf(jaw.parent))upper.push(i);
    }
    assert.ok(lower.length&&upper.length);
    jaw.rotation.x=.14;
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    const dy=i=>position.getY(i)-mesh.getVertexPosition(i,new T.Vector3()).y;
    assert.ok(lower.every(i=>dy(i)>1.8));
    assert.ok(upper.every(i=>Math.abs(dy(i))<.001));
    assert.ok(g.index.array.every(i=>i<position.count));
    if(position.count>=65536)assert.ok(g.index.array.some(i=>i>=65536));
  }
});

test('worker 05 keeps its glowing eyes and shamble in both levels of detail',()=>{
  let detailed;
  for(const small of [false,true]){
    const asset=makeWorker(small);
    const mesh=asset.scene.getObjectByName('RoadWorker05');
    const g=mesh.geometry;
    assert.ok(mesh.isSkinnedMesh);
    assert.ok(g.attributes.spark.array.some(x=>x>1));
    for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
    if(!small)detailed=g.index.count;
    else assert.ok(g.index.count<detailed/3);
    const rig=createRig(asset,new T.Scene(),2.1);
    const wrist=rig.model.getObjectByName('RightHand');
    for(const mode of ['Idle','Walk','Run','Attack']){
      assert.ok(rig.actions.has(mode));
      rig.play(mode);
      rig.update(.21);
      const initial=wrist.getWorldPosition(new T.Vector3());
      rig.update(.35);
      assert.ok(wrist.getWorldPosition(new T.Vector3()).distanceTo(initial)>.005,mode);
    }
  }
});

test('guardian switch reuses the squad, retires previous batches and restores the original zombies',async t=>{
  const fetchBlob=globalThis.fetch;
  useGlobals(t,{
    self:globalThis,createImageBitmap:async()=>({width:1,height:1,close(){}}),
    requestAnimationFrame:cb=>setImmediate(cb),
    fetch:async(url,...args)=>String(url).startsWith('file:')?new Response(readFileSync(new URL(url))):fetchBlob(url,...args)
  });
  const scene=new T.Scene(),stage=new CharacterStage(scene,()=>{},true);
  await stage.ready;
  const survivor=stage.library.crowds.survivor;
  assert.equal(stage.kind({kind:'brute',wave:7}),'zombie-heavy');
  assert.equal(stage.kind({kind:'runner',wave:7}),'zombie-maimed');
  const firstRig=stage.rig(BOSSES[0]),oldGroup=stage.batches.zombie.group;
  await stage.switchStyle('guardians');
  assert.equal(firstRig.group.parent,null);
  assert.equal(oldGroup.parent,null);
  assert.equal(stage.library.crowds.survivor,survivor);
  let bytes=0;
  const textures=new Set();
  for(const [i,b] of GUARDIANS.entries()){
    assert.equal(stage.kind({wave:i+1}),b.model);
    const rig=stage.rig(b),hand=rig.model.getObjectByName('LeftHand');
    assert.ok(hand.isBone);
    assert.ok(rig.actions.has('Death'));
    rig.play('Attack',true);
    rig.update(.01);
    const position=hand.getWorldPosition(new T.Vector3());
    rig.update(.38);
    assert.ok(hand.getWorldPosition(new T.Vector3()).y>position.y+1);
    const crowd=stage.library.crowds[b.model];
    assert.equal(crowd.parts.length,1);
    const part=crowd.parts[0];
    assert.ok(part.geometry.index.count<7500);
    for(const tex of [part.positionTexture,part.normalTexture]){
      assert.ok(tex.image.data.every(v=>(v&0x7c00)!==0x7c00));
      if(!textures.has(tex))bytes+=tex.image.data.byteLength;
      textures.add(tex);
    }
  }
  assert.equal(textures.size,24);
  assert.ok(bytes<12_000_000);
  await stage.switchStyle('classic');
  const library=stage.library;
  assert.equal(library.assets.zombie,library.assets.overalls);
  assert.equal(library.assets['zombie-maimed'],library.assets.runner);
  for(const name of ['zombie','zombie-maimed','zombie-heavy']){
    assert.ok(!library.assets[name].scene.getObjectByName('RoadWorker05'));
  }
  assert.equal(stage.library.assets['zombie-heavy'],stage.library.assets.bloater);
  assert.equal(stage.library.crowds.survivor,survivor);
  assert.equal(stage.kind({kind:'normal',id:1,wave:4}),'zombie');
  assert.equal(stage.rig(BOSSES[0]).placeholder,false);
  assert.equal(stage.batches[GUARDIANS[0].model],undefined);
});

test('forest and jungle crowd variants can share pose data with independent colours',async()=>{
  const {makeCreature}=await import('../dist/creatures.js');
  const variants=id=>GUARDIANS.filter(g=>g.biome===id).map(g=>makeCreature(g,true));
  const forest=variants('forest'),jungle=variants('jungle');
  for(const [tier,actor] of forest.entries()){
    const source=jungle[tier];
    const a=actor.scene.children[0].geometry,b=source.scene.children[0].geometry;
    assert.deepEqual(a.index.array,b.index.array);
    for(const k of ['position','skinIndex','skinWeight','normal','spark']){
      assert.deepEqual(a.attributes[k].array,b.attributes[k].array);
    }
    assert.notDeepEqual(a.attributes.color.array,b.attributes.color.array);
    for(const clip of actor.animations.filter(c=>['Idle','Run','Walk'].includes(c.name))){
      const match=source.animations.find(c=>c.name===clip.name);
      assert.equal(clip.duration,match.duration);
      assert.deepEqual(clip.tracks,match.tracks);
    }
  }
});
