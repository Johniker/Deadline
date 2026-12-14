import * as T from './vendor/three.module.js';
import {geometry as G, material as mat, unlit, addMesh as mesh, instances, transform} from './render-utils.js?v=0.29';
import {architecture} from './art-geometry.js?v=0.29';
import {cityBuildings} from './city-layout.js?v=0.29';

const noise=k=>T.MathUtils.euclideanModulo(Math.sin(k*93.1+15.2)*34572.52,1);
const tiles=['stone','plaster','wood','slate'];

// Split once, with a gutter so lower mip levels never bleed across atlas cells.
export async function loadArchitecture(mobile) {
  const atlas=await new T.TextureLoader().loadAsync(new URL('./assets/models/architecture-atlas-v29.png',import.meta.url).href);
  const {image}=atlas,w=image.width/2,h=image.height/2;
  const maps={};
  for(const [i,name] of tiles.entries()){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=mobile?256:512;
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,(i%2)*w+4,Math.floor(i/2)*h+4,w-8,h-8,0,0,canvas.width,canvas.height);
    const map=maps[name]=new T.CanvasTexture(canvas);
    map.name='architecture-'+name;
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  }
  atlas.dispose();
  return maps;
}

const block=(parent,m,x,y,z,w,h,d)=>mesh(G.box,m,parent,x,y,z,w,h,d);
const face=new T.PlaneGeometry(1,1);
const iron=mat(0x374855,{metalness:.26,roughness:.7});
const copper=mat(0x84604b,{metalness:.26,roughness:.72});
const rim=mat(0x839297,{metalness:.08,roughness:.83});
const ivory=mat(0xafac9d,{roughness:.91,metalness:0});
const beam=mat(0x573628,{metalness:0,roughness:.88});
const glow=unlit(0xffb35d,{toneMapped:false});
const warm=unlit(0xffda84,{toneMapped:false});

// Project a constant masonry scale onto front and side faces of stretched instances.
function facade(color,map) {
  const material=mat(color,{map,roughness:.9,metalness:0,vertexColors:true});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #if defined(USE_MAP) && defined(USE_INSTANCING)
        vec3 local=(instanceMatrix*vec4(position,0.)).xyz;
        vec2 wall=abs(normal.x)>.6?local.zy:local.xy;
        vMapUv=wall/5.5+instanceMatrix[3].xz*.12;
      #endif`);
  };
  material.customProgramCacheKey=()=> 'town-facade-v29';
  return material;
}

// The same inset pane contains muntins, lintel and a curtain silhouette at any distance.
function paneMap(lit) {
  const c=document.createElement('canvas');c.width=96;c.height=128;
  const ctx=c.getContext('2d');
  const paint=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  paint('#101721',0,0,96,128);paint('#445665',3,4,90,120);paint('#172532',7,9,82,113);
  const gradient=ctx.createLinearGradient(0,14,0,112);
  gradient.addColorStop(0,lit?'#bc6536':'#354c60');
  gradient.addColorStop(.38,lit?'#ffd18a':'#253953');
  gradient.addColorStop(.86,lit?'#ffe9b5':'#0b1524');
  gradient.addColorStop(1,lit?'#ed9854':'#0f2431');
  paint(gradient,11,14,74,99);
  paint(lit?'#75342480':'#1f354a',11,14,11,99);
  paint(lit?'#71362a80':'#0f1f2c',76,14,9,99);
  for(let i=0;i<4;i++)paint(lit?'#4c29273d':'#5f85961f',11,15+i*5,74,2);
  paint(lit?'#46281de0':'#0d1620',45,10,6,108);
  paint(lit?'#46281de0':'#0d1620',8,41,80,6);
  paint(lit?'#b89468':'#506475',0,118,96,5);
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
  return t;
}

