import {makeShuffle} from './sound-design.js?v=0.18';
export const CROWD_BANK=Object.freeze(['crowd-groan-1.wav','crowd-groan-2.wav','crowd-groan-3.wav','crowd-voices.ogg']);
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export function crowdProfile(enemies=[],mode='playing'){
  if(mode!=='playing')return{level:0,moving:0,pan:0,count:0};let weight=0,walk=0,pan=0,nearest=-Infinity,count=0;
  for(const e of enemies){if(e.dead||e.z<-55||e.z>8)continue;const proximity=clamp((e.z+55)/55),w=proximity*proximity;weight+=w;walk+=(e.motionSpeed??(e.blocked?0:e.speed??1))>.02?w:0;pan+=(e.x||0)*w;nearest=Math.max(nearest,e.z);count++;}
  if(!count)return{level:0,moving:0,pan:0,count:0};return{level:clamp((1-Math.exp(-weight/4))*.65+clamp((nearest+55)/55)*.35),moving:weight?clamp(walk/weight):0,pan:clamp(pan/Math.max(.01,weight)/7,-.3,.3),count};
}
// Layer voiced excerpts rather than isolated one-shots. The ring mix is continuous at the loop boundary.
export function makeCrowdBed(buffers,rate=22050){
 const clips=[];for(const buffer of buffers){if(!buffer)continue;const data=buffer.getChannelData(0),hop=Math.max(1,Math.floor(buffer.sampleRate*.04)),levels=[];for(let i=0;i<data.length;i+=hop){let sum=0;for(let j=i;j<Math.min(data.length,i+hop);j++)sum+=data[j]*data[j];levels.push(Math.sqrt(sum/hop));}const threshold=Math.max(...levels)*.12;let start=-1,last=-1;for(let i=0;i<=levels.length+6;i++){if((levels[i]||0)>threshold){if(start<0)start=i;last=i;}else if(start>=0&&i-last>5){const from=Math.max(0,start*.04-.06),to=Math.min(buffer.duration,(last+1)*.04+.06);if(to-from>.25)for(let t=from;t<to-.25;t+=2.6)clips.push({data,rate:buffer.sampleRate,start:t,duration:Math.min(3,to-t)});start=-1;}}}
 const length=rate*16,channels=[new Float32Array(length),new Float32Array(length)];if(!clips.length)return{channels,rate,clips:0};let seed=92;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 for(let t=0;t<16;t+=.48+rnd()*.18){const clip=clips[Math.floor(rnd()*clips.length)],pan=rnd()*1.5-.75,gain=.6+rnd()*.4;for(let i=0;i<clip.duration*rate;i++){const time=i/rate,index=(clip.start+time)*clip.rate,lo=Math.floor(index),value=(clip.data[lo]||0)*(1-(index-lo))+(clip.data[lo+1]||0)*(index-lo),edge=Math.min(1,time/.09,(clip.duration-time)/.12),at=(Math.floor(t*rate)+i)%length;channels[0][at]+=value*gain*edge*Math.sqrt((1-pan)/2);channels[1][at]+=value*gain*edge*Math.sqrt((1+pan)/2);}}
 let peak=0,sum=0;for(const data of channels)for(const value of data){peak=Math.max(peak,Math.abs(value));sum+=value*value;}const scale=Math.min(.75/Math.max(peak,.001),.15/Math.max(Math.sqrt(sum/(length*2)),.001));for(const data of channels)for(let i=0;i<length;i++)data[i]*=scale;return{channels,rate,clips:clips.length};
}
export class CrowdAmbience{
  constructor(ctx,destination,bufferFor){
    this.ctx=ctx;this.bufferFor=bufferFor;this.bus=ctx.createGain();this.bus.gain.value=0;this.duckBus=ctx.createGain();this.filter=ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=4300;this.bus.connect(this.filter);this.filter.connect(this.duckBus);this.duckBus.connect(destination);this.voices=new Set();this.level=0;this.profile=crowdProfile([]);this.nextStep=ctx.currentTime+.4;this.nextGroan=ctx.currentTime+1.6;this.lastGroan=-1;this.priorityUntil=0;
    this.steps=Array.from({length:3},(_,i)=>{const data=makeShuffle(i,ctx.sampleRate),buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);buffer.copyToChannel(data,0);return buffer;});this.timer=setInterval(()=>this.tick(),90);
  }
  setState(mode,profile=crowdProfile([])){this.profile=profile;const level=mode==='playing'?profile.level:0;if(Math.abs(level-this.level)>.015){this.level=level;this.bus.gain.setTargetAtTime(level,this.ctx.currentTime,.3);}if(!level){if(this.voices.size)this.stopVoices();this.stopBed();}else this.startBed();}
  prepare(){const bed=makeCrowdBed(CROWD_BANK.map(name=>this.bufferFor(name)));if(!bed.clips)return;this.bedBuffer=this.ctx.createBuffer(2,bed.channels[0].length,bed.rate);bed.channels.forEach((data,ch)=>this.bedBuffer.copyToChannel(data,ch));this.bedClips=bed.clips;this.startBed();}
  startBed(){if(this.level<.025||this.ctx.state!=='running'||!this.bedBuffer||this.bedSource)return;const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=this.bedBuffer;source.loop=true;source.playbackRate.value=1;gain.gain.value=0;gain.gain.setTargetAtTime(.22,this.ctx.currentTime,.5);source.connect(gain);gain.connect(this.bus);this.bedSource={source,gain};source.onended=()=>{source.disconnect();gain.disconnect();};source.start();}
  stopBed(){if(!this.bedSource)return;const {source,gain}=this.bedSource;this.bedSource=null;gain.gain.setTargetAtTime(0,this.ctx.currentTime,.025);try{source.stop(this.ctx.currentTime+.12);}catch{}}
  play(buffer,gain,pan,kind){
    if(!buffer||this.voices.size>=4)return;const t=this.ctx.currentTime,source=this.ctx.createBufferSource(),volume=this.ctx.createGain(),panner=this.ctx.createStereoPanner();source.buffer=buffer;source.playbackRate.value=1;volume.gain.setValueAtTime(0,t);volume.gain.linearRampToValueAtTime(gain,t+.025);volume.gain.setTargetAtTime(0,t+Math.max(.04,buffer.duration-.08),.018);panner.pan.value=pan;source.connect(volume);volume.connect(panner);panner.connect(this.bus);const voice={source,volume,kind};this.voices.add(voice);source.onended=()=>{this.voices.delete(voice);source.disconnect();volume.disconnect();panner.disconnect();};source.start(t);
  }
  tick(){
    const t=this.ctx.currentTime;if(this.ctx.state!=='running'||this.level<.025)return;this.startBed();
    if(t>=this.nextStep){this.nextStep=t+.45+Math.random()*.32+(1-this.level)*.25;if(this.profile.moving>.1)this.play(this.steps[Math.floor(Math.random()*3)],.09*this.profile.moving,this.profile.pan+(Math.random()-.5)*.12,'step');}
    if(t>=this.nextGroan){this.nextGroan=t+2.6+(1-this.level)*1.8+Math.random()*1.1;const pick=(this.lastGroan+1+Math.floor(Math.random()*2))%3;this.lastGroan=pick;if([...this.voices].filter(v=>v.kind==='groan').length<2)this.play(this.bufferFor(CROWD_BANK[pick]),.16,this.profile.pan,'groan');}
  }
  duck(duration=.1,depth=.65){const t=this.ctx.currentTime;if(depth>.4&&t<this.priorityUntil)return;if(depth<.4)this.priorityUntil=t+duration;const p=this.duckBus.gain;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t);p.setTargetAtTime(depth,t,.025);p.setTargetAtTime(1,t+duration,.16);}
  stopVoices(){const t=this.ctx.currentTime;for(const voice of this.voices){if(voice.stopping)continue;voice.stopping=true;voice.volume.gain.cancelScheduledValues(t);voice.volume.gain.setTargetAtTime(0,t,.015);try{voice.source.stop(t+.07);}catch{}}}
  suspend(){this.level=0;this.bus.gain.setTargetAtTime(0,this.ctx.currentTime,.025);this.stopVoices();this.stopBed();this.nextGroan=this.ctx.currentTime+1.2;this.nextStep=this.ctx.currentTime+.3;}
  get diagnostics(){return{level:+this.level.toFixed(3),voices:this.voices.size,groans:[...this.voices].filter(v=>v.kind==='groan').length,moving:+this.profile.moving.toFixed(2),bed:!!this.bedSource,bedClips:this.bedClips||0};}
  dispose(){clearInterval(this.timer);this.stopVoices();this.stopBed();this.filter.disconnect();this.bus.disconnect();this.duckBus.disconnect();}
}
