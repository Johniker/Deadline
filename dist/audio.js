export class AudioEngine{
  get enabled(){return this._enabled;}
  set enabled(value){this._enabled=!!value;if(this.master)this.master.gain.setTargetAtTime(this._enabled?.65:0,this.ctx.currentTime,.015);}
  constructor(){this.enabled=true;this.lastShot=0;this.buffers=[];this.raw=Promise.all(Array.from({length:8},(_,i)=>fetch(new URL(`./assets/sfx/boss-${i+1}.wav`,import.meta.url)).then(r=>{if(!r.ok)throw Error('voice');return r.arrayBuffer();}))).catch(()=>[]);}
  unlock(){if(!this.ctx){const Audio=window.AudioContext||window.webkitAudioContext;if(Audio){this.ctx=new Audio();this.master=this.ctx.createGain();this.master.gain.value=.65;const compressor=this.ctx.createDynamicsCompressor();compressor.threshold.value=-16;compressor.knee.value=18;compressor.ratio.value=5;this.master.connect(compressor);compressor.connect(this.ctx.destination);this.decoded=this.raw.then(files=>Promise.all(files.map(b=>this.ctx.decodeAudioData(b)))).then(buffers=>this.buffers=buffers).catch(()=>{});}}if(this.ctx?.state==='suspended')this.ctx.resume().catch(()=>{});}
  tone(freq,duration,gain=.05,type='sine',end=freq){if(!this.enabled||!this.ctx)return;const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+duration);}
  async voice(index=0,mode='roar'){
    if(!this.enabled||!this.ctx)return;await this.decoded;if(!this.enabled||this.ctx.state!=='running')return;const buffer=this.buffers[index%8];if(!buffer)return;
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),t=this.ctx.currentTime;source.buffer=buffer;source.playbackRate.value=mode==='attack'?1.22:mode==='death'?.7:1;gain.gain.setValueAtTime(mode==='attack'?.2:mode==='death'?.3:.48,t);source.connect(gain);gain.connect(this.master);
    const duration=mode==='attack'?.62:mode==='death'?1.55:buffer.duration;gain.gain.setTargetAtTime(.001,t+duration-.2,.09);source.start(t,mode==='attack'?.3:0,duration);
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
