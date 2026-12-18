import test from 'node:test';
import assert from 'node:assert/strict';
import {BEAT_SECONDS,beatAt} from '../dist/rhythm.js';
import {AudioEngine,combatAudioState} from '../dist/audio.js';
import {musicIntensity} from '../dist/music.js';
import {Game,pulseInterval,weaponProfile,BALANCE} from '../dist/core.js';
import {makeBattleCue} from '../dist/sound-design.js';
import {JOURNEY,makeJourney,travelDistanceAt} from '../dist/journey.js';

test('proximity, windup and sprint change the score without changing the combat clock',()=>{
  const game=new Game({random:()=>.5});
  game.start();
  const interval=game.fireInterval;
  const intensity=()=>musicIntensity(combatAudioState(game,'dusk'));
  game.enemies=[];
  const base=intensity();
  game.enemies=[{z:1,x:0,speed:2}];
  const near=intensity();
  assert.ok(near>base);
  game.hazards=[{fired:false}];
  assert.ok(intensity()>near);
  game.hazards[0].fired=true;
  assert.equal(intensity(),near);
  game.journey=makeJourney(3,60);
  assert.ok(intensity()>near);
  assert.equal(combatAudioState(game).crowd.level,0);
  assert.equal(game.fireInterval,interval);
  assert.equal(game.time,0);
});

test('crossings scale from three bars, keeping the camera under ten units per second',()=>{
  assert.equal(JOURNEY.duration,12*BEAT_SECONDS);
  for(const march of [0,30,56,60,67,70]){
    const journey=makeJourney(3,march);
    assert.ok(journey.duration<8.5*Math.max(56,112-march)/56);
    assert.ok(Math.abs(travelDistanceAt(journey,journey.duration)-journey.distance)<1e-8);
    const mid=journey.duration/2;
    assert.ok((travelDistanceAt(journey,mid+.01)-travelDistanceAt(journey,mid))/.01<10);
  }
});

function fixture(){
  const audio=new AudioEngine(),starts=[],stops=[];
  const node=()=>({connect(){},disconnect(){},gain:{},pan:{},playbackRate:{}});
  audio.ctx={currentTime:3,state:'running',createGain:node,createStereoPanner:node,
    createBufferSource:()=>({...node(),start(t){starts.push(t);},stop(){stops.push(1);}})};
  audio.shotBuffers.rifle=[{}];
  audio.state={mode:'playing'};
  audio.music={beat:beatAt(.46*BEAT_SECONDS,1.04),setState(){}};
  return {audio,starts,stops};
}

test('volley fires immediately and thirty simultaneous hits share one soft accent',()=>{
  const {audio,starts,stops}=fixture();
  audio.event({type:'shoot',kind:'rifle'});
  for(let i=0;i<30;i++)audio.event({type:'impact',size:.5,finisher:true});
  assert.equal(starts.length,2);
  assert.equal(starts[0],3);
  assert.ok(starts[1]>3&&starts[1]<3.065);
  audio.sync({mode:'paused'});
  assert.equal(stops.length,1);
  audio.event({type:'impact',size:.5});
  assert.equal(starts.length,2);
});

test('steps anticipate the next eighth, effects remain independent of music volume',()=>{
  const {audio,starts}=fixture();
  audio.crowd={steps:[{},{},{}]};
  audio.state.journey=true;
  audio.runningStep();audio.runningStep();
  assert.deepEqual(starts,[3+audio.beat.until]);
  audio.musicVolume=0;
  assert.equal(audio.beat,null);
  audio.ctx.currentTime=4;
  audio.runningStep();
  assert.equal(starts[1],4);
  audio.ctx.currentTime=5;
  audio.effectsVolume=0;
  audio.event({type:'impact',size:.5});
  audio.event({type:'shoot',kind:'rifle'});
  assert.equal(starts.length,2);
});