// Sloping attic roofs with a recessed flat cap break up the skyline.
export function hipRoof() {
  const g=new T.BoxGeometry(1,1,1),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const scale=p.getY(i)>0?.58:1;
    p.setXYZ(i,p.getX(i)*scale,p.getY(i),p.getZ(i)*scale);
  }
  g.computeVertexNormals();
  return g;
}
const mansard=hipRoof();
const tank=new T.CylinderGeometry(.83,.88,1.76,12);
const hoop=new T.CylinderGeometry(.91,.91,.095,12);
const lid=new T.ConeGeometry(1.02,.52,12);

function skyline(city,b,slate,timber) {
  const {x,z,w,depth,i}=b,y=b.h-1.6;
  if(i%4===2||i%4===3){
    const rise=Math.min(2.4,w*.36);
    mesh(mansard,slate,city,x,y+.24+rise*.5,z,w+.52,rise,depth+.57);
    block(city,iron,x,y+rise+.29,z,w*.6,.15,depth*.6);
    for(const dir of [-1,1]){
      const dx=x+dir*w*.24;
      block(city,copper,dx,y+rise*.73,z-depth*.23,.47,rise*1.25,.58);
      block(city,rim,dx,y+rise*1.35,z-depth*.23,.62,.18,.7);
    }
    return;
  }
  // Flat roof with a weathered parapet and varied rooftop equipment.
  block(city,iron,x,y+.23,z,w,.16,depth);
  for(const dir of [-1,1]){
    block(city,rim,x,y+.42,z+dir*(depth*.5-.06),w,.32,.13);
    block(city,rim,x+dir*(w*.5-.06),y+.42,z,.13,.32,depth);
  }
  if(i%5===0||i===8){
    for(const dx of [-.54,.54])for(const dz of [-.54,.54])
      block(city,iron,x+dx,y+.87,z+dz,.13,1.24,.13);
    mesh(tank,timber,city,x,y+2.25,z);
    for(const dy of [1.56,2.25,2.95])mesh(hoop,iron,city,x,y+dy,z).castShadow=false;
    mesh(lid,copper,city,x,y+3.36,z);
  }else{
    block(city,rim,x-.28,y+.85,z-.62,w*.56,1.08,depth*.43);
    block(city,iron,x-.28,y+1.46,z-.62,w*.59,.15,depth*.46);
    for(let k=0;k<4;k++)block(city,iron,x-.28,y+.61+k*.14,z-.59+depth*.215,w*.42,.071,.09).castShadow=false;
    if(i%3===0)block(city,iron,x+w*.31,y+1.74,z+.52,.075,3.3,.075);
  }
}

