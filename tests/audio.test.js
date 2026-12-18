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
test('recorded action music increases pace and bandwidth gently while pause reduces its level',()=>{const calm=musicMix('game',0),fast=musicMix('game',1);assert.ok(fast.rate>calm.rate&&fast.rate<=1.06);assert.ok(fast.cutoff>calm.cutoff);assert.ok(musicMix('game',1,'paused').gain<fast.gain*.3);assert.equal(musicTempo('menu',1),121);assert.equal(musicTempo('game',0),110);assert.equal(musicTempo('game',99),musicTempo('game',1));assert.notEqual(MUSIC_TRACKS.game.file,MUSIC_TRACKS.menu.file);});

test('the crowd sound grows with proximity and density, with no voices in empty, paused or distant scenes',()=>{assert.equal(crowdProfile([]).level,0);assert.equal(crowdProfile([{x:0,z:-100}]).level,0);const far=crowdProfile([{x:0,z:-40}]),near=crowdProfile([{x:0,z:-5}]),dense=crowdProfile(Array.from({length:30},()=>({x:1,z:-5})));assert.ok(far.level<near.level&&near.level<dense.level);assert.ok(dense.level<=1);assert.equal(crowdProfile([{x:0,z:0}],'paused').level,0);assert.equal(crowdProfile([{x:0,z:0,dead:true}]).level,0);assert.equal(CROWD_BANK.length,4);});
test('a blocked horde still has a voice presence but does not produce walking steps',()=>{const p=crowdProfile([{x:-2,z:-10,blocked:true},{x:2,z:-12,blocked:true}]);assert.ok(p.level>0);assert.equal(p.moving,0);assert.ok(Math.abs(p.pan)<=.3);});
test('crowd footsteps have quiet finite tails and three different scuffs',()=>{const hashes=new Set();for(let i=0;i<3;i++){const data=makeShuffle(i),m=metrics(data);hashes.add(hash(data));assert.ok(m.peak<=.651);assert.ok(m.rms>.025&&m.rms<.3);assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)),0);}assert.equal(hashes.size,3);});

test('a moving queue still contributes footsteps even when its natural speed is constrained',()=>{const p=crowdProfile([{x:0,z:-5,blocked:true,motionSpeed:.8}]);assert.equal(p.moving,1);});
test('layered crowd bed is stereo, bounded, and has no long silent holes',()=>{const rate=22050,data=new Float32Array(rate*2);for(let i=0;i<data.length;i++)data[i]=Math.sin(i*2*Math.PI*180/rate)*.2*Math.sin(Math.PI*i/data.length);const buffer={sampleRate:rate,duration:2,getChannelData:()=>data},bed=makeCrowdBed([buffer]);assert.ok(bed.clips>0);assert.equal(bed.channels.length,2);for(const channel of bed.channels){assert.equal(channel.length,16*rate);assert.ok(metrics(channel).peak<=.751);for(let i=0;i<channel.length-rate;i+=rate)assert.ok(metrics(channel.subarray(i,i+rate)).rms>.015);}assert.notEqual(hash(bed.channels[0]),hash(bed.channels[1]));});

import {AdaptiveMusic,backingFor,musicForState,musicURL,REGION_FADE_SECONDS} from '../dist/music.js';
import {readFileSync} from 'node:fs';
test('the five regions use distinct loopable scores and keep the menu separate',()=>{
  const keys=['game','desert','snow','jungle','forest'];
  const files=new Set();
  for(let wave=1;wave<=30;wave++){
    const expected=keys[Math.floor((wave-1)/3)%5];
    for(const mode of ['playing','paused'])assert.equal(musicForState({mode,wave,soundtrack:'original'}),expected);
    assert.ok(musicTempo(expected,1)>musicTempo(expected,0));
    const {file}=MUSIC_TRACKS[expected];
    if(!files.has(file)){
      const mp3=readFileSync(new URL('../dist/assets/music/'+file,import.meta.url));
      assert.ok(mp3.length>500000);
      assert.equal(mp3.toString('ascii',0,3),'ID3');
      files.add(file);
    }
  }
  assert.equal(files.size,5);
  assert.equal(musicForState({mode:'lost',wave:13}),'menu');
});
test('all region stems share the clock, loop length and source metadata',()=>{
  const sources=JSON.parse(readFileSync(new URL('../dist/assets/music/sources.json',import.meta.url),'utf8'));
  for(const [scene,track] of Object.entries(MUSIC_TRACKS)){
    const source=sources.find(m=>m.file===track.file);
    assert.equal(track.title,source.title);
    assert.equal(track.author,source.author);
    assert.equal(new URL(musicURL(scene)).searchParams.get('v'),track.version);
    if(scene==='menu')continue;
    if(scene==='classic'){
      assert.equal(track.bpm,110);
      assert.equal(source.bpm,track.bpm);
      continue;
    }
    assert.equal(source.bars,48);
    assert.equal(track.bpm,source.bpm);
    for(const i of [0,.5,1])assert.equal(musicTempo(scene,i),musicTempo('backing',i));
  }
});

