import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeShot,makeDrum,SHOT_SPECS} from '../dist/sound-design.js';
import {musicStep,musicIntensity,musicTempo,AUDIO_DEFAULTS} from '../dist/music.js';
const metrics=data=>{let peak=0,sum=0,energy=0;for(const value of data){assert.ok(Number.isFinite(value));peak=Math.max(peak,Math.abs(value));sum+=value;energy+=value*value;}return{peak,mean:sum/data.length,rms:Math.sqrt(energy/data.length)};};
const hash=data=>createHash('sha256').update(new Uint8Array(data.buffer)).digest('hex');
test('all weapon shots are distinct, finite, short and smoothly tapered below clipping',()=>{
  const hashes=new Set();for(const kind of Object.keys(SHOT_SPECS)){const data=makeShot(kind),m=metrics(data);hashes.add(hash(data));assert.ok(data.length/44100>=.07&&data.length/44100<=.4);assert.ok(m.peak>.5&&m.peak<.77);assert.ok(m.rms>.025&&m.rms<.3);assert.ok(Math.abs(m.mean)<.006);assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)),0);}assert.equal(hashes.size,4);
});
test('each weapon has three repeatable variations without changing its duration',()=>{
  for(const kind of Object.keys(SHOT_SPECS)){const variants=[0,1,2].map(n=>makeShot(kind,n));assert.equal(new Set(variants.map(hash)).size,3);assert.ok(variants.every(d=>d.length===variants[0].length));assert.equal(hash(makeShot(kind,1)),hash(variants[1]));}
});
test('a fast volley stream has bounded level and is independent of soldier count',()=>{
  const seconds=5,rate=22050;for(const kind of Object.keys(SHOT_SPECS)){const mix=new Float32Array(seconds*rate),shot=makeShot(kind,0,rate);for(let t=0;t<seconds;t+=.25)for(let i=0;i<shot.length&&Math.round(t*rate)+i<mix.length;i++)mix[Math.round(t*rate)+i]+=shot[i]*SHOT_SPECS[kind].gain*AUDIO_DEFAULTS.effects*.65;const m=metrics(mix);assert.ok(m.peak<.2);assert.ok(m.rms>.003&&m.rms<.06,kind+JSON.stringify(m));}
});
test('percussion samples have no DC, full-scale peaks or abrupt final edges',()=>{
  for(const kind of ['kick','snare','hat','rim']){const data=makeDrum(kind),m=metrics(data);assert.ok(m.peak<=.701);assert.ok(Math.abs(m.mean)<.006);assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)),0);}
});
test('music gets more energetic with fire-rate upgrades and boss pressure',()=>{
  const opening=musicIntensity(),mid=musicIntensity({baseInterval:.65,interval:.65,wave:4}),fast=musicIntensity({baseInterval:.36,interval:.252,wave:7});assert.ok(opening<mid&&mid<fast);assert.ok(musicIntensity({baseInterval:.36,interval:.666,wave:7})>mid);assert.ok(musicIntensity({boss:true})>opening);assert.ok(musicIntensity({baseInterval:0,interval:0,wave:100,boss:true})<=1);
});
test('menu tempo is calm and battle tempo remains in a bounded musical range',()=>{
  assert.equal(musicTempo('menu',1),84);assert.ok(musicTempo('game',0)>84);assert.equal(musicTempo('game',1),126);assert.equal(musicTempo('game',99),126);assert.equal(musicTempo('game',-5),100);
});
test('higher intensity adds rhythmic detail without changing the melody pitches',()=>{
  const bars=(scene,intensity)=>Array.from({length:128},(_,step)=>musicStep(scene,step,intensity)).flat(),slow=bars('game',0),fast=bars('game',1),melody=list=>list.filter(e=>e.instrument==='pluck').map(e=>e.note);assert.deepEqual(melody(slow),melody(fast));assert.ok(fast.filter(e=>e.instrument==='hat').length>slow.filter(e=>e.instrument==='hat').length);assert.ok(fast.filter(e=>e.instrument==='kick').length>slow.filter(e=>e.instrument==='kick').length);assert.notDeepEqual(melody(bars('menu',0)),melody(slow));
});
test('the eight-bar arrangement loops exactly and contains varied, valid notes',()=>{
  const signatures=new Set();for(const scene of ['menu','game'])for(let step=0;step<128;step++){const events=musicStep(scene,step,.5);assert.deepEqual(events,musicStep(scene,step+128,.5));for(const e of events){assert.ok(e.gain>0&&e.gain<.3);assert.ok(e.beats>0);if(['pad','bass','pluck'].includes(e.instrument))assert.ok(Number.isInteger(e.note)&&e.note>=31&&e.note<=74);}if(step%16===2)signatures.add(JSON.stringify(events));}assert.ok(signatures.size>=4);
});
