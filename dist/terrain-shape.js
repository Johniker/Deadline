import * as T from './vendor/three.module.js';
import {OASIS,FROZEN_POND,CLEARINGS} from './landmark-layout.js?v=0.28';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export const MARSHES=Object.freeze([{x:-23,z:-82,rx:6.5,rz:9,seed:1},{x:25,z:-87,rx:7.5,rz:9,seed:2},{x:-30,z:-113,rx:8,rz:10,seed:3},{x:25,z:-123,rx:6.7,rz:10,seed:4},{x:-48,z:-98,rx:7.3,rz:10,seed:5}].map(Object.freeze));
export function marshRadius(angle,seed){return 1+Math.sin(angle*3+seed)*.075+Math.cos(angle*5-seed)*.035;}
export function marshDistance(p,x,z){const dx=(x-p.x)/p.rx,dz=(z-p.z)/p.rz;return Math.hypot(dx,dz)/marshRadius(Math.atan2(dz,dx),p.seed);}
export function baseTerrainHeight(kind,x,z){const edge=Math.min(1,Math.max(0,(Math.abs(x)-8.5)/15)),waves=Math.sin(x*.067+z*.037)*.55+Math.sin(z*.09-x*.034)*.3+Math.sin(x*.15+z*.11)*.15,detail=kind==='desert'?0:Math.sin(x*.57+z*.31)*Math.sin(z*.43-x*.27)*.11;return(kind==='desert'?3.8+waves*5.5:kind==='snow'?2.8+waves*4:1+waves*2+detail)*edge-.5+(kind==='jungle'?smooth(28,64,Math.abs(x))*(8+Math.sin(z*.042+x*.05)*2):0);}
const basins={jungle:MARSHES,desert:Object.freeze([OASIS]),snow:Object.freeze([FROZEN_POND])};
const empty=Object.freeze([]);
export const basinsFor=kind=>basins[kind]||empty;
export const basinWaterY=(kind,p)=>baseTerrainHeight(kind,p.x,p.z)-.34;
export const marshWaterY=p=>basinWaterY('jungle',p);
export function terrainHeight(kind,x,z){let y=baseTerrainHeight(kind,x,z);for(const p of basinsFor(kind)){const d=marshDistance(p,x,z);if(d<1.32)y=y*(smooth(.72,1.32,d))+(basinWaterY(kind,p)-.42)*(1-smooth(.72,1.32,d));}for(const c of CLEARINGS)if(c.kind===kind){const d=Math.hypot((x-c.x)/c.rx,(z-c.z)/c.rz);y=T.MathUtils.lerp(baseTerrainHeight(kind,c.x,c.z),y,smooth(.7,1.3,d));}return y;}
export function avoidMarsh(p){if(!['oak','palm','pine','sapling','rock'].includes(p.type))return p;for(const m of MARSHES){const dx=(p.x-m.x)/(m.rx*1.12+p.radius),dz=(p.z-m.z)/(m.rz*1.12+p.radius);if(Math.hypot(dx,dz)<1.07)p.x=m.x+Math.sign(m.x)*(m.rx*1.12+p.radius+1.2);}return p;}

// Retain the original central grid; the two outer columns continue hills to the ground boundary.
export const TERRAIN_X=Object.freeze([-165,-147.5,...Array.from({length:81},(_,i)=>-130+i*260/80),147.5,165]);
export const TERRAIN_Z_STEP=470/144;
export function terrainSurfaceHeight(kind,x,z){
 if(Math.abs(x)>165||z< -430||z>40)return -3.35;
 let ix=0;while(ix<TERRAIN_X.length-2&&x>TERRAIN_X[ix+1])ix++;
 const iz=Math.min(143,Math.max(0,Math.floor((z+430)/TERRAIN_Z_STEP))),xx=TERRAIN_X[ix],right=TERRAIN_X[ix+1],zz=-430+iz*TERRAIN_Z_STEP,u=(x-xx)/(right-xx),v=(z-zz)/TERRAIN_Z_STEP;
 const lb=terrainHeight(kind,xx,zz),rb=terrainHeight(kind,right,zz),lt=terrainHeight(kind,xx,zz+TERRAIN_Z_STEP),rt=terrainHeight(kind,right,zz+TERRAIN_Z_STEP);
 return v>=u?lt*(v-u)+rt*u+lb*(1-v):lb*(1-u)+rt*v+rb*(u-v);
}
// All changes in slope along a clipped grid edge, including the diagonal through each cell.
export function terrainCutXs(z){const v=((z+430)/TERRAIN_Z_STEP)%1;return [...TERRAIN_X,...TERRAIN_X.slice(0,-1).map((x,i)=>x+(TERRAIN_X[i+1]-x)*((v+1)%1))];}

const surfaceNormals=new Map();
export function terrainSurfaceNormal(kind,x,z){
 if(!surfaceNormals.has(kind)){const g=new T.PlaneGeometry(330,470,TERRAIN_X.length-1,144),p=g.attributes.position;for(let i=0;i<p.count;i++){const xx=TERRAIN_X[i%TERRAIN_X.length],zz=p.getY(i)-195;p.setXYZ(i,xx,terrainHeight(kind,xx,zz),zz);}for(let i=0;i<g.index.count;i+=3){const a=g.index.array[i+1];g.index.array[i+1]=g.index.array[i+2];g.index.array[i+2]=a;}g.computeVertexNormals();surfaceNormals.set(kind,g.attributes.normal.array.slice());g.dispose();}
 let ix=0;while(ix<TERRAIN_X.length-2&&x>TERRAIN_X[ix+1])ix++;const iz=Math.min(143,Math.max(0,Math.floor((z+430)/TERRAIN_Z_STEP))),u=(x-TERRAIN_X[ix])/(TERRAIN_X[ix+1]-TERRAIN_X[ix]),v=(z+430)/TERRAIN_Z_STEP-iz,row=144-iz,nx=TERRAIN_X.length,n=surfaceNormals.get(kind),at=(i,j)=>new T.Vector3().fromArray(n,(j*nx+i)*3),lb=at(ix,row),rb=at(ix+1,row),lt=at(ix,row-1),rt=at(ix+1,row-1);return(v>=u?lt.multiplyScalar(v-u).addScaledVector(rt,u).addScaledVector(lb,1-v):lb.multiplyScalar(1-u).addScaledVector(rt,v).addScaledVector(rb,u-v)).normalize();
}

export function avoidFeatures(kind,p){if(kind==='jungle')return avoidMarsh(p);for(const b of [...basinsFor(kind),...CLEARINGS.filter(c=>c.kind===kind)]){const d=Math.hypot((p.x-b.x)/(b.rx*1.4+p.radius),(p.z-b.z)/(b.rz*1.4+p.radius));if(d<1.04)p.x=b.x+Math.sign(b.x)*(b.rx*1.4+p.radius+1.5);}return p;}
