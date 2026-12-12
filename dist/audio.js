export const VOICE_BANK=Array.from({length:8},(_,i)=>({roar:`boss-${i+1}.wav`,attack:`boss-attack-${i+1}.wav`,death:'boss-death.wav'}));
export class AudioEngine{
  get enabled(){return this._enabled;}
  set enabled(value){this._enabled=!!value;if(this.master)this.master.gain.setTargetAtTime(this._enabled?.65:0,this.ctx.currentTime,.015);}
  constructor(){this.enabled=true;this.lastShot=0;this.buffers={};const names=[...new Set(VOICE_BANK.flatMap(b=>Object.values(b)))];this.raw=Promise.all(names.map(async name=>{const r=await fetch(new URL(`./assets/sfx/${name}?v=0.10`,import.meta.url));if(!r.ok)throw Error('Voice load failed: '+name);return[name,await r.arrayBuffer()];})).catch(error=>{console.warn(error);return[];});}
  unlock(){if(!this.ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){this.ctx=new Audio();this.master=this.ctx.createGain();this.master.gain.value=this.enabled?.65:0;const compressor=this.ctx.createDynamicsCompressor();compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=5;this.master.connect(compressor);compressor.connect(this.ctx.destination);this.decoded=this.raw.then(files=>Promise.all(files.map(async([name,b])=>[name,await this.ctx.decodeAudioData(b)]))).then(entries=>this.buffers=Object.fromEntries(entries)).catch(error=>console.warn(error));}}if(this.ctx?.state==='suspended')this.ctx.resume().catch(()=>{});}
  tone(freq,duration,gain=.05,type='sine',end=freq){if(!this.enabled||!this.ctx)return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration);}
  async voice(index=0,mode='roar'){
    if(!this.enabled||!this.ctx)return false;await this.decoded;if(!this.enabled||this.ctx.state!=='running')return false;const file=VOICE_BANK[index%8]?.[mode],buffer=this.buffers[file];if(!buffer)return false;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),t=this.ctx.currentTime;source.buffer=buffer;source.playbackRate.value=1;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(mode==='attack'?.36:mode==='death'?.4:.52,t+.012);source.connect(gain);gain.connect(this.master);
    if(this.activeVoice){const previous=this.activeVoice;previous.gain.gain.cancelScheduledValues(t);previous.gain.gain.setTargetAtTime(.001,t,.025);try{previous.source.stop(t+.09);}catch{}}
    this.activeVoice={source,gain};source.onended=()=>{if(this.activeVoice?.source===source)this.activeVoice=null;source.disconnect();gain.disconnect();};source.start(t);return{file,duration:buffer.duration};
  }
  event(e){
    if(e.type==='boss')this.voice(e.voice);
    if(e.type==='warning')this.voice(e.voice,'attack');
    if(e.type==='kill'&&e.kind==='boss')this.voice(e.voice,'death');
    if(e.type==='shoot'){const t=this.ctx?.currentTime||0;if(t-this.lastShot>.12){this.lastShot=t;if(e.kind==='plasma')this.tone(420,.1,.025,'sine',180);else if(e.kind==='rocket')this.tone(85,.14,.035,'sawtooth',28);else this.tone(e.kind==='machine'?190:155,.055,.022,'triangle',55);}}
    if(e.type==='kill'&&e.kind!=='boss')this.tone(80,.07,.025,'triangle',32);
    if(e.type==='weaponDrop'){this.tone(170,.17,.055,'triangle',65);setTimeout(()=>this.tone(900,.1,.025,'sine',250),100);}
    if(e.type==='pickup'){this.tone(520,.15,.06,'sine',780);setTimeout(()=>this.tone(780,.15,.04,'sine',1040),80);}
    if(e.type==='hurt'||e.type==='slam')this.tone(65,.2,.06,'sawtooth',28);
    if(e.type==='finish')this.tone(160,.45,.05,'triangle',50);
  }
}
