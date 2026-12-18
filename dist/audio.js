import {CrowdAmbience,CROWD_BANK,crowdProfile} from './crowd-audio.js?v=0.29';
export {CROWD_BANK,crowdProfile};
import {weaponProfile} from './core.js?v=0.51';
import {makeBattleCue,makeDrum,makeShot,SHOT_SPECS} from './sound-design.js?v=0.55';
import {AdaptiveMusic,AUDIO_DEFAULTS} from './music.js?v=0.56';
import {biomeForWave} from './biomes.js?v=0.39';
// Transpose a single cached cue against the outgoing road tracks.
const medalSemitones={city:0,desert:-1,snow:3,jungle:1,forest:2};
export const VOICE_BANK=Array.from({length:8},(_,i)=>({roar:`boss-${i+1}.wav`,attack:`boss-attack-${i+1}.wav`,death:'boss-death.wav'}));
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));
function fade(param,value,time,constant=.035){param.cancelScheduledValues(time);param.setValueAtTime(param.value,time);param.setTargetAtTime(value,time,constant);}
export function combatAudioState(game,soundtrack){
  // Rotating sections keep up the machine-gun rhythm even when each
  // individual launcher needs longer to reload.
  const weapon=weaponProfile(game.equippedLevel());
  return {
    mode:game.mode,soundtrack,wave:game.wave,boss:!!game.boss,journey:!!game.journey,
    runElapsed:game.journey?.elapsed??0,
    runRemaining:game.journey?game.journey.duration-game.journey.elapsed:0,
    baseInterval:game.fireInterval,interval:game.fireInterval*(weapon.groups ? weaponProfile(1).cadence : weapon.cadence),
    danger:game.hazards.some(h=>!h.fired),crowd:crowdProfile(game.journey?[]:game.enemies,game.mode)
  };
}
export class AudioEngine{
  get beat(){return this.enabled&&this.foreground&&this.musicVolume>0?this.music?.beat??null:null;}
  get enabled(){return this._enabled;}
  set enabled(value){this._enabled=!!value;this.applyMaster();}
  get musicVolume(){return this._musicVolume;}
  set musicVolume(value){this._musicVolume=clamp(value);if(this.musicGain)fade(this.musicGain.gain,this._musicVolume,this.ctx.currentTime,.07);}
  get effectsVolume(){return this._effectsVolume;}
  set effectsVolume(value){this._effectsVolume=clamp(value);if(this.effectsGain){fade(this.effectsGain.gain,this._effectsVolume,this.ctx.currentTime);fade(this.voiceGain.gain,this._effectsVolume,this.ctx.currentTime);if(this.crowdGain)fade(this.crowdGain.gain,this.hordeVolume*this._effectsVolume,this.ctx.currentTime);}}
  get hordeVolume(){return this._hordeVolume;}
  set hordeVolume(value){this._hordeVolume=clamp(value);if(this.crowdGain)fade(this.crowdGain.gain,this._hordeVolume*this.effectsVolume,this.ctx.currentTime,.07);}
  constructor(){
    this.percussion={};this.rewards=new Set();this.accents=new Set();this.nextAccent=0;
    this._enabled=true;this._musicVolume=AUDIO_DEFAULTS.music;this._effectsVolume=AUDIO_DEFAULTS.effects;this._hordeVolume=AUDIO_DEFAULTS.horde;this.foreground=true;this.lastShot=-Infinity;this.lastImpact=-Infinity;this.buffers={};this.shotBuffers={};this.shotCounts={};this.shots=new Set();this.feet=new Set();this.footCount=0;this.nextFoot=0;this.tones=new Set();this.state={mode:'menu'};
  }
  applyMaster(){if(this.master)fade(this.master.gain,this.enabled&&this.foreground?.65:0,this.ctx.currentTime,.035);}
  async loadEffect(url){
    const response=await fetch(url);
    if(!response.ok)throw Error('Sound load failed: '+url.pathname);
    return this.ctx.decodeAudioData(await response.arrayBuffer());
  }
  async loadVoices(){
    const names=[...new Set([...CROWD_BANK,...VOICE_BANK.flatMap(b=>Object.values(b))])];
    const worker=async()=>{
      while(names.length){
        const name=names.shift();
        try{
          this.buffers[name]=await this.loadEffect(new URL('./assets/sfx/'+name+'?v=0.10',import.meta.url));
        }catch(error){console.warn(error);}
      }
    };
    await Promise.all([worker(),worker(),worker()]);
    this.crowd?.prepare();
    return this.buffers;
  }
  unlock(){
    if(!this.enabled)return;
    if(!this.ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
      this.ctx=new Audio();this.master=this.ctx.createGain();this.master.gain.value=this.enabled&&this.foreground?.65:0;
      const limiter=this.ctx.createDynamicsCompressor();limiter.threshold.value=-9;limiter.knee.value=9;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.14;this.master.connect(limiter);limiter.connect(this.ctx.destination);
      this.effectsGain=this.ctx.createGain();this.effectsGain.gain.value=this.effectsVolume;const softener=this.ctx.createBiquadFilter();softener.type='lowpass';softener.frequency.value=5600;softener.Q.value=.4;this.effectsGain.connect(softener);softener.connect(this.master);
      this.voiceGain=this.ctx.createGain();this.voiceGain.gain.value=this.effectsVolume;this.voiceGain.connect(this.master);this.crowdGain=this.ctx.createGain();this.crowdGain.gain.value=this.hordeVolume*this.effectsVolume;this.crowdGain.connect(this.master);this.crowd=new CrowdAmbience(this.ctx,this.crowdGain,name=>this.buffers[name]);this.crowd.setState(this.state.mode,this.state.crowd||crowdProfile([]));
      this.musicGain=this.ctx.createGain();this.musicGain.gain.value=this.musicVolume;this.musicDuck=this.ctx.createGain();this.musicGain.connect(this.musicDuck);this.musicDuck.connect(this.master);
      // Build short effects at 24 kHz. The effects bus rolls off above 5.6 kHz.
      const rate=Math.min(24000,this.ctx.sampleRate);
      const cache=data=>{
        const buffer=this.ctx.createBuffer(1,data.length,rate);
        buffer.copyToChannel(data,0);return buffer;
      };
      for(const kind of Object.keys(SHOT_SPECS))
        this.shotBuffers[kind]=Array.from({length:3},(_,i)=>cache(makeShot(kind,i,rate)));
      this.percussion.rim=cache(makeDrum('rim',rate));
      for(const kind of ['hit','heavy','break','join','bonus','equip','medal'])
        this.percussion[kind]=cache(makeBattleCue(kind,0,rate));
      // Load once, independently of voices. Never delay a reveal on a slow connection.
      this.medalReady=this.loadEffect(new URL('./assets/sfx/medal.mp3?v=0.55',import.meta.url))
        .then(buffer=>this.medalBuffer=buffer).catch(error=>console.warn(error));
      this.decoded=this.loadVoices().catch(error=>console.warn(error));
      this.music=new AdaptiveMusic(this.ctx,this.musicGain);this.music.setForeground(this.foreground);this.music.setState(this.state);this.footTimer=setInterval(()=>this.runningStep(),90);
    }
    if(this.foreground&&this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
  }
  sync(state){
    if(state.mode!=='playing'&&this.state.mode==='playing'){
      this.stopCues();
      if(this.musicDuck)fade(this.musicDuck.gain,1,this.ctx.currentTime,.12);
    }
    this.state={...state};
    this.music?.setState(this.state);
    this.crowd?.setState(state.mode,state.crowd||crowdProfile([]));
  }
  setForeground(value){
    this.foreground=!!value;this.music?.setForeground(this.foreground);this.applyMaster();clearTimeout(this.suspendTimer);
    if(!this.ctx)return;
    if(this.foreground){this.crowd?.setState(this.state.mode,this.state.crowd||crowdProfile([]));if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});}
    else{this.stopCues();for(const shot of this.shots)shot.stop();this.stopVoice();this.crowd?.suspend();this.suspendTimer=setTimeout(()=>{if(!this.foreground)this.ctx.suspend().catch(()=>{});},130);}
  }
  stopCues(){
    for(const group of [this.feet,this.accents,this.rewards])for(const source of group)source.stop();
    this.nextFoot=this.nextAccent=0;
  }
  cue(group,buffer,at,level,rate){
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=level;
    source.connect(gain);gain.connect(this.effectsGain);group.add(source);
    source.onended=()=>{group.delete(source);source.disconnect();gain.disconnect();};
    source.start(at);
    return source;
  }
  runningStep(){
    if(!this.state.journey||this.state.mode!=='playing'||!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.effectsVolume===0)return;
    const t=this.ctx.currentTime;
    if(t<this.nextFoot||this.feet.size>=2)return;
    const beat=this.beat,delay=beat?.until??0;
    // Poll every 90 ms. Schedule just inside the next eighth-note window.
    if(delay>.12)return;
    this.nextFoot=t+delay+(beat ? .125 : .24);
    const index=this.footCount++%3;
    this.cue(this.feet,this.crowd.steps[index],t+delay,index===0 ? .077 : .063,1.25);
  }
  impact(e){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.effectsVolume===0||this.state.mode!=='playing')return;
    const t=this.ctx.currentTime;
    if(t<this.nextAccent||this.accents.size>=2)return;
    // One subdued response for a cluster of impacts. Only this extra layer
    // can wait for the grid. Shots, collisions and their visuals are immediate.
    const beat=this.beat;
    const delay=beat&&beat.sixteenth<.065?beat.sixteenth:0;
    this.nextAccent=t+delay+.18;
    const kind=e.supply?'rim':e.boss||e.finisher?'heavy':'hit';
    const level=e.supply ? .037 : kind==='heavy' ? .109 : .071;
    const rate=e.supply ? .58 : 1;
    this.cue(this.accents,this.percussion[kind],t+delay,level,rate);
  }
  reward(e){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||!this.effectsVolume||this.rewards.size>=4)return;
    const t=this.ctx.currentTime;
    if(e.type==='weaponDrop'){
      this.cue(this.rewards,this.percussion.break,t,.22,.85);
    }else if(e.promotion){
      this.cue(this.rewards,this.percussion.bonus,t,.135,1.26);
      this.cue(this.rewards,this.percussion.bonus,t+.086,.108,1.89);
    }else if(e.kind==='squad'){
      const step=Math.max(0,Math.min(4,(e.chain||1)-1));
      this.cue(this.rewards,this.percussion.join,t,.159,[1,1.012,1.025,1.04,1.055][step]);
    }else if(e.kind==='weapon'){
      this.cue(this.rewards,this.percussion.equip,t,e.unlocked ? .158 : .10,e.unlocked ? 1 : 1.25);
    }else this.cue(this.rewards,this.percussion.bonus,t,.105,1.56);
  }
  tone(freq,duration,gain=.05,type='sine',end=freq){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.tones.size>=8)return;
    const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(this.effectsGain);this.tones.add(o);o.onended=()=>{this.tones.delete(o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+duration);
  }
  shot(kind='rifle'){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.effectsVolume===0)return false;
    const spec=SHOT_SPECS[kind]||SHOT_SPECS.rifle,t=this.ctx.currentTime;if(t-this.lastShot<spec.cooldown)return false;this.lastShot=t;
    const variants=this.shotBuffers[kind]||this.shotBuffers.rifle,index=this.shotCounts[kind]||0;this.shotCounts[kind]=index+1;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),pan=this.ctx.createStereoPanner();source.buffer=variants[index%variants.length];gain.gain.value=spec.gain*(1+.1*(this.beat?.pulse??0))*(kind==='machine'&&index%3!==0 ? .83 : 1);pan.pan.value=(index%3-1)*.065;source.connect(gain);gain.connect(pan);pan.connect(this.effectsGain);
    const shot={stop:()=>{fade(gain.gain,0,this.ctx.currentTime,.004);try{source.stop(this.ctx.currentTime+.025);}catch{}}};if(this.shots.size>=6)this.shots.values().next().value.stop();this.shots.add(shot);source.onended=()=>{this.shots.delete(shot);source.disconnect();gain.disconnect();pan.disconnect();};source.start(t);this.crowd?.duck(.10,.8);return true;
  }
  stopVoice(){if(!this.activeVoice)return;const previous=this.activeVoice,t=this.ctx.currentTime;fade(previous.gain.gain,0,t,.025);try{previous.source.stop(t+.09);}catch{}this.activeVoice=null;}
  duckMusic(duration,level=.42,release=.3){
    this.crowd?.duck(duration,.18);
    const t=this.ctx.currentTime,p=this.musicDuck.gain;
    fade(p,level,t,.08);
    p.setTargetAtTime(1,t+Math.max(.15,duration),release);
  }
  async voice(index=0,mode='roar',gate=false){
    if(!this.enabled||!this.foreground||!this.ctx||this.effectsVolume===0)return false;await this.decoded;if(!this.enabled||!this.foreground||this.ctx.state!=='running'||(gate&&this.state.mode!=='playing'))return false;
    const file=VOICE_BANK[index%8]?.[mode],buffer=this.buffers[file];if(!buffer)return false;this.stopVoice();
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),t=this.ctx.currentTime;
    source.buffer=buffer;source.playbackRate.value=1;
    const level=gate ? .092 : mode==='attack' ? .36 : mode==='death' ? .4 : .52;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level,t+.012);
    if(gate){
      // The final growl recedes as the medal appears.
      gain.gain.setValueAtTime(level,t+.13);
      gain.gain.linearRampToValueAtTime(0,t+.37);
    }else this.duckMusic(buffer.duration);
    source.connect(gain);gain.connect(this.voiceGain);
    this.activeVoice={source,gain};source.onended=()=>{if(this.activeVoice?.source===source)this.activeVoice=null;source.disconnect();gain.disconnect();};source.start(t);return{file,duration:buffer.duration};
  }
  playMedal(fromWave){
    if(!this.enabled||!this.foreground||!this.effectsVolume||this.ctx?.state!=='running')return;
    const road=this.state.soundtrack!=='original'&&this.state.soundtrack!=='dusk';
    const shift=road?medalSemitones[biomeForWave(fromWave).id]:0;
    const buffer=this.medalBuffer||this.percussion.medal;
    // The impact peaks 250 ms into the cue. Ease down at reveal and let
    // the incoming track regain full level as the badge fades away.
    if(this.musicDuck&&this.state.mode==='playing'&&this.state.journey)this.duckMusic(1.02,.62,.65);
    return this.cue(this.rewards,buffer,this.ctx.currentTime,this.medalBuffer ? .068 : .102,2**(shift/12));
  }
  event(e){
    if(e.type==='boss')this.voice(e.voice);if(e.type==='warning')this.voice(e.voice,'attack');if(e.type==='kill'&&e.kind==='boss')this.voice(e.voice,'death',e.wave%3===0);
    if(e.type==='shoot')this.shot(e.kind);
    if(e.type==='impact'&&e.size===.5)this.impact(e);
    if(e.type==='weaponDrop'||e.type==='pickup')this.reward(e);
    if((e.type==='hurt'||e.type==='slam')&&this.ctx&&this.ctx.currentTime-this.lastImpact>.14){this.lastImpact=this.ctx.currentTime;this.tone(85,.18,.075,'triangle',42);}
    if(e.type==='finish')this.tone(160,.45,.05,'triangle',50);
  }
  get diagnostics(){return{context:this.ctx?.state||'locked',enabled:this.enabled,musicVolume:this.musicVolume,effectsVolume:this.effectsVolume,hordeVolume:this.hordeVolume,crowd:this.crowd?.diagnostics,shots:this.shots.size,feet:this.feet.size,footsteps:this.footCount,shotVariants:Object.values(this.shotBuffers).reduce((n,list)=>n+list.length,0),...this.music?.diagnostics};}
  async dispose(){clearInterval(this.footTimer);this.stopCues();clearTimeout(this.suspendTimer);this.music?.dispose();this.crowd?.dispose();for(const shot of this.shots)shot.stop();this.stopVoice();await this.ctx?.close();}
}