async function playerFixture(t,menuStart=false){
  t.mock.method(globalThis,'fetch',async()=>({ok:true,blob:async()=>new Blob(['instrument'],{type:'audio/mpeg'})}));
  const original=globalThis.Audio;
  globalThis.Audio=class{
    paused=true;readyState=0;currentTime=0;playbackRate=1;plays=0;
    async play(){this.plays++;this.paused=false;}
    pause(){this.paused=true;}
    addEventListener(){} removeAttribute(){} load(){}
  };
  const param=()=>({value:0,setTargetAtTime(v){this.value=v;}});
  const node=()=>({connect(){},disconnect(){},gain:param(),frequency:param()});
  const ctx={state:'running',currentTime:0,createGain:node,createBiquadFilter:node,createMediaElementSource:node};
  const music=new AdaptiveMusic(ctx,node());
  t.after(()=>{music.dispose();if(original)globalThis.Audio=original;else delete globalThis.Audio;});
  function tick(seconds){ctx.currentTime+=seconds;music.tick();}
  const at=name=>music.tracks.get(name);
  assert.ok([...music.tracks.values()].every(t=>t.media.preload==='none'&&t.media.paused));
  function enter(wave,soundtrack='original'){
    const state={mode:'playing',wave,journey:true,soundtrack};
    music.setState(state);
    return at(musicForState(state));
  }
  if(menuStart){
    music.setState({mode:'menu'});
    at('menu').media.readyState=4;
    tick(0);tick(.08);
    return {music,enter,at,tick};
  }
  const city=enter(3);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(city.media.src,/^blob:/);
  assert.equal(fetch.mock.callCount(),2);
  assert.deepEqual([...music.tracks.keys()],['game','backing']);
  const base=at('backing');
  city.media.readyState=base.media.readyState=4;
  tick(0);tick(.5);
  assert.ok(city.level>0&&base.level>0);
  return {music,city,base,tick,enter,at};
}

test('late stems join the existing beat and crossfade for two bars at constant power through all five gates',async t=>{
  const {music,city,base,tick,enter}=await playerFixture(t);
  const gain=base.level;
  let previous=city;
  for(const wave of [4,7,10,13,16]){
    // Allow HTMLMediaElement.play() promises from the previous world to settle.
    await new Promise(resolve=>setImmediate(resolve));
    const next=enter(wave);
    await new Promise(resolve=>setImmediate(resolve));
    next.media.readyState=1;
    previous.media.currentTime=base.media.currentTime=wave+9.13;
    tick(2);
    assert.equal(previous.level,gain);
    assert.equal(next.level,0);
    next.media.readyState=4;
    tick(.01);
    assert.equal(next.media.currentTime,base.media.currentTime);
    next.media.seeking=true;
    tick(.08);
    assert.equal(previous.level,gain);
    next.media.seeking=false;
    tick(.08);
    const duration=REGION_FADE_SECONDS/base.media.playbackRate;
    assert.ok(duration>=4&&duration<4.4);
    for(let n=1;n<=20;n++){
      tick(duration/20);
      assert.equal(base.level,gain);
      assert.ok(Math.abs((next.level**2+previous.level**2)/gain**2-1)<.001);
      if(n===10)assert.ok(Math.abs(next.level-previous.level)<.001);
    }
    tick(.02);tick(.31);
    assert.equal(previous.media.paused,true);
    assert.equal(next.level,gain);
    assert.equal(music.diagnostics.tracks,2);
    previous=next;
  }
  assert.equal(base.media.plays,1);
});

