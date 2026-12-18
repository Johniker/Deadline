import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BOSSES} from '../dist/bosses.js';
import {biomeForWave,BIOMES} from '../dist/biomes.js';
import {VOICE_BANK} from '../dist/audio.js';
import {createHash} from 'node:crypto';
const asset=name=>fs.readFileSync(new URL('../dist/assets/'+name,import.meta.url));
test('the checkpoint sound uses one small local MP3 with source credits',()=>{
  const file=asset('sfx/medal.mp3');
  assert.ok(file.length>10000&&file.length<40000);
  assert.ok(file.toString('ascii',0,3)==='ID3'||(file.readUInt16BE(0)&0xffe0)===0xffe0);
  assert.match(asset('sfx/CREDITS.md').toString(),/VSCO 2 Community Edition/);
});

test('all eight boss files contain embedded PBR textures and functioning rig/clip references',()=>{
  for(const boss of BOSSES){const b=asset('models/'+boss.model+'.glb');assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.ok(j.skins[0].joints.length>=40);for(const name of ['Zombie Idle','Zombie Attack','Zombie Shamble'])assert.ok(j.animations.some(a=>a.name===name));assert.ok(j.images.length>=1);assert.ok(j.images.every(i=>i.bufferView!==undefined));assert.ok(j.buffers.every(b=>!b.uri));for(const animation of j.animations)for(const ch of animation.channels){assert.ok(j.nodes[ch.target.node]);const sampler=animation.samplers[ch.sampler];assert.ok(j.accessors[sampler.input].count>=2);assert.ok(j.accessors[sampler.output].count>=2);}}
});
test('recorded boss voices have independent roar/attack clips, provenance and bounded PCM signals',()=>{
  const hashes=new Set(),sources=JSON.parse(asset('sfx/sources.json')),files=new Set(VOICE_BANK.flatMap(b=>Object.values(b)));assert.equal(files.size,17);assert.equal(sources.length,17);
  for(const name of files){const b=asset('sfx/'+name),source=sources.find(s=>s.file===name);assert.ok(source);assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://opengameart.org/'));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),22050);assert.equal(b.readUInt16LE(34),16);assert.equal(b.readUInt32LE(40),b.length-44);let energy=0,peak=0;for(let p=44;p<b.length;p+=2){const n=b.readInt16LE(p)/32768;energy+=n*n;peak=Math.max(peak,Math.abs(n));}assert.ok(energy/(b.length/2)>.001);assert.ok(peak<.95);if(/^boss-\d/.test(name))hashes.add(createHash('sha256').update(b).digest('hex'));}assert.equal(hashes.size,8);
});

test('crowd moans are three distinct recorded CC0 voices with provenance and bounded signals',()=>{const sources=JSON.parse(asset('sfx/crowd-sources.json')),hashes=new Set();assert.equal(sources.length,4);for(const source of sources){assert.ok(['EmoPreben','Darsycho'].includes(source.author));assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://opengameart.org/content/'));const b=asset('sfx/'+source.file);if(source.file.endsWith('.ogg')){assert.equal(b.toString('ascii',0,4),'OggS');assert.ok(b.length>100000);continue;}assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(24),22050);let peak=0;for(let i=44;i<b.length;i+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(i)/32768));assert.ok(peak>.45&&peak<=.601);assert.equal(b.readInt16LE(44),0);assert.equal(b.readInt16LE(b.length-2),0);hashes.add(createHash('sha256').update(b).digest('hex'));}assert.equal(hashes.size,3);});

test('soundtrack metadata covers the CC0 menu and rhythm source and all three soundtracks',()=>{
  const sources=JSON.parse(asset('music/sources.json'));
  assert.equal(sources.length,18);
  assert.equal(sources.filter(s=>s.license==='CC0 1.0').length,7);
  const hashes=new Set();
  for(const source of sources){
    const b=asset('music/'+source.file);
    assert.ok(source.author);
    if(source.license==='CC0 1.0')assert.ok(source.source.startsWith('https://opengameart.org/'));
    else {assert.equal(source.author,'DeadLane');assert.equal(source.source,source.file.startsWith('dusk-')?'tools/dusk.py':'tools/remix.py');}
    if(source.file.startsWith('rush-')){
      assert.equal(source.license,'CC0 1.0');
      assert.ok(source.original.endsWith('.mp3')||source.original.endsWith('.ogg'));
      assert.ok(source.sourceBpm>0&&source.bpm===110);
      assert.ok(source.bars===48&&b.length<1800000);
      assert.ok(b.includes(Buffer.from(source.title))&&b.includes(Buffer.from(source.author)));
    }
    assert.ok(b.length>1000000);
    assert.equal(b.toString('ascii',0,3),'ID3');
    const digest=createHash('sha256').update(b).digest('hex');
    if(source.file==='the-rush-classic.mp3')assert.equal(digest,source.sha256);
    hashes.add(digest);
  }
  assert.equal(hashes.size,sources.length);
  assert.match(sources.find(s=>s.file==='the-rush.mp3').sha256,/^[a-f0-9]{64}$/);
});

test('locations last three waves each and cycle through city, desert, snow, jungle and dark forest',()=>{assert.equal(new Set(BIOMES.map(b=>b.id)).size,5);for(let wave=1;wave<=30;wave++)assert.equal(biomeForWave(wave).id,['city','desert','snow','jungle','forest'][Math.floor((wave-1)/3)%5]);assert.equal(biomeForWave(0).id,'city');});

test('all three nature models are local GLBs with embedded PBR textures and CC0 provenance',()=>{const sources=JSON.parse(asset('models/nature-sources.json'));assert.equal(sources.length,3);for(const source of sources){const b=asset('models/'+source.file),j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://mint.gg/free-3d-models/'));assert.ok(j.images.length>=3);assert.ok(j.images.every(i=>i.bufferView!==undefined));assert.ok(!j.extensionsRequired?.includes('KHR_draco_mesh_compression'));assert.equal(b.readUInt32LE(8),b.length);}});

test('every classic boss has a bounded animated WebP loop independent of WebGL',()=>{
  for(const {model} of BOSSES){
    const data=asset('dance/'+model+'.webp');
    assert.equal(data.toString('ascii',8,12),'WEBP');
    assert.ok(data.includes(Buffer.from('ANIM')));
    assert.equal(data.toString('latin1').split('ANMF').length-1,48);
    assert.ok(data.length<320000);
  }
});
