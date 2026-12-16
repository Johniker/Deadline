// Original, deterministic sound design. One short sound represents a squad volley.
export const SHOT_SPECS=Object.freeze({
  rifle:{duration:.135,gain:.24,cooldown:.075,cutoff:4600},
  machine:{duration:.115,gain:.20,cooldown:.06,cutoff:3900},
  plasma:{duration:.22,gain:.22,cooldown:.11,cutoff:3500},
  rocket:{duration:.34,gain:.29,cooldown:.17,cutoff:1800},
  rail:{duration:.18,gain:.22,cooldown:.12,cutoff:4600},
  tesla:{duration:.23,gain:.21,cooldown:.11,cutoff:3200},
  nova:{duration:.32,gain:.24,cooldown:.16,cutoff:2400}
});
function noiseSource(seed){let state=seed>>>0;return()=>{state=(1664525*state+1013904223)>>>0;return state/2147483648-1;};}
function finish(samples,sampleRate,peak=.76){
  // Remove subsonic/DC energy and taper both ends; no clicks or full-scale peaks.
  const a=Math.exp(-2*Math.PI*48/sampleRate);let previous=0,filtered=0,max=0;
  for(let i=0;i<samples.length;i++){const value=a*(filtered+samples[i]-previous);previous=samples[i];filtered=value;const fade=Math.min(1,i/(sampleRate*.0007),(samples.length-1-i)/(sampleRate*.012));samples[i]=value*Math.max(0,fade);max=Math.max(max,Math.abs(samples[i]));}
  if(max)for(let i=0;i<samples.length;i++)samples[i]*=peak/max;
  return samples;
}
export function makeShot(kind='rifle',variant=0,sampleRate=44100){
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
      phase+=2*Math.PI*(55+85*Math.exp(-t*29))*tuning/sampleRate;
      const air=(1-Math.exp(-t*180))*Math.exp(-t*19);
      value=low*air*2.5+Math.sin(phase)*.24*Math.exp(-t*22);
    }else{
      const machine=kind==='machine',tail=machine?.014:.022;
      phase+=2*Math.PI*(70+(machine?110:170)*Math.exp(-t*80))*tuning/sampleRate;
      const crack=Math.exp(-t/tail)+(machine&&t>.027?.48*Math.exp(-(t-.027)/.011):0);
      const bolt=t>.052?Math.exp(-(t-.052)/.007)*.12:0;
      value=low*(1.3*crack+bolt)+Math.sin(phase)*.25*Math.exp(-t*42);
    }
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