test('faster real projectiles preserve damage per full cycle, at 30 and 60 Hz',()=>{
  for(const hz of [30,60])for(const [level,pulses,groups] of [[0,2,1],[1,3,1],[2,1,3],[3,1,5],[4,1,3],[5,1,3],[6,1,4]]){
    const game=new Game({random:()=>.5});
    let total=0,volleys=0;
    game.onEvent=e=>{
      if(e.type!=='shoot')return;
      volleys++;
      // Capture at launch so short-range projectiles cannot expire before the end of the cycle.
      for(const b of game.bullets.slice(e.start-e.end))total+=b.damage;
    };
    game.start();
    game.weaponLevel=game.equippedWeapon=level;
    game.squad=6;game.enemies=[];game.targets=[];game.fireTimer=.01;
    const profile=weaponProfile(level),cycle=profile.cadence*game.fireInterval;
    assert.equal(pulseInterval(game.fireInterval,profile),cycle/(groups*pulses));
    for(let i=0;i<Math.floor(cycle*hz);i++)game.step(1/hz);
    assert.equal(game.shots,6*pulses);
    assert.equal(volleys,pulses*groups);
    assert.ok(Math.abs(total-game.damage*6*profile.power)<1e-6);
  }
});

test('each recruit is earned individually and the next pack has a fresh chime',()=>{
  const results=[];
  const game=new Game({random:()=>.5,onEvent:e=>{if(e.type==='pickup')results.push(e);}});
  game.start();
  const lane=game.targets.filter(t=>t.kind==='squad');
  for(let i=0;i<lane.length;i+=3){
    assert.equal(lane[i].z-lane[i+2].z,12);
    if(i>0)assert.ok(lane[i-1].z-lane[i].z>20);
  }
  game.targetX=-4.2;
  for(let i=0;i<300;i++)game.step(1/60);
  assert.deepEqual(results.map(e=>e.chain),[1,2,3]);
  assert.equal(game.squad,4);
  game.time+=3;game.grant(lane[3]);assert.equal(results.at(-1).chain,1);
});

test('maximum continuous machine fire is bounded with no per-bullet hit sets',()=>{
  const game=new Game();game.start();
  game.enemies=[];game.targets=[];game.bossQueue=[];
  game.squad=BALANCE.maxSquad;game.weaponLevel=game.equippedWeapon=1;game.fireInterval=.36;
  let peak=0;
  for(let i=0;i<120;i++){game.step(1/60);peak=Math.max(peak,game.bullets.length);}
  assert.ok(peak>=210&&peak<=270);
  assert.ok(game.bullets.every(b=>b.hitIds===null));
});

test('battle sounds stay bounded, pitched recruitment resets and pause cuts cues',()=>{
  for(const name of ['hit','heavy','break','join','equip','medal']){
    const pcm=makeBattleCue(name,0,24000);
    assert.equal(Math.abs(pcm[0]),0);
    assert.equal(Math.abs(pcm.at(-1)),0);
    assert.ok(pcm.every(x=>Number.isFinite(x)&&Math.abs(x)<.77));
  }
  const {audio,stops}=fixture();
  for(let i=1;i<=3;i++)audio.event({type:'pickup',kind:'squad',chain:i});
  const rates=[...audio.rewards].map(s=>s.playbackRate.value);
  assert.ok(rates[0]<rates[1]&&rates[1]<rates[2]);
  audio.sync({mode:'paused'});
  assert.equal(stops.length,3);
});

test('rocket sections sustain the plasma rhythm, including with losses and veteran ranks',()=>{
  for(const squad of [1,3,7,17,30]){
    const g=new Game();
    g.start();
    g.enemies=[];g.targets=[];g.squad=squad;g.promotions=squad===30?4:0;
    g.fireTimer=0;g.fireInterval=.36;g.weaponLevel=g.equippedWeapon=3;
    const profile=weaponProfile(3);
    const events=[];
    let damage=0;
    g.onEvent=e=>{
      if(e.type!=='shoot')return;
      assert.ok(e.start>=0&&e.end>e.start&&e.end<=squad);
      for(const b of g.bullets.slice(e.start-e.end))damage+=b.damage;
      events.push(g.time);
    };
    for(let i=0;i<16;i++)g.step(1/30);
    assert.equal(events.length,5);
    assert.ok(events.slice(1).every((t,i)=>t-events[i]<=.134));
    assert.equal(g.shots,Math.max(5,squad));
    assert.ok(Math.abs(damage-g.damage*(squad+g.promotions)*profile.power)<1e-6);
    assert.ok(Math.abs(pulseInterval(g.fireInterval,profile)-pulseInterval(g.fireInterval,weaponProfile(2)))<1e-10);
    const intensity=musicIntensity(combatAudioState(g));
    g.selectWeapon(2);
    assert.equal(musicIntensity(combatAudioState(g)),intensity);
  }
});

