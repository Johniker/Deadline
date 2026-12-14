import * as T from './vendor/three.module.js';
import {geometry as G,material as mat,unlit,addMesh as mesh} from './render-utils.js?v=0.28';
import {stones} from './art-geometry.js?v=0.28';
import {OASIS,FROZEN_POND,CAMP,LODGE,CART,SLEDS} from './landmark-layout.js?v=0.28';
import {terrainHeight,baseTerrainHeight,marshRadius,basinWaterY} from './terrain-shape.js?v=0.28';
import {marshGeometry} from './wetlands.js?v=0.28';
import {paintGround} from './surface-art.js?v=0.28';
const wood=mat(0x76513a,{roughness:.88}),lightWood=mat(0xa98258,{roughness:.87}),iron=mat(0x465b64,{roughness:.65,metalness:.4}),snow=mat(0xd2deeb,{roughness:.94,metalness:0,vertexColors:true,side:T.DoubleSide}),red=mat(0x9e4e3d,{roughness:.94,vertexColors:true,side:T.DoubleSide}),canvas=mat(0xc8a275,{roughness:.96,vertexColors:true,side:T.DoubleSide}),ropeMat=mat(0x91754e,{roughness:1});
export function clothRoof(w,h,d){const p=[],colors=[],uv=[],ix=[],nx=8,nz=8;for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const u=i/nx*2-1,t=j/nz,x=u*w/2,y=.2+(1-Math.abs(u))*h-Math.sin(t*Math.PI)*Math.sin(Math.abs(u)*Math.PI)*.17,z=(t-.5)*d,v=.78+(1-Math.abs(u))*.2+(j%3===0?.025:0);p.push(x,y,z);colors.push(v,v*.98,v*.95);uv.push(i/nx,t);}for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;ix.push(a,b,a+1,a+1,b,b+1);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g;}
function path(parent,points,r,material){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),8,r,4,false),material,parent);}
function flag(parent,x,y,z,color,time){mesh(G.cylinder,wood,parent,x,y/2,z,.05,y,.05);const geo=new T.PlaneGeometry(1.7,.95,6,2),m=mat(color,{roughness:1,side:T.DoubleSide});m.onBeforeCompile=s=>{s.uniforms.flagTime=time;s.vertexShader='uniform float flagTime;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.z+=sin(position.x*3.5+flagTime*2.7)*.12*(position.x+.85);');};m.customProgramCacheKey=()=> 'camp-flag-v1';mesh(geo,m,parent,x+.85,y-.65,z).castShadow=false;}
function tent(parent,x,z,w,h,d,fabric){const g=new T.Group();g.position.set(x,.04,z);parent.add(g);mesh(G.round,wood,g,0,0,0,w+.3,.18,d+.3);mesh(clothRoof(w,h,d),fabric,g);for(const zz of [-d/2,d/2])mesh(G.cylinder,lightWood,g,0,h/2+.1,zz,.055,h+.35,.055);path(g,[[0,h+.25,-d/2-.15],[0,h+.25,d/2+.15]],.055,wood);const face=new T.BufferGeometry();face.setAttribute('position',new T.Float32BufferAttribute([-w/2,0,d/2,-.65,0,d/2,0,h+.2,d/2,.65,0,d/2,w/2,0,d/2,0,h+.2,d/2],3));face.setAttribute('color',new T.Float32BufferAttribute(Array(6).fill([.82,.8,.77]).flat(),3));face.computeVertexNormals();mesh(face,fabric,g);for(const side of [-1,1])for(const end of [-1,1]){path(g,[[side*w*.48,.25,end*d*.48],[side*(w*.5+.7),.12,end*(d*.5+.6)],[side*(w*.5+1.1),.05,end*(d*.5+1)]],.018,ropeMat).castShadow=false;mesh(G.cylinder,wood,g,side*(w*.5+1.1),.12,end*(d*.5+1),.04,.28,.04);}}
function crate(parent,x,y,z,color,size=1){const m=mat(color,{roughness:.87});mesh(G.round,m,parent,x,y+size*.5,z,size,size,size);for(const zz of [-1,1]){mesh(G.box,lightWood,parent,x,y+size*.18,z+zz*size*.505,size,.07,.045);mesh(G.box,lightWood,parent,x,y+size*.82,z+zz*size*.505,size,.07,.045);}for(const xx of [-1,1])mesh(G.box,wood,parent,x+xx*size*.35,y+size*.5,z+size*.51,.07,size,.035);}
function wagon(parent,x,z){const g=new T.Group();g.position.set(x,0,z);parent.add(g);mesh(G.round,wood,g,0,.8,0,3.8,.35,1.9);for(const side of [-1,1])for(const xx of [-1.25,1.25]){const wheel=mesh(new T.TorusGeometry(.55,.09,6,16),wood,g,xx,.6,side*1.06);for(let i=0;i<6;i++)mesh(G.box,lightWood,g,xx,.6,side*1.06,.98,.045,.045).rotation.z=i*Math.PI/3;mesh(G.cylinder,iron,g,xx,.6,side*1.06,.13,.2,.13).rotation.x=Math.PI/2;}const roof=clothRoof(4,1.35,2.1);mesh(roof,canvas,g,0,1.1,0);for(const xx of [-1.8,1.8])mesh(G.cylinder,lightWood,g,xx,1.65,0,.04,1.75,.04);path(g,[[-2,.65,-.55],[-3.4,.4,-.55]],.06,wood);path(g,[[-2,.65,.55],[-3.4,.4,.55]],.06,wood);}
let frozenMap;
export function iceTexture(){if(frozenMap)return frozenMap;const size=256,data=new Uint8Array(size*size*4),rand=(x,y)=>{const a=Math.sin(x*127.1+y*311.7)*43758.5453;return a-Math.floor(a);};for(let y=0;y<size;y++)for(let x=0;x<size;x++){const qx=x/size*5,qy=y/size*6,cx=Math.floor(qx),cy=Math.floor(qy);let first=Infinity,second=Infinity;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const xx=cx+i+.15+rand(cx+i,cy+j)*.7,yy=cy+j+.15+rand(cy+j+37,cx+i+17)*.7,d=(qx-xx)**2+(qy-yy)**2;if(d<first){second=first;first=d;}else if(d<second)second=d;}const edge=1-T.MathUtils.smoothstep(Math.sqrt(second)-Math.sqrt(first),.008,.04),grain=(rand(x+71,y+19)-.5)*7,v=208+edge*25+grain;data.set([v-7,v,v+7,255],(y*size+x)*4);}frozenMap=new T.DataTexture(data,size,size);frozenMap.colorSpace=T.SRGBColorSpace;frozenMap.generateMipmaps=true;frozenMap.minFilter=T.LinearMipmapLinearFilter;frozenMap.needsUpdate=true;return frozenMap;}
function lake(parent,kind,p,time,map) {
  const ice=kind==='snow';
  const bank=paintGround(mat(0xffffff,{vertexColors:true,map,roughness:.94,metalness:.015}));
  const water=new T.MeshBasicMaterial({color:ice?0x80a5c5:0x1b7680});
  if(ice)water.map=iceTexture();
  // Both meshes fill a cut in the terrain. Keep them together even at the far LOD.
  bank.userData.basinSurface=water.userData.basinSurface=true;
  water.userData.waterSurface=true;
  const surface=marshGeometry(p,false,kind);
  // A fan with the centre at index zero. Interpolation follows the irregular shoreline.
  const radius=new Float32Array(surface.attributes.position.count).fill(1);
  radius[0]=0;
  surface.setAttribute('lakeRadius',new T.BufferAttribute(radius,1));
  water.onBeforeCompile=shader=>{
    shader.uniforms.lakeTime=time;
    shader.vertexShader='attribute float lakeRadius;varying vec3 lakeCoords;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlakeCoords=vec3(uv,lakeRadius);');
    shader.fragmentShader='varying vec3 lakeCoords;uniform float lakeTime;\n'+shader.fragmentShader;
    const finish=ice?`
      float frost=smoothstep(.57,1.05,r+.05*sin(q.x*51.+sin(q.y*13.)*3.)+.03*cos(q.y*43.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.76,.88),frost*.84);
    `:`
      float t=lakeTime*.78;
      float wind=sin(q.x*24.+q.y*12.+t)+.5*sin(q.x*43.-t);
      float ripples=sin(q.y*92.+wind*1.7+t*1.6)*sin(q.x*17.+q.y*37.-t);
      float shallow=smoothstep(.21,1.,r+wind*.036);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.48,.41),shallow*.89);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.67,.47),smoothstep(.85,1.,r)*.64);
      diffuseColor.rgb+=vec3(.34,.44,.40)*smoothstep(.81,1.,ripples)*(.63+.3*wind);
      diffuseColor.rgb*=.98+.055*ripples;
    `;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nvec2 q=lakeCoords.xy;float r=lakeCoords.z;\n'+finish);
  };
  water.customProgramCacheKey=()=> 'landmark-water-v4-'+kind;
  mesh(marshGeometry(p,true,kind),bank,parent).castShadow=false;
  mesh(surface,water,parent).castShadow=false;
}

