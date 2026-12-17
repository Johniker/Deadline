import {landmarkPlantings} from './landmark-layout.js?v=0.29';
import {avoidFeatures} from './terrain-shape.js?v=0.29';
const random=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// Composition is a sequence of irregular islands and open clearings, rather than a border row.
export function natureLayout(kind){
 const result=[],base={desert:1700,snow:3900,jungle:6200,forest:8400}[kind]||6200;
 function put(type,x,z,seed,size){const radius=type==='palm'||type==='pine'||type==='oak'||type==='sapling'?size*.65:type==='rock'?size*1.12:type==='plant'?.95:.65;x=Math.sign(x)*Math.max(Math.abs(x),8.15+radius);const p={type,x,z,seed,size,radius};result.push(avoidFeatures(kind,p));}
 for(const side of [-1,1])for(let group=0;group<7;group++){
  const seed=base+group*97+side*317,z=17-(group+.12+random(seed)*.72)*34,x=side*(14+random(seed+1)*16),spread=3+random(seed+2)*4;
  const trees=kind==='desert'?1+Math.floor(random(seed+3)*3):3+Math.floor(random(seed+3)*3);
  for(let i=0;i<trees;i++){const n=seed+i*13,a=random(n+7)*Math.PI*2,r=Math.sqrt(random(n+8))*spread,type=kind==='desert'?'palm':kind==='snow'?'pine':kind==='forest'?'oak':random(n+9)<.24?'palm':'oak',height=kind==='snow'?5+random(n+10)*5.5:kind==='desert'?5.2+random(n+10)*3.2:6.5+random(n+10)*5.2;put(type,x+Math.cos(a)*r,z+Math.sin(a)*r*1.4,n,height);}
  const rocks=2+Math.floor(random(seed+19)*3);
  for(let i=0;i<rocks;i++){const n=seed+200+i*11;put('rock',x+side*(random(n)-.3)*spread*2,z+5+random(n+1)*10,n,.65+random(n+2)*2.5);}
  // Desert plants belong to a few palm islands; the dunes in between stay empty.
  if(kind==='snow')for(let i=0;i<5;i++){const n=seed+350+i*31,a=random(n)*Math.PI*2,r=1+random(n+1)*4;put('sapling',x+Math.cos(a)*r,z+Math.sin(a)*r*1.6,n,1.3+random(n+2)*1.6);}
  const plants=kind==='snow'?0:kind==='desert'?2:5+Math.floor(random(seed+21)*5);
  for(let i=0;i<plants;i++){const n=seed+400+i*17,a=random(n)*Math.PI*2,r=random(n+1)*(spread+2);put('plant',x+Math.cos(a)*r,z+Math.sin(a)*r*1.7,n,.55+random(n+2)*.65);}
  if(kind!=='snow')for(let i=0;i<(kind==='desert'?5:15);i++){const n=seed+700+i*19,a=random(n)*Math.PI*2,r=random(n+1)*(spread+3);put('grass',x+Math.cos(a)*r,z+Math.sin(a)*r*1.5,n,.6+random(n+2)*1.3);}
  // Small asymmetric roadside outcrops punctuate the clearings without lining the road.
  if(random(seed+33)>.35){const pz=z+9+random(seed+34)*10,px=side*(9.5+random(seed+35)*2.5);for(let i=0;i<2+Math.floor(random(seed+36)*3);i++){const n=seed+900+i*23;put(i===0?'rock':kind==='snow'?'rock':'plant',px+side*random(n)*1.8,pz+(random(n+1)-.5)*5,n,.35+random(n+2)*.75);}if(kind==='snow')put('sapling',px+side*1.3,pz+1,seed+1100,1.7+random(seed+111)*.9);}
 }
 if(kind==='jungle')for(const side of [-1,1])for(let i=0;i<10;i++){const seed=base+9000+i*83+side*167,z=-39-i*12.7;for(let j=0;j<3;j++){const n=seed+j*29;put(j===2&&i%3===0?'palm':'oak',side*(19+j*6+random(n)*3),z+(random(n+1)-.5)*9,n,8+random(n+2)*5);}for(let j=0;j<9;j++){const n=seed+300+j*17;put(j%3?'plant':'grass',side*(11+random(n)*13),z+(random(n+1)-.5)*13,n,.8+random(n+2)*.7);}}
 if(kind==='forest')for(const side of [-1,1])for(let i=0;i<17;i++){
  const n=base+4000+i*79+side*237,z=-36-i*8+random(n)*5;
  put('oak',side*(14+random(n+1)*4),z,n,8+random(n+2)*5);
  put('oak',side*(22+random(n+3)*11),z+2,n+19,12+random(n+4)*8);
  put('oak',side*(36+random(n+5)*9),z-3,n+33,17+random(n+6)*9);
  for(let j=0;j<3;j++)put('plant',side*(10+random(n+j)*6),z+j*1.6,n+j,1+random(n+j)*.5);
 }
 for(const p of landmarkPlantings(kind))put(p.type,p.x,p.z,p.seed,p.size);
 for(const p of result.filter(p=>['oak','palm','pine','sapling'].includes(p.type))){const original=p.z,rocks=result.filter(p=>p.type==='rock');for(let attempt=0;attempt<100;attempt++){if(attempt===25||attempt===50||attempt===75)p.x+=Math.sign(p.x)*2.5;p.z=original+(attempt?Math.ceil(attempt/2)*1.5*(attempt%2?1:-1):0);avoidFeatures(kind,p);if(rocks.every(r=>Math.hypot(p.x-r.x,p.z-r.z)>r.radius+p.size*.085+.28))break;}}
 return result;
}