test('starting the city during the menu fade produces real gain even if decoding is delayed',async t=>{
  const {music,enter,at,tick}=await playerFixture(t,true);
  const city=enter(1,'classic');
  tick(.08); // the menu fade ticks before the city MP3 finishes loading
  assert.equal(city.power,0);
  await new Promise(resolve=>setImmediate(resolve));
  tick(.3);
  assert.ok(at('menu').bus.gain.value>0);
  city.media.readyState=4;
  tick(.08);tick(.4);
  assert.ok(at('menu').bus.gain.value>0&&city.bus.gain.value>0);
  tick(.6);tick(.35);
  assert.equal(music.audible,'classic');
  assert.equal(city.bus.gain.value,MUSIC_TRACKS.classic.gain);
  assert.equal(at('menu').media.paused,true);
});

test('The Rush hands off on the bar grid to a single full mix for each world',async t=>{
  for(const wave of [1,2,3,16])assert.equal(musicForState({mode:'playing',wave}),'classic');
  assert.equal(backingFor('classic'),null);
  const {music,base,tick,enter,at}=await playerFixture(t);
  const rush=enter(1,'classic');
  await new Promise(resolve=>setImmediate(resolve));
  rush.media.readyState=4;
  tick(0);tick(3);tick(.4);
  assert.ok(rush.level>0&&base.media.paused);
  assert.equal(music.diagnostics.tracks,1);
  let previous=rush;
  for(const [wave,name] of [[4,'rush-desert'],[7,'rush-snow'],[10,'rush-jungle'],[13,'rush-forest'],[16,'classic']]){
    assert.equal(musicForState({mode:'playing',wave}),name);
    assert.equal(backingFor(name),null);
    previous.media.currentTime=60/110*10.5;
    assert.ok(Math.abs(music.beat.phase-.5)<1e-6);
    const next=enter(wave,'classic');
    await new Promise(resolve=>setImmediate(resolve));
    next.media.readyState=1;
    tick(2);
    assert.ok(previous.level>0&&next.level===0);
    next.media.readyState=4;
    tick(.08);tick(.08);
    assert.ok(Math.abs(next.media.currentTime-60/110*2.5)<1e-6);
    tick(2);
    assert.ok(previous.level>0&&next.level>0);
    assert.equal(music.diagnostics.tracks,2);
    tick(3);tick(.4);
    assert.ok(previous.media.paused&&next.level>0);
    assert.equal(music.diagnostics.tracks,1);
    assert.equal(at('dusk-backing'),undefined);
    previous=next;
  }
});

test('Dusk uses all five region arrangements and keeps the existing menu',()=>{
  assert.equal(musicForState({mode:'menu',soundtrack:'dusk'}),'menu');
  assert.equal(musicForState({mode:'playing',soundtrack:'unknown'}),'classic');
  for(let wave=1;wave<=30;wave++){
    const normal=musicForState({mode:'playing',wave,soundtrack:'original'});
    const dusk=musicForState({mode:'paused',wave,soundtrack:'dusk'});
    assert.equal(dusk,'dusk-'+normal);
    assert.equal(backingFor(dusk),'dusk-backing');
    assert.equal(backingFor(normal),'backing');
    assert.notEqual(musicURL(dusk),musicURL(normal));
    assert.equal(musicTempo(dusk),musicTempo(normal));
  }
});

test('visual beat reads the audible rhythm even while the next instruments buffer',async t=>{
  const {music,base,tick,enter}=await playerFixture(t);
  base.media.currentTime=60/110*10.25;
  base.media.playbackRate=1.05;
  enter(4);
  tick(.04);
  const {phase,eighth,until}=music.beat;
  assert.ok(Math.abs(phase-.25)<1e-8);
  assert.equal(eighth,20);
  assert.ok(Math.abs(until-.25*60/110/base.media.playbackRate)<1e-8);
  base.media.seeking=true;
  assert.equal(music.beat,null);
  base.media.seeking=false;
  music.setState({mode:'paused',wave:4,soundtrack:'original'});
  assert.equal(music.beat,null);
});