test('recruit cue has a second attack, leaves the bonus sound distinct and stays low across a chain',()=>{
  const pcm=makeBattleCue('join'),bonus=makeBattleCue('bonus');
  const level=(a,b)=>Math.max(...pcm.slice(Math.floor(24000*a),Math.floor(24000*b)).map(Math.abs));
  assert.notDeepEqual(pcm.slice(0,96),bonus.slice(0,96));
  assert.ok(level(.08,.14)>level(.062,.074)*1.5);
  assert.ok(level(.25,.33)<.25);
  const {audio}=fixture();
  audio.event({type:'pickup',kind:'squad',chain:5});
  assert.ok([...audio.rewards][0].playbackRate.value<=1.06);
});

test('only the medal reveal plays the clearance cue, using the normal effects controls',()=>{
  const {audio,starts,stops}=fixture();
  audio.percussion.medal={};
  audio.event({type:'bossDefeated',finalBoss:true});
  audio.event({type:'journeyStart'});
  assert.equal(starts.length,0);
  audio.playMedal(3);
  assert.deepEqual(starts,[audio.ctx.currentTime]);
  const [cue]=audio.rewards;
  assert.equal(cue.buffer,audio.percussion.medal);
  assert.equal(cue.playbackRate.value,1);
  audio.sync({mode:'paused'});
  assert.equal(stops.length,1);
  audio.enabled=false;audio.playMedal(6);
  audio.enabled=true;audio.foreground=false;audio.playMedal(6);
  audio.foreground=true;audio.effectsVolume=0;audio.playMedal(6);
  assert.equal(starts.length,1);
});

test('the checkpoint impact follows the outgoing location and respects pause and mute',()=>{
  const {audio,starts,stops}=fixture();
  const impact=audio.medalBuffer={};
  audio.state.soundtrack='classic';
  for(const wave of [3,6,9,12,15])audio.playMedal(wave);
  const cues=[...audio.rewards];
  assert.ok(cues.every(c=>c.buffer===impact));
  assert.deepEqual(cues.map(c=>c.playbackRate.value),[0,-1,3,1,2].map(n=>2**(n/12)));
  audio.sync({mode:'paused'});
  assert.equal(stops.length,5);
  audio.effectsVolume=0;
  audio.playMedal(3);
  assert.equal(starts.length,5);
});

test('duck the music only on an audible badge, then release gently without changing the user volume',()=>{
  const {audio}=fixture(),changes=[];
  audio.state.journey=true;
  const volume=audio.musicVolume;
  audio.musicDuck={gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},
    setTargetAtTime(level,time,tau){changes.push([level,time,tau]);}}};
  audio.effectsVolume=0;
  audio.playMedal(3);
  assert.equal(changes.length,0);
  audio.effectsVolume=.7;
  audio.playMedal(3);
  assert.deepEqual(changes,[[.62,3,.08],[1,3+1.02,.65]]);
  assert.equal(audio.musicVolume,volume);
  audio.sync({mode:'menu'});
  assert.equal(changes.at(-1)[0],1);
});

test('the offline impact peaks as the badge settles and fades below the music',()=>{
  const rate=24000,pcm=makeBattleCue('medal',0,rate);
  const energy=(a,b)=>{const s=pcm.slice(a*rate,b*rate);return Math.sqrt(s.reduce((sum,v)=>sum+v*v,0)/s.length);};
  assert.ok(pcm.length<=1.1*rate);
  const impact=energy(.25,.33);
  assert.ok(impact>3*energy(.15,.23));
  assert.ok(energy(.85,1)<impact*.1);
});
