import * as T from './vendor/three.module.js';
import {instances,transform as set,unlit} from './render-utils.js?v=0.29';
import {BALANCE} from './core.js?v=0.51';

// One textured quad replaces the sphere and box previously drawn for every
// rapid-fire projectile. The bright centre stays legible at phone resolutions.
export function tracerMaterial(machine){
  const c=document.createElement('canvas');
  c.width=32;c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,32,0);
  const edge=machine?'#ff6028':'#69bbff';
  for(const [x,a] of [[0,'00'],[.27,'88'],[.4,'ff'],[.6,'ff'],[.73,'88'],[1,'00']])
    g.addColorStop(x,x===.4||x===.6?'#fff9e0':edge+a);
  ctx.fillStyle=g;ctx.fillRect(0,0,32,64);
  ctx.globalCompositeOperation='destination-in';
  const tail=ctx.createLinearGradient(0,0,0,64);
  tail.addColorStop(0,'#0000');tail.addColorStop(.14,'#000');tail.addColorStop(.52,'#000');tail.addColorStop(1,'#0000');
  ctx.fillStyle=tail;ctx.fillRect(0,0,32,64);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return unlit(0xffffff,{map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false});
}

// A single instanced, vertex-coloured shell, and a tapered exhaust quad.
// Local +Y is the nose, rotated towards the far end of the road in flight.
export function rocketProjectile(){
  const rings=[
    [.096,-.38,0xff8426],[.14,-.27,0x443746],[.12,-.22,0xff5726],
    [.12,-.12,0xff922c],[.12,-.09,0xffedb5],[.12,.15,0xfff6df],
    [.12,.18,0xed4422],[.095,.27,0xff5523],[0,.46,0xffcf70]
  ];
  const shell=new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),8);
  const colors=[],tint=new T.Color();
  for(let i=0;i<shell.attributes.position.count;i++){
    tint.setHex(rings[i%rings.length][2]);
    colors.push(tint.r,tint.g,tint.b);
  }
  shell.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const canvas=document.createElement('canvas');
  canvas.width=32;canvas.height=96;
  const ctx=canvas.getContext('2d');
  // Paint from nozzle to tail, with a white-hot centre and orange edges.
  for(let y=0;y<96;y++){
    const u=y/96,r=11*(1-u)**.68;
    const g=ctx.createLinearGradient(16-r,0,16+r,0);
    for(const [x,c] of [[0,'#ff401000'],[.25,'#ff4a19'],[.5,u<.45?'#fffad1':'#ffb229'],[.75,'#ff4a19'],[1,'#ff401000']])g.addColorStop(x,c);
    ctx.globalAlpha=(1-u)**1.4;ctx.fillStyle=g;ctx.fillRect(0,y,32,1);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return {shell,exhaust:unlit(0xffffff,{map,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})};
}

const LIMIT=8,BLAST_LIMIT=12;
const gold=0xffb523,blue=0x38caff,fire=0xff5616;