export function buildTown(city,maps) {
  const walls=[facade(0xe4e0cf,maps.stone),facade(0x9ca6ae,maps.plaster),
    facade(0x79909e,maps.plaster),facade(0xf6c8a9,maps.stone)];
  const slate=mat(0xadc2c7,{map:maps.slate,roughness:.85,metalness:.02});
  const timber=mat(0xdac6af,{map:maps.wood,roughness:.9,metalness:0});
  const granite=mat(0xc0c1bb,{map:maps.stone,roughness:.95,metalness:0});
  const panes=[[],[]],sills=[];
  for(const b of cityBuildings()){
    const {x,z,i,w,h,depth,side}=b,y=h-1.6;
    const trim=i%3?rim:ivory;
    mesh(architecture.body,walls[i%walls.length],city,x,h*.5-1.6,z,w/4,h/12,depth/6);
    mesh(architecture.base,granite,city,x,.02,z,w/4,2.15,depth/6);
    mesh(architecture.cornice,iron,city,x,y-.12,z,w/4,1.24,depth/6);
    mesh(architecture.cornice,trim,city,x,y+.13,z,w/3.92,.74,depth/5.92);
    skyline(city,b,slate,timber);
    const floors=Math.max(2,Math.floor((y-.7)/1.66)),pitch=(y-1.05)/floors;
    const belt=Math.floor(floors*.54);
    if(floors>4)mesh(architecture.cornice,trim,city,x,.83+belt*pitch,z,w/4,.55,depth/6);
    for(const edge of [-1,1]) {
      block(city,iron,x+edge*(w/2-.155),y*.5,z+depth/2,.22,y,.23).castShadow=false;
      block(city,trim,x+edge*(w/2-.155),y*.5,z+depth/2+.102,.11,y,.066).castShadow=false;
    }
    // Camera-facing elevation and the return facing the street.
    for(const front of [true,false]){
      const span=front?w:depth,cols=Math.max(2,Math.floor((span-.28)/1.23));
      const spacing=(span-.43)/cols,rot=front?0:-side*Math.PI/2;
      for(let f=0;f<floors;f++)for(let j=0;j<cols;j++){
        const along=(j-(cols-1)/2)*spacing,cy=.83+(f+.5)*pitch;
        const cx=front?x+along:x-side*(w*.518+.023),cz=front?z+depth/2+.05:z+along;
        if(front && f===0 && i%3!==1 && Math.abs(along)<1.17)continue;
        const seed=i*137+f*13+j*3+(front?0:2041);
        const lit=noise(seed)>(front?.70:.79),intensity=.52+noise(seed+1)*.64;
        const tint=lit?(noise(seed+2)<.18?0xa9d9ff:0xffe6c6):0xa6c0d0;
        panes[Number(lit)].push({cx,cy,cz,rot,width:Math.min(1.08,spacing*.72),height:Math.min(1.36,pitch*.76),
          color:new T.Color(tint).multiplyScalar(intensity*(front?1:.77))});
        if(front||i%3===0)sills.push({cx:cx-(front?0:side*.03),cy:cy-Math.min(.68,pitch*.38),cz:cz+(front?.03:0),rot,width:spacing*.83});
      }
    }
    if(i%3!==1){
      const zz=z+depth/2+.44;
      block(city,i%3?copper:iron,x,2.45,zz,w*.72,.19,1.03).rotation.x=.12;
      block(city,iron,x,1.15,z+depth/2+.094,1.29,2.29,.21);
      block(city,timber,x,1.11,z+depth/2+.21,1.08,2.13,.09);
      block(city,glow,x,1.68,z+depth/2+.27,.81,.63,.03).castShadow=false;
    }
  }
  for(const [lit,rows] of panes.entries()){
    const windows=instances(face,unlit(0xffffff,{map:paneMap(lit),toneMapped:false}),rows.length,city,1,false);
    rows.forEach(({cx,cy,cz,rot,width,height,color},i)=>{
      transform(windows,i,cx,cy,cz,width,height,1,0,rot);
      windows.setColorAt(i,color);
    });
    windows.count=rows.length;
  }
  const ledges=instances(G.box,rim,sills.length,city,1,false);
  sills.forEach(({cx,cy,cz,rot,width},i)=>transform(ledges,i,cx,cy,cz,width,.096,.23,0,rot));
  ledges.count=sills.length;
}

// A continuous drift over both pitches. Curl the last rows down over the edge,
// keeping the blue underside and the sunlit crown on one shared mesh.
export function snowMantle() {
  const pos=[],colors=[],index=[],nx=28,nz=20;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const u=i*2/nx-1,v=j*2/nz-1;
    const lip=Math.max(Math.abs(u),Math.abs(v))===1;
    const edgeX=Math.abs(u)**10,edgeZ=Math.abs(v)**10;
    const x=u*(1+edgeX*(.017+.017*Math.sin(v*9)+.011*Math.cos(v*17)));
    const z=v*(1+edgeZ*(.017+.021*Math.sin(u*11+v)+.007*Math.cos(u*23)));
    const drift=.034*Math.sin(5*u+3*v)+.023*Math.cos(8*v-3*u)+.015*Math.sin(16*u+9*v);
    const y=1-Math.abs(x)+.165+drift-(lip?.05:0);
    const shade=.97+drift*.51-.08*Math.max(edgeX,edgeZ);
    pos.push(x,y,z);colors.push(shade*.96,shade,1);
    if(i&&j){const q=j*(nx+1)+i;index.push(q-nx-2,q-1,q-nx-1,q-nx-1,q-1,q);}
  }
  const border=[];
  for(let i=0;i<nx;i++)border.push(i);
  for(let j=0;j<nz;j++)border.push(j*(nx+1)+nx);
  for(let i=nx;i>0;i--)border.push(nz*(nx+1)+i);
  for(let j=nz;j>0;j--)border.push(j*(nx+1));
  let prev=border;
  for(const [scale,drop,light] of [[1.008,.044,.79],[.995,.11,.52],[.966,.135,.39]]){
    const row=border.map((k,i)=>{
      const x=pos[k*3],z=pos[k*3+2],sag=drop*(1+.19*Math.cos(i*.83)+.18*noise(i));
      pos.push(x*scale,pos[k*3+1]-sag,z*scale);
      colors.push(light*.85,light,light+.16);
      return pos.length/3-1;
    });
    for(let i=0;i<row.length;i++){
      const n=(i+1)%row.length;
      index.push(prev[i],prev[n],row[i],row[i],prev[n],row[n]);
    }
    prev=row;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}

