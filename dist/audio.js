import {CrowdAmbience,CROWD_BANK,crowdProfile} from './crowd-audio.js?v=0.29';
export {CROWD_BANK,crowdProfile};
import {makeShot,SHOT_SPECS} from './sound-design.js?v=0.29';
import {AdaptiveMusic,AUDIO_DEFAULTS} from './music.js?v=0.31';
export const VOICE_BANK=Array.from({length:8},(_,i)=>({roar:`boss-${i+1}.wav`,attack:`boss-attack-${i+1}.wav`,death:'boss-death.wav'}));
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));
function fade(param,value,time,constant=.035){param.cancelScheduledValues(time);param.setValueAtTime(param.value,time);param.setTargetAtTime(value,time,constant);}
export class AudioEngine{
  get enabled(){return this._enabled;}
  set enabled(value){this._enabled=!!value;this.applyMaster();}
  get musicVolume(){return this._musicVolume;}
  set musicVolume(value){this._musicVolume=clamp(value);if(this.musicGain)fade(this.musicGain.gain,this._musicVolume,this.ctx.currentTime,.07);}
  get effectsVolume(){return this._effectsVolume;}
  set effectsVolume(value){this._effectsVolume=clamp(value);if(this.effectsGain){fade(this.effectsGain.gain,this._effectsVolume,this.ctx.currentTime);fade(this.voiceGain.gain,this._effectsVolume,this.ctx.currentTime);if(this.crowdGain)fade(this.crowdGain.gain,this.hordeVolume*this._effectsVolume,this.ctx.currentTime);}}
  get hordeVolume(){return this._hordeVolume;}
  set hordeVolume(value){this._hordeVolume=clamp(value);if(this.crowdGain)fade(this.crowdGain.gain,this._hordeVolume*this.effectsVolume,this.ctx.currentTime,.07);}
  constructor(){
    this._enabled=true;this._musicVolume=AUDIO_DEFAULTS.music;this._effectsVolume=AUDIO_DEFAULTS.effects;this._hordeVolume=AUDIO_DEFAULTS.horde;this.foreground=true;this.lastShot=-Infinity;this.lastImpact=-Infinity;this.buffers={};this.shotBuffers={};this.shotCounts={};this.shots=new Set();this.feet=new Set();this.footCount=0;this.nextFoot=0;this.tones=new Set();this.state={mode:'menu'};
  }
  applyMaster(){if(this.master)fade(this.master.gain,this.enabled&&this.foreground?.65:0,this.ctx.currentTime,.035);}
  async loadVoices(){
    const names=[...new Set([...CROWD_BANK,...VOICE_BANK.flatMap(b=>Object.values(b))])];
    const worker=async()=>{
      while(names.length){
        const name=names.shift();
        try{
          const r=await fetch(new URL('./assets/sfx/'+name+'?v=0.10',import.meta.url));
          if(!r.ok)throw Error('Voice load failed: '+name);
          this.buffers[name]=await this.ctx.decodeAudioData(await r.arrayBuffer());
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
      for(const kind of Object.keys(SHOT_SPECS))this.shotBuffers[kind]=Array.from({length:3},(_,variant)=>{const data=makeShot(kind,variant,this.ctx.sampleRate),buffer=this.ctx.createBuffer(1,data.length,this.ctx.sampleRate);buffer.copyToChannel(data,0);return buffer;});
      this.decoded=this.loadVoices().catch(error=>console.warn(error));
      this.music=new AdaptiveMusic(this.ctx,this.musicGain);this.music.setForeground(this.foreground);this.music.setState(this.state);this.footTimer=setInterval(()=>this.runningStep(),90);
    }
    if(this.foreground&&this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
  }
  sync(state){this.state={...state};this.music?.setState(this.state);this.crowd?.setState(state.mode,state.crowd||crowdProfile([]));}
  setForeground(value){
    this.foreground=!!value;this.music?.setForeground(this.foreground);this.applyMaster();clearTimeout(this.suspendTimer);
    if(!this.ctx)return;
    if(this.foreground){this.crowd?.setState(this.state.mode,this.state.crowd||crowdProfile([]));if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});}
    else{for(const shot of this.shots)shot.stop();this.stopVoice();this.crowd?.suspend();this.suspendTimer=setTimeout(()=>{if(!this.foreground)this.ctx.suspend().catch(()=>{});},130);}
  }
  runningStep(){if(!this.state.journey||this.state.mode!=='playing'||!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.effectsVolume===0)return;const t=this.ctx.currentTime;if(t<this.nextFoot||this.feet.size>=2)return;this.nextFoot=t+.24;const index=this.footCount++%3,source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=this.crowd.steps[index];source.playbackRate.value=1.25;gain.gain.value=.065;source.connect(gain);gain.connect(this.effectsGain);this.feet.add(source);source.onended=()=>{this.feet.delete(source);source.disconnect();gain.disconnect();};source.start();}
  tone(freq,duration,gain=.05,type='sine',end=freq){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.tones.size>=8)return;
    const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+.004);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(this.effectsGain);this.tones.add(o);o.onended=()=>{this.tones.delete(o);o.disconnect();g.disconnect();};o.start(t);o.stop(t+duration);
  }
  shot(kind='rifle'){
    if(!this.enabled||!this.foreground||this.ctx?.state!=='running'||this.effectsVolume===0)return false;
    const spec=SHOT_SPECS[kind]||SHOT_SPECS.rifle,t=this.ctx.currentTime;if(t-this.lastShot<spec.cooldown)return false;this.lastShot=t;
    const variants=this.shotBuffers[kind]||this.shotBuffers.rifle,index=this.shotCounts[kind]||0;this.shotCounts[kind]=index+1;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),pan=this.ctx.createStereoPanner();source.buffer=variants[index%variants.length];gain.gain.value=spec.gain;pan.pan.value=(index%3-1)*.065;source.connect(gain);gain.connect(pan);pan.connect(this.effectsGain);
    const shot={stop:()=>{fade(gain.gain,0,this.ctx.currentTime,.004);try{source.stop(this.ctx.currentTime+.025);}catch{}}};if(this.shots.size>=6)this.shots.values().next().value.stop();this.shots.add(shot);source.onended=()=>{this.shots.delete(shot);source.disconnect();gain.disconnect();pan.disconnect();};source.start(t);this.crowd?.duck(.10,.8);return true;
  }
  stopVoice(){if(!this.activeVoice)return;const previous=this.activeVoice,t=this.ctx.currentTime;fade(previous.gain.gain,0,t,.025);try{previous.source.stop(t+.09);}catch{}this.activeVoice=null;}
  duckMusic(duration){this.crowd?.duck(duration,.18);const t=this.ctx.currentTime,p=this.musicDuck.gain;fade(p,.42,t,.08);p.setTargetAtTime(1,t+Math.max(.15,duration),.3);}
  async voice(index=0,mode='roar'){
    if(!this.enabled||!this.foreground||!this.ctx||this.effectsVolume===0)return false;await this.decoded;if(!this.enabled||!this.foreground||this.ctx.state!=='running')return false;
    const file=VOICE_BANK[index%8]?.[mode],buffer=this.buffers[file];if(!buffer)return false;this.stopVoice();
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),t=this.ctx.currentTime;source.buffer=buffer;source.playbackRate.value=1;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(mode==='attack'?.36:mode==='death'?.4:.52,t+.012);source.connect(gain);gain.connect(this.voiceGain);this.duckMusic(buffer.duration);
    this.activeVoice={source,gain};source.onended=()=>{if(this.activeVoice?.source===source)this.activeVoice=null;source.disconnect();gain.disconnect();};source.start(t);return{file,duration:buffer.duration};
  }
  event(e){
    if(e.type==='boss')this.voice(e.voice);if(e.type==='warning')this.voice(e.voice,'attack');if(e.type==='kill'&&e.kind==='boss')this.voice(e.voice,'death');
    if(e.type==='shoot')this.shot(e.kind);
    // Kills are deliberately silent: a full squad must not stack dozens of pings.
    if(e.type==='weaponDrop'){this.tone(170,.17,.055,'triangle',65);setTimeout(()=>this.tone(900,.1,.025,'sine',250),100);}
    if(e.type==='pickup'){this.tone(520,.15,.06,'sine',780);setTimeout(()=>this.tone(780,.15,.04,'sine',1040),80);}
    if((e.type==='hurt'||e.type==='slam')&&this.ctx&&this.ctx.currentTime-this.lastImpact>.14){this.lastImpact=this.ctx.currentTime;this.tone(85,.18,.075,'triangle',42);}
    if(e.type==='finish')this.tone(160,.45,.05,'triangle',50);
  }
  get diagnostics(){return{context:this.ctx?.state||'locked',enabled:this.enabled,musicVolume:this.musicVolume,effectsVolume:this.effectsVolume,hordeVolume:this.hordeVolume,crowd:this.crowd?.diagnostics,shots:this.shots.size,feet:this.feet.size,footsteps:this.footCount,shotVariants:Object.values(this.shotBuffers).reduce((n,list)=>n+list.length,0),...this.music?.diagnostics};}
  async dispose(){clearInterval(this.footTimer);for(const source of this.feet)try{source.stop();}catch{}clearTimeout(this.suspendTimer);this.music?.dispose();this.crowd?.dispose();for(const shot of this.shots)shot.stop();this.stopVoice();await this.ctx?.close();}
}
