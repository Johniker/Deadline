// Original, deterministic sound design. One short sound represents a squad volley.
export const SHOT_SPECS=Object.freeze({
  rifle:{duration:.29,gain:.172,cooldown:.075,cutoff:4600},
  machine:{duration:.29,gain:.125,cooldown:.035,cutoff:3900},
  plasma:{duration:.19,gain:.155,cooldown:.055,cutoff:3500},
  rocket:{duration:.245,gain:.198,cooldown:.055,cutoff:2450},
  rail:{duration:.18,gain:.158,cooldown:.055,cutoff:4600},
  tesla:{duration:.21,gain:.138,cooldown:.055,cutoff:3200},
  nova:{duration:.25,gain:.151,cooldown:.055,cutoff:2400}
});
function noiseSource(seed){let state=seed>>>0;return()=>{state=(1664525*state+1013904223)>>>0;return state/2147483648-1;};}
function finish(samples,sampleRate,peak=.76){
  // Remove subsonic/DC energy and taper both ends; no clicks or full-scale peaks.
  const a=Math.exp(-2*Math.PI*48/sampleRate);let previous=0,filtered=0,max=0;
  for(let i=0;i<samples.length;i++){const value=a*(filtered+samples[i]-previous);previous=samples[i];filtered=value;const fade=Math.min(1,i/(sampleRate*.0007),(samples.length-1-i)/(sampleRate*.012));samples[i]=value*Math.max(0,fade);max=Math.max(max,Math.abs(samples[i]));}
  if(max)for(let i=0;i<samples.length;i++)samples[i]*=peak/max;
  return samples;
}
// The B sketch, baked into mono buffers once. Reflections and the second
// squad voice share one source even when thirty soldiers fire together.
export function makeBattleCue(kind,variant=0,rate=24000){
  const pi=Math.PI*2;
  const noise=noiseSource(911+variant*179+kind.charCodeAt(0)*7919);
  const rnd=()=>.5+.5*noise();
  function sample(duration,fn){
   const out=new Float32Array(Math.ceil(duration*rate));for(let i=0;i<out.length;i++)out[i]=fn(i/rate,i)*Math.min(1,i/9,(out.length-i)/120);return out;
  }
  const env=(t,attack,decay)=>t<0?0:Math.min(t/attack,1)*Math.exp(-t/decay);
  const tone=(t,f)=>Math.sin(pi*t*f);
  function swoop(t,f1,f2,k){return Math.sin(pi*(t*f2+(f1-f2)*k*(1-Math.exp(-t/k))));}
  const filt=(hz)=>{let v=0,a=1-Math.exp(-pi*hz/rate);return s=>v+=a*(s-v)};
  function crack(machine=false){
   const f=.90+rnd()*.20,air=filt(5300),body=filt(1050),lo=filt(380),metal=filt(7500),rattle=filt(3500);
   const start=.019+rnd()*.008,clap=.041+rnd()*.01;
   return sample(.29,(s)=>{
     const t=s*f,n=noise(),b=body(n),bass=lo(b),h=air(n)-b;
     const hit=(h*1.75+b*.65)*env(t,.00023,.0047)+(machine ? .68:.90)*(3.1*b+1.62*bass)*env(t,.00045,machine ? .012:.018);
     const transient=swoop(t,machine?320:275,machine?126:96,.006)*.47*env(t,.00075,.017);
     const detail=.18*swoop(t,1030,580,.004)*env(t,.00014,.005);
     const q=t-start,v=t-clap;
     const clicks=(metal(noise())*.74+tone(q,1837)*.14+tone(q,2140)*.05)*env(q,.00045,.0034)+(rattle(noise())*.63+.11*tone(v,840))*env(v,.00029,.0046);
     const tail=(h*.095+1.55*bass+1.35*b)*env(t,.008,.055);
     return Math.tanh((hit+transient+clicks+detail+tail)*1.5)*.8;
   });
  }
  function knock(low){
   const filter=filt(low?730:2800),fl=filt(300);return sample(.17,t=>{
    const mid=filter(noise()),l=fl(mid);
    return ((low?3.7:1.75)*mid+l*1.5)*env(t,.0005,.014)+swoop(t,low?209:497,low?65:127,.008)*env(t,.0007,.029)*.43;
   });
  }
  function chime(index){
   const f=[587.33,659.26,739.99,880,987.77][index],tick=filt(3400);
   return sample(.405,t=>{
     const note=t+.0017*(1-Math.exp(-t/.008));
     const b=.50*tone(note,f)+.37*tone(note,2.001*f)+.107*tone(note,3.012*f)*Math.exp(-t/.061);
     return b*env(t,.006,index===4 ? .125:.061)+(.39*tick(noise())+.28*swoop(t,400,182,.012))*env(t,.0008,.018);
   });
  }
  // A soft low impact and a short two-note call. Both notes are rendered
  // together so a run of recruits never needs more than one voice per pickup.
  function rally(){
    const body=filt(860),edge=filt(4100);
    return sample(.395,t=>{
      const air=edge(noise()),low=body(air);
      const latch=(air-low)*.30*env(t,.0009,.014)+low*.84*env(t,.002,.034);
      const step=swoop(t,249,92,.018)*.39*env(t,.002,.031);
      const u=t-.074;
      const lead=(tone(t,518)+.46*tone(t,1036))*.52*env(t,.004,.045);
      // A small scoop into the upper note, with a warmer octave underneath.
      const p=u-.0019*(1-Math.exp(-Math.max(0,u)/.009));
      const call=.39*tone(p,616)+.38*tone(p,1232)+.18*tone(p,308)
                +.105*tone(p,620)+.08*tone(p,1848)*Math.exp(-t/.16);
      return Math.tanh(1.32*(latch+step+lead+call*env(u,.009,.094)));
    });
  }
  // Offline fallback for the checkpoint. Time the impact to the badge settling.
  function medal(){
    const air=filt(3100),body=filt(820);
    return sample(1.04,t=>{
      const n=air(noise()),low=body(n),u=t-.253;
      const sweep=(n-low)*.16*Math.max(0,1-Math.abs(u)/.23);
      const latch=(n-low)*(.38*env(t-.014,.001,.012)+.67*env(u,.001,.017)+.36*env(u-.036,.001,.012));
      if(u<0)return sweep+latch;
      const hit=(swoop(u,193,65.4,.02)+.42*tone(u,130.81))*env(u,.003,.121);
      const tail=(.21*tone(u,196)+.08*tone(u,392)+.28*low)*env(u,.041,.19);
      return Math.tanh(hit+latch+sweep+tail);
    });
  }
  function equip(){
   const f=filt(6700),l=filt(600);
   return sample(.51,t=>{
     const m=f(noise()),h=m-l(m);
     let v=.85*h*env(t,.03,.044);
     for(const [k,freq,w] of [[.013,730,.3],[.039,1500,.21],[.077,960,.18],[.091,2350,.12],[.106,1630,.1]]){
      const q=t-k;v+=w*(h*3*env(q,.00028,.0042)+tone(q,freq)*env(q,.0007,.04));
     }
     for(const [k,freq] of [[.099,440],[.135,659.26],[.177,880]])v+=.34*(tone(t,freq)+.26*tone(t,freq*2.005))*env(t-k,.005,.083);
     return v;
   })
  }
  const machine=kind==='machine';
  let data;
  if(kind==='join')data=rally();
  else if(kind==='medal')data=medal();
  else if(kind==='bonus')data=chime(variant);
  else if(kind==='equip')data=equip();
  else if(kind==='hit'||kind==='heavy')data=knock(kind==='heavy');
  else if(kind==='break'){
    data=crack(false);
    const thump=knock(true);
    for(let i=0;i<data.length;i++)data[i]=data[i]*.68+(thump[Math.floor(i*.7)]||0);
  }else{
    data=crack(machine);
    if(machine){
      const offset=Math.round((.012+.006*variant)*rate),second=crack(true);
      for(let i=offset;i<data.length;i++)data[i]+=.4*second[i-offset];
    }
    for(const [delay,gain] of [[.024,.127],[.043,.084],[.081,.057]]){
      const k=Math.round(delay*rate);
      for(let i=data.length-1;i>=k;i--)data[i]+=gain*data[i-k];
    }
  }
  return finish(data,rate);
}