const drift=snowMantle(),gable=new T.BufferGeometry();
gable.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,0,1,0],3));
gable.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,.88],2));
gable.computeVertexNormals();
const snow=mat(0xe4eeff,{metalness:0,roughness:.97});
const powder=mat(0xe6edff,{vertexColors:true,metalness:0,roughness:.96});
// Soft amber falloff at the edges without a point light per window.
function glassLight(){
  const size=16,rgba=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size;
    const t=Math.sin(u*Math.PI)**.47*Math.sin(v*Math.PI)**.34*(1.17-.62*v);
    rgba.set([206+48*t,97+134*t,37+119*t,255],(y*size+x)*4);
  }
  const map=new T.DataTexture(rgba,size,size);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;
  map.needsUpdate=true;
  return unlit(0xffffff,{map,toneMapped:false});
}
const glass=glassLight();
const shutters=mat(0x356165,{roughness:.87,metalness:0});

function pitchedRoof(g,slate,y,z,half,rise,depth) {
  const angle=Math.atan2(rise,half),length=Math.hypot(half,rise);
  for(const s of [-1,1]){
    const x=s*half/2;
    block(g,slate,x,y+rise/2,z,length+.12,.18,depth).rotation.z=-s*angle;
    block(g,beam,x,y+rise/2-.115,z+depth/2,length+.16,.23,.22).rotation.z=-s*angle;
    block(g,beam,s*(half-.13),y-.09,z,.26,.23,depth+.18);
  }
  mesh(drift,powder,g,0,y+.105,z,half+.075,rise,depth/2+.11);
}

function chaletWindow(parent,x,y,z,angle,scale=1) {
  const g=new T.Group();
  g.position.set(x,y,z);g.rotation.y=angle;g.scale.setScalar(scale);parent.add(g);
  block(g,beam,0,0,0,1.53,1.65,.23);
  block(g,glass,0,0,.135,1.29,1.4,.065).castShadow=false;
  block(g,beam,0,0,.22,.077,1.5,.09);
  block(g,beam,0,.27,.22,1.38,.078,.09);
  for(const s of [-1,1]){
    block(g,shutters,s*.947,0,.035,.354,1.48,.13);
    for(const dy of [-.49,.49])block(g,iron,s*.947,dy,.124,.39,.09,.07);
  }
  block(g,beam,0,-.87,.13,1.95,.16,.47);
  mesh(G.round,snow,g,.02,-.756,.18,1.93,.137,.49);
}

