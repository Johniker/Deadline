import test from 'node:test';
import {WEAPONS} from '../dist/core.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeShot,makeDrum,makeShuffle,SHOT_SPECS} from '../dist/sound-design.js';
import {crowdProfile,CROWD_BANK,makeCrowdBed} from '../dist/crowd-audio.js';
import {musicMix,MUSIC_TRACKS,musicIntensity,musicTempo,AUDIO_DEFAULTS} from '../dist/music.js';
const metrics=data=>{let peak=0,sum=0,energy=0;for(const value of data){assert.ok(Number.isFinite(value));peak=Math.max(peak,Math.abs(value));sum+=value;energy+=value*value;}return{peak,mean:sum/data.length,rms:Math.sqrt(energy/data.length)};};
const hash=data=>createHash('sha256').update(new Uint8Array(data.buffer)).digest('hex');
test('all weapon shots are distinct, finite, short and smoothly tapered below clipping',()=>{
  const hashes=new Set();for(const kind of Object.keys(SHOT_SPECS)){const data=makeShot(kind),m=metrics(data);hashes.add(hash(data));assert.ok(data.length/44100>=.07&&data.length/44100<=.4);assert.ok(m.peak>.5&&m.peak<.77);assert.ok(m.rms>.025&&m.rms<.3);assert.ok(Math.abs(m.mean)<.006);assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)),0);}assert.deepEqual(Object.keys(SHOT_SPECS),WEAPONS.map(w=>w.profile.kind));assert.equal(hashes.size,WEAPONS.length);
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
test('recorded action music increases pace and bandwidth gently while pause reduces its level',()=>{const calm=musicMix('game',0),fast=musicMix('game',1);assert.ok(fast.rate>calm.rate&&fast.rate<=1.06);assert.ok(fast.cutoff>calm.cutoff);assert.ok(musicMix('game',1,'paused').gain<fast.gain*.3);assert.equal(musicTempo('menu',1),121);assert.equal(musicTempo('game',0),144);assert.equal(musicTempo('game',99),musicTempo('game',1));assert.notEqual(MUSIC_TRACKS.game.file,MUSIC_TRACKS.menu.file);});

test('the crowd sound grows with proximity and density, with no voices in empty, paused or distant scenes',()=>{assert.equal(crowdProfile([]).level,0);assert.equal(crowdProfile([{x:0,z:-100}]).level,0);const far=crowdProfile([{x:0,z:-40}]),near=crowdProfile([{x:0,z:-5}]),dense=crowdProfile(Array.from({length:30},()=>({x:1,z:-5})));assert.ok(far.level<near.level&&near.level<dense.level);assert.ok(dense.level<=1);assert.equal(crowdProfile([{x:0,z:0}],'paused').level,0);assert.equal(crowdProfile([{x:0,z:0,dead:true}]).level,0);assert.equal(CROWD_BANK.length,4);});
test('a blocked horde still has a voice presence but does not produce walking steps',()=>{const p=crowdProfile([{x:-2,z:-10,blocked:true},{x:2,z:-12,blocked:true}]);assert.ok(p.level>0);assert.equal(p.moving,0);assert.ok(Math.abs(p.pan)<=.3);});
test('crowd footsteps have quiet finite tails and three different scuffs',()=>{const hashes=new Set();for(let i=0;i<3;i++){const data=makeShuffle(i),m=metrics(data);hashes.add(hash(data));assert.ok(m.peak<=.651);assert.ok(m.rms>.025&&m.rms<.3);assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)),0);}assert.equal(hashes.size,3);});

test('a moving queue still contributes footsteps even when its natural speed is constrained',()=>{const p=crowdProfile([{x:0,z:-5,blocked:true,motionSpeed:.8}]);assert.equal(p.moving,1);});
test('layered crowd bed is stereo, bounded, and has no long silent holes',()=>{const rate=22050,data=new Float32Array(rate*2);for(let i=0;i<data.length;i++)data[i]=Math.sin(i*2*Math.PI*180/rate)*.2*Math.sin(Math.PI*i/data.length);const buffer={sampleRate:rate,duration:2,getChannelData:()=>data},bed=makeCrowdBed([buffer]);assert.ok(bed.clips>0);assert.equal(bed.channels.length,2);for(const channel of bed.channels){assert.equal(channel.length,16*rate);assert.ok(metrics(channel).peak<=.751);for(let i=0;i<channel.length-rate;i+=rate)assert.ok(metrics(channel.subarray(i,i+rate)).rms>.015);}assert.notEqual(hash(bed.channels[0]),hash(bed.channels[1]));});
