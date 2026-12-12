import fs from 'node:fs';
// Original sound design: voiced growls, noisy breath and moving formants. No samples.
const profiles=[
  {f:65,form:[430,1020,1900],length:1.75,rasp:.3,wobble:27},
  {f:46,form:[290,750,1420],length:2.05,rasp:.4,wobble:19},
  {f:80,form:[600,1450,2650],length:1.65,rasp:.55,wobble:38},
  {f:158,form:[920,2300,3700],length:1.55,rasp:.45,wobble:55},
  {f:52,form:[350,850,1700],length:1.9,rasp:.65,wobble:13},
  {f:91,form:[570,1550,3100],length:2,rasp:.6,wobble:43},
  {f:70,form:[390,1200,2400],length:1.85,rasp:.5,wobble:22},
  {f:39,form:[270,650,1600],length:2.15,rasp:.5,wobble:17}
];
const sr=22050;
function filter(freq,q){const w=2*Math.PI*freq/sr,alpha=Math.sin(w)/(2*q),a0=1+alpha;return{b0:alpha/a0,b2:-alpha/a0,a1:-2*Math.cos(w)/a0,a2:(1-alpha)/a0,x1:0,x2:0,y1:0,y2:0};}
function tick(f,x){const y=f.b0*x+f.b2*f.x2-f.a1*f.y1-f.a2*f.y2;f.x2=f.x1;f.x1=x;f.y2=f.y1;f.y1=y;return y;}
fs.mkdirSync(new URL('../dist/assets/sfx/',import.meta.url),{recursive:true});
for(const[index,p]of profiles.entries()){
  const n=Math.floor(sr*p.length),samples=new Float32Array(n),bands=p.form.map(f=>filter(f,2.1)),subfilter=filter(120,1),hissfilter=filter(3400,1.1);let phase=0,seed=1009+index*997,noise=0,max=0;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296*2-1;};
  for(let i=0;i<n;i++){
    const t=i/sr,u=t/p.length,env=Math.min(1,t/.12)*Math.min(1,(p.length-t)/.4)*(Math.sin(Math.PI*u)**.35),f=p.f*(1.55-.65*u)*(1+.045*Math.sin(t*p.wobble)+.012*random());phase+=f/sr;
    noise=.82*noise+.18*random();let voice=0;for(let k=1;k<=25;k++)voice+=Math.sin(2*Math.PI*phase*k+.15*Math.sin(t*37+k))/k**1.05;
    const raw=voice*(.6+.4*Math.sin(t*14+index)**2)+noise*p.rasp*5,form=bands.reduce((sum,b,j)=>sum+tick(b,raw)*(j===0?2.8:j===1?2:1.3),0),sub=tick(subfilter,Math.sin(phase*Math.PI)),hiss=tick(hissfilter,random())*p.rasp;
    const bubble=index===4?(1+.4*Math.sin(t*31)*Math.sin(t*17)):1,shred=index===3?Math.sin(phase*Math.PI*3)*.08:0,y=Math.tanh((form+sub*.7+hiss*.12+shred)*2.1)*env*bubble;
    samples[i]=y;max=Math.max(max,Math.abs(y));
  }
  const b=Buffer.alloc(44+n*2);b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(sr,24);b.writeUInt32LE(sr*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(samples[i]/max*.82*32767),44+i*2);
  fs.writeFileSync(new URL(`../dist/assets/sfx/boss-${index+1}.wav`,import.meta.url),b);
}
console.log('Eight original boss voices generated.');