function oasisBanks(parent) {
  const positions=[],colors=[];
  const green=mat(0x9ca847,{vertexColors:true,roughness:.94,side:T.DoubleSide});
  const rock=mat(0x9b947b,{vertexColors:true,roughness:.97});
  for(let i=0;i<16;i++) {
    const a=i*2.399,dx=Math.cos(a),dz=Math.sin(a),h=.44+(i%5)*.135;
    const x=dx*.22,z=dz*.22;
    positions.push(x-dz*.09,0,z+dx*.09,x+dx*.45,h,z+dz*.45,x+dz*.09,0,z-dx*.09);
    colors.push(.23,.48,.27,.87,1,.75,.32,.45,.25);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  // Leave sandy gaps between clusters of reeds and stones.
  for(const [angle,count] of [[.25,8],[1.35,4],[2.65,14],[3.82,9],[5.3,7]]) {
    for(let i=0;i<count;i++) {
      const a=angle+Math.sin(i*2.4)*.26;
      const r=marshRadius(a,OASIS.seed)*(1.08+(i%5)*.067);
      const x=OASIS.x+Math.cos(a)*OASIS.rx*r,z=OASIS.z+Math.sin(a)*OASIS.rz*r;
      const y=Math.max(basinWaterY('desert',OASIS)-.08,terrainHeight('desert',x,z)-.06);
      const size=.7+(i%4)*.24;
      const m=i%6===1?mesh(stones[i%3],rock,parent,x,y+.16,z,size,.55*size,.84*size):
        mesh(g,green,parent,x,y,z,size,size*1.25,size);
      m.rotation.y=i*1.36;
      m.castShadow=false;
    }
  }
}
function lodge(parent,c,time){const g=new T.Group(),level=baseTerrainHeight('snow',c.x,c.z);g.position.set(c.x,level,c.z);parent.add(g);mesh(G.round,wood,g,0,1.5,0,6.6,3,5.4);for(let i=0;i<9;i++)for(const side of [-1,1])mesh(G.round,lightWood,g,0,.3+i*.3,side*2.73,6.8,.18,.16);mesh(clothRoof(8,2.25,6.6),wood,g,0,2.7,0);mesh(clothRoof(8.15,2.25,6.8),snow,g,0,2.89,0);mesh(G.round,mat(0x4a4240),g,0,1.1,2.84,1.35,2.15,.12);for(const x of [-2.15,2.15]){mesh(G.round,wood,g,x,1.65,2.87,1.4,1.35,.17);mesh(G.box,unlit(0xffc777,{toneMapped:false}),g,x,1.65,2.97,1.1,1.05,.03);mesh(G.box,wood,g,x,1.65,3,.06,1.1,.04);mesh(G.box,wood,g,x,1.65,3,1.15,.06,.04);}mesh(G.round,mat(0x747c86),g,2.35,4.9,-1.2,.75,2,.75);mesh(G.round,mat(0xe0e6ec),g,2.35,5.95,-1.2,.95,.18,.95);mesh(G.round,mat(0xd3dfeb),g,0,.15,3.4,2.8,.3,1.2);for(let i=0;i<5;i++)mesh(G.cylinder,wood,g,-4.5+(i%2)*.5,.3+Math.floor(i/2)*.35,.3,.23,2.2,.23).rotation.x=Math.PI/2;flag(g,-5,4.6,3.4,0x597e9b,time);}
function sledge(parent,{x,z},color){const g=new T.Group();g.position.set(x,terrainHeight('snow',x,z)+.1,z);g.rotation.y=.3;parent.add(g);for(const side of [-1,1])path(g,[[side*1.2,0,-1.7],[side*1.2,0,1.5],[side*1.2,.25,2],[side*1.2,.6,1.9]],.065,iron);mesh(G.round,wood,g,0,.35,0,2.65,.18,3.2);crate(g,-.65,.45,-.5,color,1.1);crate(g,.6,.45,.5,0x637b83,.9);mesh(G.round,mat(0xe0e6ed),g,-.65,1.58,-.5,1.15,.12,1.15);}
export function buildLandmarks(parent,kind,time,map) {
  if(kind==='desert') {
    lake(parent,kind,OASIS,time,map);
    oasisBanks(parent);
    const g=new T.Group();
    g.position.set(CAMP.x,baseTerrainHeight(kind,CAMP.x,CAMP.z),CAMP.z);
    parent.add(g);
    tent(g,-3,5,6.8,3.2,5.5,canvas);
    tent(g,6,-6,5.2,2.6,4.5,red);
    wagon(g,-3,-9);
    flag(g,7,5.5,5,0xb66642,time);
    for(let i=0;i<5;i++)crate(g,-8+(i%2)*1.3,.05,-2-Math.floor(i/2)*1.2,i%2?0xa5744e:0x8c653e,.85);
    for(let i=0;i<8;i++)mesh(G.box,mat(i%2?0x9a5039:0xc8a471),g,-3,.16,9+i*.16,3.2,.025,.15).castShadow=false;
    const stop=new T.Group();
    stop.position.set(CART.x,baseTerrainHeight(kind,CART.x,CART.z),CART.z);
    stop.rotation.y=1.28;
    parent.add(stop);
    wagon(stop,0,0);
    crate(stop,1.4,.02,-1.75,0x96643d,.85);
    crate(stop,.3,.02,-1.85,0xb67a48,.7);
  }
  if(kind==='snow') {
    lake(parent,kind,FROZEN_POND,time,map);
    lodge(parent,LODGE,time);
    sledge(parent,SLEDS[0],0x9e554d);
    sledge(parent,SLEDS[1],0x5c7896);
  }
}
