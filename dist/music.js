import {makeDrum} from './sound-design.js?v=0.13';
const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));
const CHORDS=[[52,55,59,64],[48,55,60,64],[43,55,59,62],[50,57,62,66]];
const ROOTS=[40,36,31,38];
const MENU_MELODY=[[71,67,64,66],[67,64,62,64],[67,71,69,67],[66,62,64,null],[71,null,67,64],[67,64,67,69],[71,74,71,67],[69,66,64,null]];
const GAME_MELODY=[[64,59,67,62],[64,60,67,64],[62,59,67,71],[66,62,69,66],[67,64,71,67],[64,60,69,67],[67,71,74,71],[69,66,64,null]];
export const AUDIO_DEFAULTS=Object.freeze({music:.26,effects:.72});
export function musicIntensity({baseInterval=1.05,interval=baseInterval,wave=1,boss=false}={}){
  const upgrades=clamp((1.05/Math.max(.05,baseInterval)-1)/(1.05/.36-1)),cadence=clamp((1.05/Math.max(.05,interval)-1)/3.2);
  return clamp(.13+.60*(upgrades*.75+cadence*.25)+Math.min(.15,(wave-1)*.018)+(boss?.12:0));
}
export const musicTempo=(scene,intensity=0)=>scene==='menu'?84:100+26*clamp(intensity);
export function musicStep(scene,absoluteStep,intensity=0){
  const bar=Math.floor(absoluteStep/16),step=absoluteStep%16,chord=bar%4,game=scene==='game',events=[],push=(instrument,note,gain,beats=1)=>events.push({instrument,note,gain,beats});
  const headroom=1/Math.sqrt(1+intensity*.5);
  if(step===0)for(const note of CHORDS[chord])push('pad',note,(game?.034:.044)*headroom,3.8);
  if((game?[0,6,8,14]:[0,8]).includes(step))push('bass',ROOTS[chord]+(game&&step===14?12:0),(game?.12:.095)*headroom,game?.65:1.55);
  if([2,6,10,14].includes(step)){const melody=(game?GAME_MELODY:MENU_MELODY)[bar%8],note=melody[(step-2)/4];if(note!==null)push('pluck',note,(game?.075:.068)*headroom,game?.43:.85);}
  if(step===0||step===(game?8:10)||game&&intensity>.45&&step===6||game&&intensity>.75&&step===14)push('kick',0,(game?.17:.12)*headroom);
  if(game&&[4,12].includes(step))push('snare',0,(.06+intensity*.025)*headroom);
  if(!game&&step===12)push('rim',0,.035);
  if([2,6,10,14].includes(step))push('hat',0,(game?.027:.012)*headroom);
  if(game&&intensity>.6&&step%2===1)push('hat',0,.011*headroom);
  return events;
}
const drumCaches=new WeakMap();
function drumBuffer(ctx,kind){let cache=drumCaches.get(ctx);if(!cache){cache=new Map();drumCaches.set(ctx,cache);}if(!cache.has(kind)){const data=makeDrum(kind,ctx.sampleRate),buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);buffer.copyToChannel(data,0);cache.set(kind,buffer);}return cache.get(kind);}
// Also used by the offline mix check: same instruments and envelopes as live playback.
export function playMusicNote(ctx,destination,event,time,beat,onEnded=()=>{}){
  const gain=ctx.createGain(),sources=[],nodes=[gain];gain.connect(destination);let end;
  if(['kick','snare','hat','rim'].includes(event.instrument)){
    const source=ctx.createBufferSource();source.buffer=drumBuffer(ctx,event.instrument);gain.gain.setValueAtTime(event.gain,time);source.connect(gain);sources.push(source);end=time+source.buffer.duration;source.start(time);source.stop(end);
  }else{
    const pad=event.instrument==='pad',bass=event.instrument==='bass',gate=Math.max(.04,event.beats*beat),attack=pad?.20:bass?.008:.005,release=pad?.75:bass?.10:.27;
    const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=pad?1400:bass?650:2600;filter.Q.value=.45;filter.connect(gain);nodes.push(filter);
    const frequency=440*2**((event.note-69)/12),parts=pad?[-4,4]:[0];
    gain.gain.setValueAtTime(0,time);gain.gain.linearRampToValueAtTime(event.gain/parts.length,time+Math.min(attack,gate*.4));gain.gain.setTargetAtTime(event.gain*(pad?.8:bass?.65:.22)/parts.length,time+Math.min(.13,gate*.5),pad?.4:.075);gain.gain.setTargetAtTime(0,time+gate,release/5);end=time+gate+release;
    for(const detune of parts){const source=ctx.createOscillator();source.type=bass?'triangle':pad?'triangle':'sine';source.frequency.value=frequency;source.detune.value=detune;source.connect(filter);sources.push(source);source.start(time);source.stop(end);}
  }
  let remaining=sources.length;for(const source of sources)source.onended=()=>{source.disconnect();if(--remaining===0){for(const node of nodes)node.disconnect();onEnded();}};
  return{end,stop(at){gain.gain.cancelScheduledValues(at);gain.gain.setTargetAtTime(0,at,.01);for(const source of sources)try{source.stop(at+.055);}catch{}}};
}
export class AdaptiveMusic{
  constructor(ctx,destination){this.ctx=ctx;this.destination=destination;this.state={mode:'menu'};this.intensity=0;this.targetIntensity=0;this.tracks=new Set();this.lastTime=ctx.currentTime;this.timer=setInterval(()=>this.tick(),30);}
  setState(state){
    this.state=state;this.targetIntensity=musicIntensity(state);const scene=['playing','paused'].includes(state.mode)?'game':'menu';
    if(!this.current||this.current.scene!==scene){const t=this.ctx.currentTime;if(this.current){const old=this.current;old.retire=t+1.15;old.bus.gain.cancelScheduledValues(t);old.bus.gain.setTargetAtTime(0,t,.22);}
      const bus=this.ctx.createGain();bus.gain.value=0;bus.connect(this.destination);const track={scene,bus,voices:new Set(),step:0,next:t+.035,retire:null};this.tracks.add(track);this.current=track;
    }
    const level=state.mode==='paused'?.20:state.mode==='lost'?.55:.83;if(this.current.level!==level){this.current.level=level;this.current.bus.gain.setTargetAtTime(level,this.ctx.currentTime,state.mode==='paused'?.15:.38);}
  }
  tick(){
    const now=this.ctx.currentTime;if(this.ctx.state!=='running'){this.lastTime=now;return;}
    const dt=Math.min(.1,Math.max(0,now-this.lastTime));this.lastTime=now;this.intensity+=(this.targetIntensity-this.intensity)*(1-Math.exp(-dt/3));
    for(const track of this.tracks){
      if(track.retire!==null){if(now>=track.retire){for(const voice of track.voices)voice.stop(now);track.bus.disconnect();this.tracks.delete(track);}continue;}
      if(track.next<now-.2)track.next=now+.025;
      const beat=60/musicTempo(track.scene,this.intensity);
      while(track.next<now+.17){for(const event of musicStep(track.scene,track.step,this.intensity)){if(track.voices.size>=80)continue;let voice;voice=playMusicNote(this.ctx,track.bus,event,track.next,beat,()=>track.voices.delete(voice));track.voices.add(voice);}track.step++;track.next+=beat/4;}
    }
  }
  get diagnostics(){return{scene:this.current?.scene||'menu',bpm:+musicTempo(this.current?.scene||'menu',this.intensity).toFixed(1),intensity:+this.intensity.toFixed(3),tracks:this.tracks.size,voices:[...this.tracks].reduce((n,t)=>n+t.voices.size,0)};}
  dispose(){clearInterval(this.timer);for(const t of this.tracks){for(const voice of t.voices)voice.stop(this.ctx.currentTime);t.bus.disconnect();}this.tracks.clear();this.current=null;}
}
