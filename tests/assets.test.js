import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BOSSES} from '../dist/bosses.js';
import {biomeForWave,BIOMES} from '../dist/biomes.js';
import {VOICE_BANK} from '../dist/audio.js';
import {createHash} from 'node:crypto';
const asset=name=>fs.readFileSync(new URL('../dist/assets/'+name,import.meta.url));
test('all eight boss files contain embedded PBR textures and functioning rig/clip references',()=>{
  for(const boss of BOSSES){const b=asset('models/'+boss.model+'.glb');assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.ok(j.skins[0].joints.length>=40);for(const name of ['Zombie Idle','Zombie Attack','Zombie Shamble'])assert.ok(j.animations.some(a=>a.name===name));assert.ok(j.images.length>=1);assert.ok(j.images.every(i=>i.bufferView!==undefined));assert.ok(j.buffers.every(b=>!b.uri));for(const animation of j.animations)for(const ch of animation.channels){assert.ok(j.nodes[ch.target.node]);const sampler=animation.samplers[ch.sampler];assert.ok(j.accessors[sampler.input].count>=2);assert.ok(j.accessors[sampler.output].count>=2);}}
});
test('recorded boss voices have independent roar/attack clips, provenance and bounded PCM signals',()=>{
  const hashes=new Set(),sources=JSON.parse(asset('sfx/sources.json')),files=new Set(VOICE_BANK.flatMap(b=>Object.values(b)));assert.equal(files.size,17);assert.equal(sources.length,17);
  for(const name of files){const b=asset('sfx/'+name),source=sources.find(s=>s.file===name);assert.ok(source);assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://opengameart.org/'));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(24),22050);assert.equal(b.readUInt16LE(34),16);assert.equal(b.readUInt32LE(40),b.length-44);let energy=0,peak=0;for(let p=44;p<b.length;p+=2){const n=b.readInt16LE(p)/32768;energy+=n*n;peak=Math.max(peak,Math.abs(n));}assert.ok(energy/(b.length/2)>.001);assert.ok(peak<.95);if(/^boss-\d/.test(name))hashes.add(createHash('sha256').update(b).digest('hex'));}assert.equal(hashes.size,8);
});

test('crowd moans are three distinct recorded CC0 voices with provenance and bounded signals',()=>{const sources=JSON.parse(asset('sfx/crowd-sources.json')),hashes=new Set();assert.equal(sources.length,4);for(const source of sources){assert.ok(['EmoPreben','Darsycho'].includes(source.author));assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://opengameart.org/content/'));const b=asset('sfx/'+source.file);if(source.file.endsWith('.ogg')){assert.equal(b.toString('ascii',0,4),'OggS');assert.ok(b.length>100000);continue;}assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(24),22050);let peak=0;for(let i=44;i<b.length;i+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(i)/32768));assert.ok(peak>.45&&peak<=.601);assert.equal(b.readInt16LE(44),0);assert.equal(b.readInt16LE(b.length-2),0);hashes.add(createHash('sha256').update(b).digest('hex'));}assert.equal(hashes.size,3);});

test('both full music tracks retain their MP3 metadata and documented CC0 sources',()=>{const sources=JSON.parse(asset('music/sources.json'));assert.equal(sources.length,2);for(const source of sources){const b=asset('music/'+source.file);assert.equal(source.license,'CC0 1.0');assert.ok(source.author);assert.ok(source.source.startsWith('https://opengameart.org/'));assert.ok(b.length>1000000);assert.equal(b.toString('ascii',0,3),'ID3');}});

test('locations last three waves each and cycle through city, desert, snow and jungle',()=>{assert.equal(new Set(BIOMES.map(b=>b.id)).size,4);for(let wave=1;wave<=24;wave++)assert.equal(biomeForWave(wave).id,['city','desert','snow','jungle'][Math.floor((wave-1)/3)%4]);assert.equal(biomeForWave(0).id,'city');});

test('all three nature models are local GLBs with embedded PBR textures and CC0 provenance',()=>{const sources=JSON.parse(asset('models/nature-sources.json'));assert.equal(sources.length,3);for(const source of sources){const b=asset('models/'+source.file),j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(source.license,'CC0 1.0');assert.ok(source.source.startsWith('https://mint.gg/free-3d-models/'));assert.ok(j.images.length>=3);assert.ok(j.images.every(i=>i.bufferView!==undefined));assert.ok(!j.extensionsRequired?.includes('KHR_draco_mesh_compression'));assert.equal(b.readUInt32LE(8),b.length);}});
