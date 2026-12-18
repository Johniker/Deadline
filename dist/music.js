import {beatAt,BATTLE_BPM as BPM} from './rhythm.js?v=0.47';
import {biomeForWave} from './biomes.js?v=0.39';
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export const AUDIO_DEFAULTS=Object.freeze({music:.26,effects:.72,horde:.45});
export const REGION_FADE_SECONDS=8*60/BPM;
const LOOP_SECONDS=48*4*60/BPM;
const instrument=(file,title,version='0.42')=>({file,title,bpm:BPM,author:'DeadLane',gain:.34,version});
const dusk=(name,title)=>instrument('dusk-'+name+'.mp3',title,'0.43');
const road=(region,title,author)=>({...instrument('rush-'+region+'.mp3',title,'0.50'),author,gain:.32});
export const MUSIC_TRACKS=Object.freeze({
 menu:{file:'technovillain.mp3',title:'Technovillain',author:'Joth',bpm:121,gain:.34,version:'0.40'},
 classic:{file:'the-rush-classic.mp3',title:'The Rush',author:'tebruno99',bpm:BPM,gain:.34,version:'0.47'},
 'rush-desert':road('desert','A Flawless Getaway','vitalezzz'),
 'rush-snow':road('snow','Singularity (Action)','vitalezzz'),
 'rush-jungle':road('jungle','Chase!','Wolfgang_'),
 'rush-forest':road('forest','Neural Malfunction','vitalezzz'),
 backing:{...instrument('the-rush.mp3','The Rush (DeadLane mix)'),author:'DeadLane / tebruno99'},
 game:instrument('afterglow.mp3','Afterglow'),
 desert:instrument('sunstrike.mp3','Sunstrike'),
 snow:instrument('white-current.mp3','White Current'),
 jungle:instrument('green-pulse.mp3','Green Pulse'),
 forest:instrument('hollow-crown.mp3','Hollow Crown'),
 'dusk-backing':dusk('pulse','Dusk'),
 'dusk-game':dusk('city','Last Signal'),
 'dusk-desert':dusk('desert','Buried Sun'),
 'dusk-snow':dusk('snow','Black Ice'),
 'dusk-jungle':dusk('jungle','Undertow'),
 'dusk-forest':dusk('forest','Fallen Chapel')
});
export function musicURL(scene){
 const {file,version}=MUSIC_TRACKS[scene];
 return new URL('./assets/music/'+file+'?v='+version,import.meta.url).href;
}
export function musicForState({mode,wave=1,soundtrack}){
 if(mode!=='playing'&&mode!=='paused')return 'menu';
 const id=biomeForWave(wave).id;
 if(soundtrack!=='original'&&soundtrack!=='dusk')return id==='city'?'classic':'rush-'+id;
 const region=id==='city'?'game':id;
 return soundtrack==='original'?region:'dusk-'+region;
}
export function musicIntensity({baseInterval=.85,interval=baseInterval,wave=1,boss=false,crowd,danger=false,journey=false}={}){
 const upgrades=clamp((.85/Math.max(.05,baseInterval)-1)/(.85/.36-1));
 const cadence=clamp((.85/Math.max(.05,interval)-1)/2.4);
 const pace=.18+.49*(upgrades*.7+cadence*.3)+Math.min(.11,(wave-1)*.018);
 const pressure=.17*clamp(crowd?.level??0)+(boss ? .13 : 0)+(danger ? .15 : 0);
 return clamp(pace+(journey ? .28 : pressure));
}
export function musicMix(scene,intensity=0,mode='playing'){const active=scene!=='menu',i=clamp(intensity);return{gain:MUSIC_TRACKS[scene].gain*(mode==='paused'?.24:mode==='lost'?.5:1),cutoff:active?8500+i*6500:11000,rate:active?1+i*.06:1};}
export const musicTempo=(scene,intensity=0)=>MUSIC_TRACKS[scene].bpm*musicMix(scene,intensity).rate;

const ready=media=>!media.paused&&!media.seeking&&media.readyState>=3;
const isRoad=name=>name==='classic'||name?.startsWith('rush-');
export const backingFor=name=>!name||name==='menu'||isRoad(name)?null:name.startsWith('dusk-')?'dusk-backing':'backing';
const isRegion=name=>!!backingFor(name)&&name!==backingFor(name);

// Compare clocks circularly at the loop point.
function phaseError(clock,stem){
 const offset=clock.currentTime-stem.currentTime;
 return offset-Math.round(offset/LOOP_SECONDS)*LOOP_SECONDS;
}