test('both Dusk parts join the current phrase, keep their pulse at a gate and release on return',async t=>{
  const {music,city,base,tick,enter,at}=await playerFixture(t);
  city.media.currentTime=base.media.currentTime=12.4;
  const dark=enter(3,'dusk'),beat=at('dusk-backing');
  await new Promise(resolve=>setImmediate(resolve));
  dark.media.readyState=4;
  tick(.25);
  assert.equal(city.level,.34);
  assert.equal(dark.level,0);
  beat.media.readyState=4;
  tick(.08);tick(.08);tick(.08);
  assert.equal(beat.media.currentTime,12.4);
  assert.equal(dark.media.currentTime,12.4);
  tick(1);
  assert.ok(dark.level>0&&city.level>0);
  assert.equal(dark.level,beat.level);
  assert.ok(Math.abs(beat.level**2+base.level**2-.34**2)<1e-6);
  tick(2);tick(.4);
  assert.equal(music.diagnostics.tracks,2);
  assert.ok(base.media.paused&&city.media.paused);
  const desert=enter(4,'dusk');
  await new Promise(resolve=>setImmediate(resolve));
  desert.media.readyState=4;
  tick(.08);tick(.08);tick(2);
  assert.equal(beat.level,.34);
  assert.ok(desert.level>0&&dark.level>0);
  tick(3);tick(.4);
  assert.equal(beat.media.plays,1);
  assert.equal(music.diagnostics.tracks,2);
  beat.media.currentTime=desert.media.currentTime=33;
  enter(3);
  tick(.08);tick(.08);tick(.08);tick(3);tick(.4);
  assert.equal(city.media.currentTime,33);
  assert.equal(base.media.currentTime,33);
  assert.ok(beat.media.paused&&desert.media.paused);
  assert.equal(music.diagnostics.tracks,2);
});

test('near a loop point the lead does not seek a whole loop, and quick reversals retain the bed',async t=>{
  const {music,city,base,tick,enter,at}=await playerFixture(t);
  base.media.currentTime=city.media.currentTime=48*240/110-.01;
  const desert=enter(4);
  await new Promise(resolve=>setImmediate(resolve));
  desert.media.readyState=4;
  tick(.08);tick(1.6);
  assert.equal(desert.media.currentTime,0);
  assert.ok(desert.level>0&&city.level>0);
  const before=city.level;
  enter(7);
  enter(3);
  tick(.08);
  assert.equal(at('snow').media.paused,true);
  assert.equal(city.level,before);
  await new Promise(resolve=>setImmediate(resolve));
  music.setForeground(false);
  assert.equal(music.diagnostics.tracks,0);
  music.setForeground(true);
  tick(.2);
  assert.ok(!base.media.paused&&!desert.media.paused&&!city.media.paused);
  tick(5);tick(.35);
  assert.equal(music.diagnostics.tracks,2);
  assert.equal(base.level,city.level);
  music.setState({mode:'menu'});
  at('menu').media.readyState=4;
  tick(.08);tick(1);tick(.31);
  assert.equal(music.diagnostics.tracks,1);
  assert.ok(base.media.paused&&city.media.paused);
});

test('a live crossing reserves the impact, blends to the next track and holds on pause',async t=>{
  const {music,city,enter,tick}=await playerFixture(t);
  const desert=enter(4);
  await new Promise(resolve=>setImmediate(resolve));
  const run={mode:'playing',wave:4,journey:true,soundtrack:'original',runElapsed:.25,runRemaining:7.5};
  music.setState(run);
  tick(.25);
  assert.equal(city.power,1);
  desert.media.readyState=4;
  tick(.04);
  const duration=music.fade.duration;
  const hold=music.fade.start-music.ctx.currentTime;
  assert.ok(hold>1&&hold<1.1);
  assert.ok(duration+hold>6.8&&duration+hold<7.5);
  tick(hold);
  assert.equal(desert.power,0);
  assert.equal(city.power,1);
  tick(duration/2);
  assert.ok(Math.abs(desert.power-.5)<1e-6);
  music.setState({...run,mode:'paused'});
  tick(5);
  assert.ok(Math.abs(city.power-.5)<1e-6);
  music.setState(run);
  tick(duration/2+.1);
  assert.equal(city.power,0);
  assert.equal(desert.power,1);
});