// Two outlined gold chevrons, instanced only for the short promotion cue.
function rankBadge(){
  const positions=[],colors=[];
  for(const [w,h,color] of [[.45,.235,0x112036],[.38,.115,0xffdc54]]){
    const c=new T.Color(color);
    for(const y of [.23,-.025])for(const side of [-1,1]){
      const x=w*side;
      const top=y+h/2,end=top-w*.54;
      for(const [u,v] of [[0,top],[x,end],[0,top-h],[0,top-h],[x,end],[x,end-h]]){
        positions.push(u,v,0);colors.push(c.r,c.g,c.b);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}

export class BattleLights{
  constructor(scene,texture,reducedMotion){
    this.reducedMotion=reducedMotion;
    this.bursts=[];this.blasts=[];
    this.promoting=new Map();
    const badgeMaterial=unlit(0xffffff,{vertexColors:true,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false,transparent:true});
    badgeMaterial.forceSinglePass=true;
    this.badges=instances(rankBadge(),badgeMaterial,BALANCE.maxSquad,scene,1,false);
    this.badges.renderOrder=5;
    this.color=new T.Color();
    this.equipAge=Infinity;
    const opts={transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending};
    this.rings=instances(new T.RingGeometry(.8,1,24),unlit(0xffffff,opts),BALANCE.maxSquad+LIMIT+BLAST_LIMIT,scene,1,false);
    this.halos=instances(new T.PlaneGeometry(1,1),unlit(0xffffff,{...opts,map:texture}),BALANCE.maxSquad+LIMIT+BLAST_LIMIT+4,scene,1,false);
  }
  burst(x,z,color,radius,duration){
    if(this.bursts.length>=LIMIT)this.bursts.shift();
    this.bursts.push({x,z,color,radius,duration,age:0});
  }
  blast(x,z,radius,kind){
    if(this.blasts.some(b=>b.age<.075&&Math.abs(b.x-x)<1&&Math.abs(b.z-z)<1))return false;
    if(this.blasts.length>=BLAST_LIMIT)this.blasts.shift();
    this.blasts.push({x,z,radius,age:0,color:kind==='nova'?0xffdf46:0xff6a14});
    return true;
  }
  event(e){
    if(e.type==='start'){this.bursts.length=this.blasts.length=0;this.promoting.clear();this.equipAge=Infinity;}
    if(e.type==='targetBroken'&&e.kind==='squad')this.burst(e.x,e.z,e.reward?.type==='veteran'?gold:blue,1.96,.29);
    if(e.type==='pickup'&&e.promotion)this.promoting.set(e.promotion.slot,{age:0,rank:e.promotion.rank});
    if(e.type==='weaponDrop')this.burst(e.x,e.z,fire,2.52,.38);
    if(e.type==='pickup'&&e.kind==='weapon')this.equipAge=0;
    if(e.type==='kill'&&e.kind==='boss')this.burst(e.x,e.z,fire,4.35,.58);
  }
  glow(x,y,z,w,h,color,intensity,tilt){
    const b=this.halos;
    if(b.count>=b.instanceMatrix.count)return;
    set(b,b.count,x,y,z,w,h,1,tilt);
    b.setColorAt(b.count++,this.color.setHex(color).multiplyScalar(intensity));
  }
  circle(x,z,radius,color,intensity){
    const b=this.rings;
    set(b,b.count,x,.055,z,radius,radius,1,-Math.PI/2);
    b.setColorAt(b.count++,this.color.setHex(color).multiplyScalar(intensity));
  }
  render(soldiers,drops,dt,tilt){
    this.halos.count=this.rings.count=0;
    const scale=this.reducedMotion ? .36 : 1;
    let count=0;
    for(const b of this.bursts){
      const u=b.age/b.duration;
      if(u>=1)continue;
      this.bursts[count++]=b;
      const radius=b.radius*(1-(1-u)**3*.78);
      this.circle(b.x,b.z,radius,b.color,scale*(1-u)**2);
      this.glow(b.x,.95,b.z+.5,radius*2.7,radius*2.5,b.color,scale*2.1*(1-u)**3,tilt);
      b.age+=dt;
    }
    this.bursts.length=count;
    count=0;
    for(const b of this.blasts){
      const u=b.age/.34;
      if(u>=1)continue;
      this.blasts[count++]=b;
      const r=b.radius*(1-.82*(1-u)**2);
      this.circle(b.x,b.z,r,b.color,scale*.68*(1-u)**2);
      this.glow(b.x,.95,b.z+.5,1.3+r,1.1+r,b.color,scale*1.35*(1-u)**4,tilt);
      b.age+=dt;
    }
    this.blasts.length=count;
    for(const g of drops.values()){
      const {x,y,z}=g.position;
      this.glow(x,y,z-.24,3.8,2.5,gold,.82*scale,tilt);
    }
    this.badges.count=0;
    for(const [slot,cue] of this.promoting){
      const p=soldiers[slot],u=cue.age/.78;
      if(u>=1||!p||p.rank!==cue.rank){this.promoting.delete(slot);continue;}
      const size=this.reducedMotion?.82:Math.min(1,.58+4*u,5*(1-u));
      const lift=this.reducedMotion?0:.65*(1-(1-u)**2);
      set(this.badges,this.badges.count++,p.x,1.99+lift,p.z,size,size,size,tilt);
      this.glow(p.x,1.36,p.z+.15,1.64,2.38,gold,scale*1.35*(1-u)**2,tilt);
      cue.age+=dt;
    }
    this.badges.visible=this.badges.count>0;
    if(this.badges.visible)this.badges.instanceMatrix.needsUpdate=true;
    if(this.equipAge<.42||soldiers.some(p=>p.joining)){
      for(const p of soldiers){
        const u=p.joining?p.joinProgress:this.equipAge/.42;
        if(u>=1)continue;
        const alpha=scale*(p.joining?1:.64)*(1-u**3);
        this.circle(p.x,p.z,.47+.14*Math.sin(Math.PI*u),gold,alpha);
        this.glow(p.x,1,p.z+.32,.94,3.5,gold,alpha*.85,tilt);
      }
    }
    this.equipAge+=dt;
    for(const mesh of [this.halos,this.rings]){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
    }
  }
}