export class AdaptiveMusic{
 constructor(ctx,destination){
  this.ctx=ctx;
  this.state={mode:'menu'};
  this.intensity=0;
  this.targetIntensity=0;
  this.foreground=true;
  this.tracks=new Map();
  this.lastTime=ctx.currentTime;
  this.destination=destination;
  this.timer=setInterval(()=>this.tick(),80);
 }
 track(scene){
  if(!this.tracks.has(scene)){
   const ctx=this.ctx;
   const media=new Audio();
   media.preload='none';
   if(scene==='menu')media.src=musicURL(scene);
   media.loop=true;
   media.preservesPitch=true;
   const source=ctx.createMediaElementSource(media),filter=ctx.createBiquadFilter(),bus=ctx.createGain();
   filter.type='lowpass';
   filter.frequency.value=11000;
   bus.gain.value=0;
   source.connect(filter);filter.connect(bus);bus.connect(this.destination);
   // A track can be created while another fade is in progress. Until
   // the new audio is ready, both ends of that earlier fade are silent here.
   const track={scene,media,source,filter,bus,power:0,from:0,to:0,level:0,seeks:0,error:null};
   this.tracks.set(scene,track);
   media.addEventListener('error',()=>{track.error='Music decode failed';});
  }
  return this.tracks.get(scene);
 }
 wanted(name){
  return name===this.current||name===backingFor(this.current);
 }
 async start(track){
  const {media,scene}=track;
  if(!this.foreground||!media.paused||track.starting||this.ctx.currentTime<(track.retryAt||0))return;
  track.starting=true;
  try{
   if(scene!=='menu'&&!track.url){
    // Hosts without byte-range support can silently rewind a streamed MP3
    // on seek. Keep the requested part compressed and locally seekable.
    const request=new AbortController();
    track.request=request;
    const response=await fetch(musicURL(scene),{signal:request.signal});
    if(!response.ok)throw Error('Music download failed: '+response.status);
    const blob=await response.blob();
    if(request.signal.aborted)return;
    track.url=URL.createObjectURL(blob);
    media.src=track.url;
    if(!this.foreground||!this.wanted(scene))return;
   }
   await media.play();
   track.error=null;
  }catch(error){
   if(error.name==='AbortError')return;
   track.error=error.message;
   track.retryAt=this.ctx.currentTime+3;
  }finally{
   track.request=null;
   track.starting=false;
  }
 }
 setState(state){
  this.state=state;
  this.targetIntensity=musicIntensity(state);
  const next=musicForState(state);
  if(this.current!==next){
   this.current=next;
   this.track(next).seeks=0;
   if(isRegion(next))this.track(backingFor(next)).seeks=0;
   // Cancel an obsolete download without cutting an audible tail.
   for(const [name,track] of this.tracks){
    if(!this.wanted(name)&&!track.power&&!track.level){
     track.request?.abort();
     track.media.pause();
    }
   }
  }
  this.startCurrent();
 }
 startCurrent(){
  if(isRegion(this.current))this.start(this.tracks.get(backingFor(this.current)));
  this.start(this.tracks.get(this.current));
 }
 aligned(track,clock){
  if(!ready(track.media))return false;
  if(!clock||track.power||track.seeks>=2||Math.abs(phaseError(clock,track.media))<=.04)return true;
  track.seeks++;
  track.media.currentTime=clock.currentTime;
  return false;
 }
 prepared(){
  const track=this.tracks.get(this.current);
  if(isRoad(this.current)&&isRoad(this.audible)){
   // Full tracks have different lengths. Cue the opening bar on the
   // outgoing downbeat grid without skipping into the middle of the song.
   const clock=this.tracks.get(this.audible).media;
   const phase=clock.currentTime%(4*60/BPM);
   return this.aligned(track,{currentTime:phase});
  }
  if(!isRegion(this.current))return ready(track.media);
  const rhythm=this.tracks.get(backingFor(this.current));
  const previous=this.tracks.get(backingFor(this.audible));
  // For a soundtrack change, cue BOTH parts to the current position. At a
  // region gate the rhythm is already playing, so only the new lead seeks.
  if(!this.aligned(rhythm,previous?.media))return false;
  if(track.error||track.media.error)return !isRegion(this.audible);
  return this.aligned(track,rhythm.media);
 }
 transition(t,rate){
  const previous=this.audible;
  this.audible=this.current;
  const betweenWorlds=previous&&previous!=='menu'&&this.current!=='menu';
  const sameScore=backingFor(previous)===backingFor(this.current);
  const gate=!!(betweenWorlds&&sameScore&&this.state.runRemaining>0);
  // Follow the run instead of ending the fade midway. Late downloads
  // still get at least a full bar, even if it runs into the next fight.
  // Start loading immediately. Keep the new part silent through the impact.
  const hold=gate ? Math.max(0,1.28-(this.state.runElapsed??0)) : 0;
  const duration=gate ? clamp(this.state.runRemaining-hold-.48,4*60/BPM,16*60/BPM)
    : betweenWorlds ? REGION_FADE_SECONDS/rate/(sameScore?1:2) : (previous ? .8 : .32);
  this.fade={start:t+hold,duration,gate};
  for(const [name,track] of this.tracks){
   track.from=track.power;
   track.to=Number(this.wanted(name));
  }
 }
 tick(){
  const t=this.ctx.currentTime,elapsed=Math.max(0,t-this.lastTime),dt=Math.min(.2,elapsed);
  this.lastTime=t;
  if(this.ctx.state!=='running'||!this.foreground||!this.current)return;
  const response=this.targetIntensity>this.intensity ? .46 : 1.55;
  this.intensity+=(this.targetIntensity-this.intensity)*(1-Math.exp(-dt/response));
  const mix=musicMix('backing',this.intensity,this.state.mode);
  const rate=this.tracks.get(backingFor(this.current)??this.current)?.media.preservesPitch?mix.rate:1;
  // A cancellation can settle after a fast reversal or a tab restore.
  this.startCurrent();
  if(this.current!==this.audible&&this.prepared())this.transition(t,rate);
  if(this.fade?.gate&&this.state.mode==='paused')this.fade.start+=elapsed;
  const fraction=this.fade?clamp((t-this.fade.start)/this.fade.duration):1;
  // Blend power, not amplitude. An interrupted fade starts at the current levels.
  const progress=this.fade?.gate?fraction*fraction*(3-2*fraction):fraction;
  const blend=progress===1?1:Math.sin(Math.PI*progress/2)**2;
  for(const [name,track] of this.tracks){
   const {media,bus,filter}=track;
   if(this.fade)track.power=track.from+(track.to-track.from)*blend;
   const waiting=this.wanted(name);
   if(!track.power&&!waiting&&!track.level){
    if(!media.paused&&t>=(track.retire??0))media.pause();
    continue;
   }
   const settings=!backingFor(name)?musicMix(name,this.intensity,this.state.mode):mix;
   const level=Math.sqrt(track.power)*settings.gain;
   if(Math.abs(level-track.level)>.0001||(!level&&track.level)){
    bus.gain.setTargetAtTime(level,t,.06);
    track.level=level;
    if(!level)track.retire=t+.28;
   }
   filter.frequency.setTargetAtTime(settings.cutoff,t,.5);
   let speed=name==='menu'?1:rate;
   const clock=this.tracks.get(backingFor(name))?.media;
   if(isRegion(name)&&track.power&&ready(media)&&ready(clock)){
    // Correct small browser clock drift gently. Re-seek only after a real stall.
    const delta=phaseError(clock,media);
    if(Math.abs(delta)>.18&&t>=(track.correctAfter??0)){
     media.currentTime=clock.currentTime;
     track.correctAfter=t+1.5;
    }else if(Math.abs(delta)>.025)speed+=clamp(delta*.25,-.018,.018);
   }
   if(Math.abs(media.playbackRate-speed)>.001)media.playbackRate=speed;
  }
  if(fraction===1)this.fade=null;
 }
 setForeground(value){
  this.foreground=!!value;
  this.lastTime=this.ctx.currentTime;
  for(const [name,track] of this.tracks){
   if(!value)track.media.pause();
   else if(track.power||this.wanted(name))this.start(track);
  }
 }
 get beat(){
  if(!this.foreground||this.state.mode!=='playing'||this.ctx.state!=='running')return null;
  if(!this.audible||this.audible==='menu')return null;
  const clock=this.tracks.get(backingFor(this.audible)??this.audible)?.media;
  return clock&&ready(clock)?beatAt(clock.currentTime,clock.playbackRate,MUSIC_TRACKS[this.audible].bpm):null;
 }
 get diagnostics(){
  const scene=this.current||'menu';
  return {scene,title:MUSIC_TRACKS[scene].title,bpm:+musicTempo(scene,this.intensity).toFixed(1),
   intensity:+this.intensity.toFixed(3),tracks:[...this.tracks.values()].filter(t=>!t.media.paused).length,voices:0,
   media:[...this.tracks].map(([name,t])=>({scene:name,ready:t.media.readyState,playing:!t.media.paused,
    level:+t.level.toFixed(4),time:+t.media.currentTime.toFixed(3),pitchPreserved:t.media.preservesPitch,error:t.error}))};
 }
 dispose(){
  clearInterval(this.timer);
  this.foreground=false;
  for(const t of this.tracks.values()){
   t.request?.abort();
   t.media.pause();
   t.media.removeAttribute('src');
   t.media.load();
   if(t.url)URL.revokeObjectURL(t.url);
   t.source.disconnect();t.filter.disconnect();t.bus.disconnect();
  }
  this.tracks.clear();
 }
}