export function buildChalet(g,maps={}) {
  const cedar=mat(0xf4d4b8,{map:maps.wood||null,roughness:.93,metalness:0});
  const stone=mat(0xd2c6bd,{map:maps.stone||null,roughness:.97,metalness:0});
  const slate=mat(0xc0cddb,{map:maps.slate||null,roughness:.88,metalness:0});
  block(g,stone,0,.25,0,8.82,1.36,6.63);
  block(g,cedar,0,2.52,0,8.6,3.28,6.4);
  for(const s of [-1,1]){
    mesh(gable,cedar,g,0,4.12,s*3.2,4.31,2.96,1).rotation.y=s<0?Math.PI:0;
    for(const end of [-1,1])block(g,beam,s*4.21,2.5,end*3.13,.37,3.45,.38);
    block(g,beam,0,4.05,s*3.23,9.23,.265,.29);
    block(g,beam,s*4.27,3.94,0,.32,.34,7.53);
    block(g,beam,s*2.85,4.65,3.254,1.68,.17,.22).rotation.z=-s*.85;
    chaletWindow(g,s*2.87,2.37,3.25,0);
    chaletWindow(g,4.34,2.27,s*1.49,Math.PI/2,.87);
  }
  pitchedRoof(g,slate,3.57,0,5.08,3.5,7.94);
  // Loft, lintels and a recessed, timber-framed porch.
  chaletWindow(g,0,5.35,3.25,0,.68);
  block(g,beam,0,1.96,3.29,1.74,2.61,.24);
  block(g,shutters,0,1.91,3.43,1.42,2.35,.1);
  block(g,warm,0,2.49,3.51,.7,.52,.06).castShadow=false;
  for(const dy of [1.12,1.99,2.9])block(g,beam,0,dy,3.53,1.41,.094,.095);
  mesh(G.sphere,copper,g,.47,1.7,3.6,.096);
  block(g,stone,0,.24,4.25,3.35,.84,2.45);
  block(g,cedar,0,.69,4.25,3.5,.16,2.54);
  for(let i=0;i<3;i++){
    block(g,beam,0,.5-i*.207,5.74+i*.39,2.47,.24,.45);
    block(g,snow,0,.628-i*.207,5.74+i*.39,2.5,.063,.46);
  }
  pitchedRoof(g,slate,3.29,4.5,1.88,1.06,2.84);
  for(const s of [-1,1]){
    block(g,beam,s*1.4,2.1,5.25,.25,3.05,.25);
    block(g,beam,s*1.4,1.25,4.22,.16,1.22,.16);
    block(g,beam,s*1.4,1.8,4.2,.19,.15,2.15);
    block(g,snow,s*1.4,1.911,4.2,.21,.084,2.18);
    block(g,beam,s*1.05,3.21,5.25,1.02,.16,.15).rotation.z=-s*.88;
  }
  block(g,beam,0,3.63,5.25,3.13,.22,.26);
  block(g,iron,1.4,2.64,5.5,.39,.69,.34);
  block(g,glow,1.4,2.64,5.52,.411,.45,.36).castShadow=false;
  // Stagger the chimney and the woodpile to break the symmetry from the road.
  block(g,stone,2.66,6.13,-1.62,1.12,4.06,1.23);
  block(g,beam,2.66,8.03,-1.62,1.4,.26,1.48);
  mesh(G.round,snow,g,2.66,8.25,-1.62,1.49,.29,1.55);
  block(g,iron,2.66,8.416,-1.62,.75,.084,.81);
  block(g,stone,4.99,-.59,1.8,1.69,1.51,2.37);
  for(let j=0;j<3;j++)for(let i=0;i<5-j;i++){
    const x=4.92+noise(i+j*6)*.12,y=.357+j*.335,z=1+i*.405+j*.2;
    mesh(G.cylinder,beam,g,x,y,z,.209,1.5,.209).rotation.z=Math.PI/2;
    mesh(G.cylinder,cedar,g,x+.755,y,z,.17,.035,.17).rotation.z=Math.PI/2;
  }
  for(let i=0;i<3;i++)mesh(G.sphere,snow,g,5,1.16,1.37+i*.44,.79,.24+noise(i)*.08,.46).castShadow=false;
  for(const [x,z,r] of [[-4.1,3.2,1.7],[3.32,3.52,1.05],[4.92,-3.1,1.36],[-1.85,5.25,.81],[1.84,5.48,.68]]){
    mesh(G.sphere,snow,g,x,-.1,z,r,.57*r,r*.83).castShadow=false;
  }
}