export function makeShot(kind='rifle',variant=0,sampleRate=44100){
  if(kind==='rifle'||kind==='machine')return makeBattleCue(kind,variant,sampleRate);
  const spec=SHOT_SPECS[kind]||SHOT_SPECS.rifle,random=noiseSource(911+variant*179+Object.keys(SHOT_SPECS).indexOf(kind)*7919),samples=new Float32Array(Math.ceil(sampleRate*spec.duration));
  const alpha=1-Math.exp(-2*Math.PI*spec.cutoff/sampleRate),tuning=1+(variant-1)*.018;let low=0,phase=0;
  for(let i=0;i<samples.length;i++){
    const t=i/sampleRate;low+=alpha*(random()-low);let value;
    if(kind==='rail'){
      phase+=2*Math.PI*(225+1420*Math.exp(-t*82))*tuning/sampleRate;
      value=.37*Math.sin(phase)*Math.exp(-t*37)+1.2*low*Math.exp(-t*93)+.15*Math.sin(phase*1.52)*Math.exp(-t*28);
    }else if(kind==='tesla'){
      phase+=2*Math.PI*(325+185*Math.sin(t*90)+320*Math.exp(-t*26))*tuning/sampleRate;
      const pulses=.28+.72*Math.cos(t*82)**8;
      value=(low*.9+.29*Math.sin(phase+.45*Math.sin(phase*3)))*pulses*Math.exp(-t*14);
    }else if(kind==='nova'){
      phase+=2*Math.PI*(84+315*Math.exp(-t*32))*tuning/sampleRate;
      value=(Math.sin(phase)+.36*Math.sin(phase*2.52))*.36*Math.exp(-t*15)+low*.68*Math.exp(-t*19);
    }else if(kind==='plasma'){
      phase+=2*Math.PI*(170+510*Math.exp(-t*28))*tuning/sampleRate;
      value=(Math.sin(phase)+.22*Math.sin(phase*2.013))*.42*Math.exp(-t*23)+low*.20*Math.exp(-t*39);
    }else if(kind==='rocket'){
      // A sharp tube report followed by a short, pitched exhaust. The tail
      // clears enough room for the next launch at maximum fire rate.
      phase+=2*Math.PI*(68+265*Math.exp(-t*75))*tuning/sampleRate;
      const jet=(1-Math.exp(-t*110))*Math.exp(-t*22);
      const latch=(random()-low)*Math.exp(-t*245);
      value=Math.tanh(1.7*latch+low*(1.9*Math.exp(-t*95)+2.35*jet)
        +Math.sin(phase)*.72*Math.exp(-t*32));
    }else return makeShot('rifle',variant,sampleRate);
    samples[i]=value;
  }
  return finish(samples,sampleRate);
}
export function makeDrum(kind,sampleRate=44100){
  const duration={kick:.24,snare:.17,hat:.065,rim:.09}[kind]||.1,samples=new Float32Array(Math.ceil(duration*sampleRate)),random=noiseSource(191+kind.length*311);let phase=0,low=0;
  for(let i=0;i<samples.length;i++){
    const t=i/sampleRate,n=random();low+=.21*(n-low);
    if(kind==='kick'){phase+=2*Math.PI*(48+100*Math.exp(-t*42))/sampleRate;samples[i]=Math.sin(phase)*Math.exp(-t*23)+n*.06*Math.exp(-t*180);}
    else if(kind==='snare')samples[i]=(n-low)*Math.exp(-t*40)*.75+Math.sin(t*2*Math.PI*185)*Math.exp(-t*50)*.3;
    else if(kind==='hat')samples[i]=(n-low)*Math.exp(-t*90);
    else samples[i]=(Math.sin(t*2*Math.PI*920)*.6+Math.sin(t*2*Math.PI*1460)*.25)*Math.exp(-t*85)+n*.08*Math.exp(-t*100);
  }
  return finish(samples,sampleRate,.7);
}
// A soft, irregular shoe scuff for the aggregate crowd; never one voice per zombie.
export function makeShuffle(variant=0,sampleRate=44100){
  const samples=new Float32Array(Math.ceil(sampleRate*.22)),random=noiseSource(3721+variant*541);let low=0,mid=0;
  for(let i=0;i<samples.length;i++){const t=i/sampleRate,n=random();low+=(1-Math.exp(-2*Math.PI*750/sampleRate))*(n-low);mid+=(1-Math.exp(-2*Math.PI*2800/sampleRate))*(n-mid);const heel=Math.exp(-t*95),toe=t>.065?Math.exp(-(t-.065)*55):0,drag=Math.exp(-(((t-.10)/.05)**2));samples[i]=low*(heel*.8+toe*.45)+(mid-low)*drag*.13+Math.sin(2*Math.PI*(105+variant*8)*t)*Math.exp(-t*80)*.08;}
  return finish(samples,sampleRate,.65);
}
