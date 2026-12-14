import * as T from './vendor/three.module.js';
import {geometry as G,material as mat,unlit,addMesh as mesh,instances,transform as set,radialTexture} from './render-utils.js?v=0.28';
import {cityBuildings} from './city-layout.js?v=0.28';
import {architecture} from './art-geometry.js?v=0.28';
import {routePose,JOURNEY} from './journey.js?v=0.28';
import {BIOMES,biomeForWave} from './biomes.js?v=0.28';
import {buildNature,enhanceCity,loadNatureAssets,naturalSurface,updateNature,natureDepth} from './nature.js?v=0.28';
import {TRACK} from './track.js?v=0.28';
import {cullRegion,setRegionDetail} from './region-culling.js?v=0.28';
import {RegionBlend,BLEND_HALF} from './region-blend.js?v=0.28';
import {regionRoute,trailingRegion} from './region-route.js?v=0.28';
import {installRoadCoating,setRoadRoute} from './road-surface.js?v=0.28';

// The last queued segment enters through atmospheric perspective, outside the visible road.
// This extra finite horizon closes the tail of exponential fog before a recycled segment can appear.
if(!T.ShaderChunk.fog_fragment.includes('finiteWorldHorizon'))T.ShaderChunk.fog_fragment=T.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix(', 'float finiteWorldHorizon=smoothstep(350.0,420.0,vFogDepth);fogFactor=max(fogFactor,finiteWorldHorizon);\n gl_FragColor.rgb = mix(');

const random=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function asphaltMaps(){
  const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d'),img=ctx.createImageData(512,512),heights=new Float32Array(512*512);
  for(let i=0;i<heights.length;i++){const n=random(i),grain=46+n*28;heights[i]=n;img.data.set([grain*.91,grain*.99,grain*1.08,255],i*4);}ctx.putImageData(img,0,0);
  ctx.strokeStyle='#1b242e88';ctx.lineWidth=1.1;
  for(let i=0;i<18;i++){let x=random(i+2)*512,y=random(i+32)*512;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<7;j++){x+=(random(i*11+j+54)-.5)*35;y+=12+random(i*13+j+91)*16;ctx.lineTo(x,y);}ctx.stroke();}
  const color=new T.CanvasTexture(c);color.colorSpace=T.SRGBColorSpace;color.wrapS=color.wrapT=T.RepeatWrapping;color.repeat.set(3,25);color.anisotropy=8;
  const normalData=new Uint8Array(512*512*4),roughData=new Uint8Array(512*512*4);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=y*512+x,dx=heights[y*512+(x+1)%512]-heights[y*512+(x+511)%512],dy=heights[((y+1)%512)*512+x]-heights[((y+511)%512)*512+x];normalData.set([128+dx*46,128+dy*46,250,255],i*4);const r=130+heights[i]*110;roughData.set([r,r,r,255],i*4);}
  const normal=new T.DataTexture(normalData,512,512),roughness=new T.DataTexture(roughData,512,512);
  for(const t of [normal,roughness]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,25);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;}
  return{map:color,normalMap:normal,roughnessMap:roughness};
}

export function installLighting(scene,renderer,mobile){
  scene.background=new T.Color(0x263e53);scene.fog=new T.FogExp2(0x314b61,.0055);
  const hemi=new T.HemisphereLight(0xb9dbff,0x273c51,.94);scene.add(hemi);
  const sun=new T.DirectionalLight(0xffd7ab,3.15);sun.position.set(-18,32,14);sun.target.position.set(0,0,-13);sun.castShadow=true;
  sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-27,right:27,top:32,bottom:-29,near:1,far:100});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.055;sun.shadow.bias=-.00008;sun.shadow.radius=3;scene.add(sun,sun.target);
  const rim=new T.DirectionalLight(0x7dbaff,1.3);rim.position.set(9,12,-32);scene.add(rim);
  // A small procedural studio environment supplies reflections without an HDR download.
  const studio=new T.Scene();studio.background=new T.Color(0x7a95ae);
  for(const [x,y,z,sx,sy,sz,color] of [[-8,8,2,1,16,24,0xffd8b7],[8,5,-5,1,12,16,0x77b9ff],[0,12,0,20,1,20,0xd7e9ff]])mesh(G.box,unlit(color),studio,x,y,z,sx,sy,sz);
  const pmrem=new T.PMREMGenerator(renderer),environment=pmrem.fromScene(studio,.04,.1,80);scene.environment=environment.texture;scene.environmentIntensity=.44;pmrem.dispose();studio.traverse(o=>{if(o.isMesh)o.material.dispose();});
  const lamps=Array.from({length:4},()=>{const l=new T.SpotLight(0xffd5a5,0,34,.88,.95,2);l.castShadow=false;scene.add(l,l.target);return l;});
  const sky=new T.Mesh(new T.SphereGeometry(570,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(0x19364f)},horizon:{value:new T.Color(0x71899a)}},vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 horizon;varying vec3 direction;void main(){float h=clamp(normalize(direction).y*2.,0.,1.);gl_FragColor=vec4(mix(horizon,top,pow(h,.55)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));sky.renderOrder=-100;scene.add(sky);
  return{sun,hemi,rim,lamps,sky,environment};
}

function facadeTexture(){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d'),img=ctx.createImageData(256,256);for(let y=0;y<256;y++)for(let x=0;x<256;x++){const broad=Math.sin(x*.033+Math.sin(y*.041))*.5+Math.cos(y*.052-x*.017)*.5,v=241-y*.06+broad*3+random(x+y*256)*2;img.data.set([v,v,v,255],(y*256+x)*4);}ctx.putImageData(img,0,0);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;}

function car(parent,x,z,color,angle=0){
  const g=new T.Group();g.position.set(x,.04,z);g.rotation.y=angle;parent.add(g);
  const paint=mat(color,{roughness:.36,metalness:.65}),glass=mat(0x152736,{metalness:.65,roughness:.16}),trim=mat(0x24313b,{metalness:.65,roughness:.4}),rubber=mat(0x17232b,{roughness:.94});
  mesh(G.round,paint,g,0,.62,0,2.05,.68,4.2);mesh(G.round,paint,g,0,1.04,-.3,1.84,.77,2.1);
  mesh(G.round,glass,g,0,1.19,.25,1.68,.46,1.04).rotation.x=.26;mesh(G.round,glass,g,0,1.19,-.98,1.68,.4,.06).rotation.x=-.3;
  for(const side of [-1,1]){
    mesh(G.round,glass,g,side*.94,1.2,-.28,.04,.42,1.35);mesh(G.round,paint,g,side*1.09,1,.48,.23,.17,.3);
    for(const zz of [-1.3,1.28]){const tire=mesh(G.cylinder,rubber,g,side*1.02,.37,zz,.42,.3,.42);tire.rotation.z=Math.PI/2;const hub=mesh(G.cylinder,trim,g,side*1.18,.37,zz,.24,.025,.24);hub.rotation.z=Math.PI/2;}
    mesh(G.round,unlit(0xe5e6ca),g,side*.68,.66,2.12,.48,.18,.04);mesh(G.round,unlit(0x933e32),g,side*.68,.68,-2.12,.5,.16,.04);
    mesh(G.round,trim,g,side*.95,.55,0,.06,.06,3.8);
  }
  mesh(G.round,trim,g,0,.38,2.14,1.95,.15,.13);mesh(G.round,trim,g,0,.38,-2.14,1.95,.15,.13);
}

function batchWorld(world,uniqueMaterials=false){
  world.updateMatrixWorld(true);const batches=new Map(),remove=[];
  world.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.material.transparent||Array.isArray(o.material))return;const m=o.material,key=[o.geometry.uuid,m.type,m.color?.getHex(),m.emissive?.getHex(),m.emissiveIntensity,m.roughness,m.metalness,m.map?.uuid,m.normalMap?.uuid,o.castShadow,m.side,m.vertexColors,o.userData.regionSurface].join('|');if(!batches.has(key))batches.set(key,{geometry:o.geometry,material:m,items:[]});batches.get(key).items.push(o);remove.push(o);});
  for(const batch of batches.values()){
    const material=uniqueMaterials?batch.material.clone():batch.material;if(uniqueMaterials){material.onBeforeCompile=batch.material.onBeforeCompile;material.customProgramCacheKey=batch.material.customProgramCacheKey;}material.clipShadows=true;const m=new T.InstancedMesh(batch.geometry,material,batch.items.length);m.castShadow=batch.items.some(o=>o.castShadow);m.receiveShadow=true;m.userData.regionSurface=!!batch.items[0].userData.regionSurface;
    batch.items.forEach((o,i)=>{m.setMatrixAt(i,o.matrixWorld);if(material.userData.natureBounds){const e=o.matrixWorld.elements,n=random(e[12]*3.1+e[14]*.73);const hues=material.userData.naturePalette==='snow'?[0xe4e6ed,0xd8e1e9,0xf0eceb]:material.userData.naturePalette==='blossom'?[0xead6df,0xe8c7d7,0xddcde9]:[0xd4e5ac,0x91cfbd,0xadd183,0xc4d8ae,0xc0d9c9];m.setColorAt(i,new T.Color(hues[Math.floor(n*hues.length)]));}});if(material.userData.natureBounds)m.customDepthMaterial=natureDepth(material.userData.natureBounds,material);world.add(m);
  }
  for(const o of remove)o.removeFromParent();
}

export function buildEnvironment(scene,onNatureProgress=()=>{},options={}){
  const world=new T.Group();scene.add(world);const maps=asphaltMaps(),length=28-TRACK.roadStart,center=(28+TRACK.roadStart)/2;for(const map of Object.values(maps))map.repeat.y=length/7;

  const city=new T.Group();world.add(city);const regionBlend=new RegionBlend(world,kind=>naturalSurface(kind));
  const roadMat=installRoadCoating(mat(0xc3cdd5,{...maps,normalScale:new T.Vector2(.24,.24),roughness:.64,metalness:.16,envMapIntensity:.5}));
  const road=mesh(G.box,roadMat,world,0,-.24,center,13.4,.48,length);road.castShadow=false;
  const ground=mesh(G.box,mat(0x233640,{roughness:.9,metalness:.015}),world,0,-1.28,-90,330,1.8,500);ground.castShadow=false;
  const concrete=mat(0x6a7d89,{roughness:.65}),curb=mat(0x405e6c,{roughness:.64}),paint=mat(0xc8c9b3,{roughness:.66,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  for(let z=TRACK.roadStart;z<20;z+=7)for(const x of [-2.25,2.25]){const mark=mesh(G.box,paint,world,x,.012,z,.095,.016,2.5);mark.castShadow=false;}
  for(const x of [-6.25,6.25]){
    mesh(G.box,paint,world,x,.017,center,.095,.02,length).castShadow=false;
    mesh(G.round,curb,city,x+Math.sign(x)*.49,.18,center,.39,.45,length);
    for(let z=TRACK.roadStart;z<20;z+=4.5){mesh(G.round,concrete,city,x+Math.sign(x)*.64,.63,z,.18,1.26,.18);mesh(G.round,unlit(0xc5cba7),city,x+Math.sign(x)*.64,1.03,z,.19,.12,.19);}
    mesh(G.round,mat(0x6a8188,{metalness:.65,roughness:.35}),city,x+Math.sign(x)*.64,.86,center,.13,.14,length);
  }
  // Narrow, static sector paint preserves the familiar three lanes.
  for(const [x,color] of [[-4.2,0x76cfc6],[4.2,0xe3c28e]])for(const dx of [-1.76,1.76])mesh(G.box,unlit(color,{transparent:true,opacity:.18}),world,x+dx,.023,center,.028,.012,length).castShadow=false;
  const puddleMat=new T.MeshPhysicalMaterial({color:0x364b59,metalness:.48,roughness:.28,clearcoat:.35,clearcoatRoughness:.25,transparent:true,opacity:.1,depthWrite:false,envMapIntensity:.45});
  for(let i=0;i<22;i++){
    const shape=new T.CircleGeometry(1,64),pos=shape.attributes.position;for(let j=1;j<pos.count;j++){const angle=Math.atan2(pos.getY(j),pos.getX(j)),f=.86+Math.sin(angle*3+i)*.08+Math.sin(angle*5+i*2)*.04;pos.setX(j,pos.getX(j)*f);pos.setY(j,pos.getY(j)*f);}shape.computeVertexNormals();
    const puddle=mesh(shape,puddleMat,city,(random(i+17)-.5)*10.4,.022,10-i*4.8,.4+random(i+22)*1.3,1.1+random(i+28)*2.1,1);puddle.rotation.x=-Math.PI/2;puddle.rotation.z=random(i+51)*3;puddle.castShadow=false;
  }
  const wall=facadeTexture();const buildingMats=[0x29424f,0x384750,0x33394d,0x51474a].map(c=>mat(c,{roughness:.57,map:wall,bumpMap:wall,bumpScale:.006}));
  const glass=mat(0x244757,{roughness:.24,metalness:.4}),frames=mat(0x304653,{metalness:.25,roughness:.55}),led=unlit(0xffd2a0,{toneMapped:false});
  const buildingBodyMats=buildingMats.map(m=>{const c=m.clone();c.vertexColors=true;return c;});
  const windowPositions=[];
  for(const {i,side,x,z,h,w,depth} of cityBuildings()){
    const m=buildingBodyMats[i%4];
    mesh(architecture.body,m,city,x,h/2-1.6,z,w/4,h/12,depth/6);
    mesh(architecture.base,frames,city,x,-.95,z,w/4,1,depth/6);
    mesh(architecture.cornice,concrete,city,x,h-1.42,z,w/4,1,depth/6);
    if(h>12)mesh(architecture.cornice,concrete,city,x,h*.52-1.6,z,w/4,.55,depth/6);
    for(let floor=1;floor<h/1.6;floor++)for(let col=0;col<Math.floor(w/1.15);col++){
      const xx=x+(col-(Math.floor(w/1.15)-1)/2)*1.13,yy=floor*1.55-1.1,zz=z+depth/2+.032;
      windowPositions.push({x:xx,y:yy,z:zz,lit:random(i*73+floor*7+col)>.70,color:i%3});
    }
    for(let j=0;j<Math.ceil(w/2);j++)mesh(G.box,frames,city,x+(j-(Math.ceil(w/2)-1)/2)*1.9,h/2-1.6,z+depth/2+.02,.09,h,.06);
    if(i%3===0){mesh(G.round,frames,city,x,h-.75,z,1.5,1.15,1.3);mesh(G.cylinder,concrete,city,x+w*.25,h-.3,z-depth*.23,.45,2.1,.45);}
    if(i%5===0)mesh(G.round,mat(0x566d77),city,x-w*.4,h+.65,z+depth*.1,.13,4.3,.13);
  }
  const sills=instances(G.box,concrete,windowPositions.length,city,1,false);let si=0;
  for(const p of windowPositions)set(sills,si++,p.x,p.y-.5,p.z+.05,.9,.09,.19);sills.count=si;
  const windows=instances(G.box,glass,windowPositions.length,city,1,false),litWindows=instances(G.box,led,windowPositions.length,city,1,false);let wi=0,li=0;
  for(const p of windowPositions){const target=p.lit?litWindows:windows,j=p.lit?li++:wi++;set(target,j,p.x,p.y,p.z,.72,.93,.055);if(p.lit)target.setColorAt(j,new T.Color(p.color===0?0xffd6a1:p.color===1?0xa8d8ec:0xffbb86).multiplyScalar(1.35));}windows.count=wi;litWindows.count=li;
  const metal=mat(0x7b8d95,{metalness:.75,roughness:.3}),bulb=unlit(0xffd2a0,{toneMapped:false});
  for(const side of [-1,1])for(let i=0;i<14;i++){
    const z=11-i*18,g=new T.Group();g.position.set(side*7.7,0,z);city.add(g);
    mesh(G.cylinder,metal,g,0,3.7,0,.075,7.4,.075);mesh(G.round,metal,g,-side*.75,7.35,0,1.6,.12,.13);
    mesh(G.round,frames,g,-side*1.43,7.27,0,.75,.19,.42);mesh(G.round,bulb,g,-side*1.43,7.17,0,.62,.045,.32);
    mesh(G.round,curb,g,0,.19,0,.52,.38,.52);
  }
  for(const x of [-7.3,7.3])mesh(G.round,metal,city,x,5.3,-60,.45,11,.45);
  mesh(G.round,metal,city,0,10.6,-60,15.2,.4,.4);
  mesh(G.round,frames,city,0,10.2,-59.6,6,.22,.2);
  for(let i=0;i<3;i++)mesh(G.round,unlit(i===1?0xffc887:0x7adadd),city,(i-1)*1.6,10.2,-59.45,1.4,.065,.04);
  car(city,-9.6,-10,0x4f8894,.35);car(city,10.5,-29,0xb87861,-.24);car(city,-10.1,-48,0x71927b,.14);
  for(let i=0;i<25;i++){
    const side=i%2?1:-1,x=side*(7.2+random(i+13)*2),z=12-i*4.2;
    if(i%3===0){const cone=mesh(G.cone,mat(0xc78246),city,x,.32,z,.23,.62,.23);mesh(G.round,mat(0xc2b895),city,x,.34,z,.27,.12,.27);mesh(G.round,frames,city,x,.035,z,.5,.08,.5);}
    else mesh(G.round,buildingMats[i%4],city,x,.15,z,.2+random(i+44)*.6,.3,.3+random(i+62)*.6).rotation.y=i;
  }
  const track=new T.Group();for(const child of [...world.children])if(child!==city&&child!==ground&&child!==road&&child!==regionBlend.mesh)track.add(child);world.add(track);batchWorld(track);
  const locations={city};for(const kind of ['desert','snow','jungle']){const group=new T.Group();world.add(group);group.visible=false;locations[kind]=group;}
  const ready=loadNatureAssets(onNatureProgress).then(()=>{for(const g of Object.values(locations))g.position.z=0;enhanceCity(city);batchWorld(city,true);for(const kind of ['desert','snow','jungle']){buildNature(locations[kind],kind,options);batchWorld(locations[kind],true);}for(const [id,g]of Object.entries(locations)){cullRegion(g,null);const clone=g.clone(true);clone.visible=false;clone.traverse(o=>{delete o.userData.regionInstances;if(!o.material)return;const m=o.material,c=m.clone();c.onBeforeCompile=m.onBeforeCompile;c.customProgramCacheKey=m.customProgramCacheKey;o.material=c;if(o.customDepthMaterial){const d=o.customDepthMaterial,copy=d.clone();copy.onBeforeCompile=d.onBeforeCompile;copy.customProgramCacheKey=d.customProgramCacheKey;o.customDepthMaterial=copy;}});echoLocations[id]=clone;world.add(clone);}routeKey=null;});
  const motes=instances(G.sphere,unlit(0xd0dfde,{transparent:true,opacity:.25,depthWrite:false}),90,scene,1,false);
  const moteData=Array.from({length:90},(_,i)=>({x:Math.sin(i*17)*20,y:1+(i*7%12),z:-65+(i*13%80),s:.012+(i%3)*.008}));
  const gate=new T.Group();world.add(gate);gate.position.z=JOURNEY.boundary;gate.visible=false;const gateMetal=mat(0x415764,{roughness:.65,metalness:.45}),gateEdge=mat(0x9ca99e,{roughness:.6,metalness:.4});for(const side of [-1,1]){mesh(G.round,gateMetal,gate,side*7.3,3.35,0,.72,6.7,.8);mesh(G.round,gateEdge,gate,side*7.3,.28,0,1.3,.56,1.5);mesh(G.round,gateEdge,gate,side*7.3,5.4,.43,.84,.16,.08);}mesh(G.round,gateMetal,gate,0,6.7,0,15.2,.65,.82);for(const x of [-5.8,5.8])mesh(G.round,mat(0xe4c580,{emissive:0xd19b49,emissiveIntensity:.7}),gate,x,6.68,.46,1.2,.12,.07);const signCanvas=document.createElement('canvas');signCanvas.width=768;signCanvas.height=144;const signTexture=new T.CanvasTexture(signCanvas);signTexture.colorSpace=T.SRGBColorSpace;const sign=mesh(new T.PlaneGeometry(5.8,1.09),unlit(0xffffff,{map:signTexture}),gate,0,6.7,.435);sign.castShadow=false;
  const gateMaterials=new Set();gate.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material]){m.transparent=true;m.depthWrite=false;gateMaterials.add(m);}}});
  function gateName(name,canvas=signCanvas,texture=signTexture){const c=canvas.getContext('2d');c.fillStyle='#203747';c.fillRect(0,0,768,144);c.strokeStyle='#e7c780';c.lineWidth=7;c.strokeRect(5,5,758,134);c.fillStyle='#fff0c1';c.font='900 62px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(name.toUpperCase(),384,77);texture.needsUpdate=true;}
  const echoLocations={},blends=[regionBlend,...Array.from({length:3},()=>new RegionBlend(world,kind=>naturalSurface(kind)))];
  const grounds=[ground,...Array.from({length:4},()=>{const m=ground.clone();m.material=ground.material.clone();world.add(m);return m;})];
  const gates=[{group:gate,materials:gateMaterials,canvas:signCanvas,texture:signTexture},...Array.from({length:3},()=>{const group=gate.clone(true),materials=new Set(),canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;group.traverse(o=>{if(!o.material)return;o.material=o.material.clone();if(o.geometry===sign.geometry)o.material.map=texture;materials.add(o.material);o.castShadow=false;});world.add(group);return{group,materials,canvas,texture};})];
  const trailBlend=new RegionBlend(world,kind=>naturalSurface(kind)),trailGround=ground.clone();trailGround.material=ground.material.clone();world.add(trailGround);trailGround.visible=false;
  let routeKey=null,plan=[],trail=null;
  const palettes=new Map(BIOMES.map(b=>[b,Object.fromEntries(['sky','horizon','ground','road','paint','sun','hemi','rim'].map(key=>[key,new T.Color(b[key])]))]));
  function planes(region,padding=0){const out=[];if(Number.isFinite(region.lower))out.push(new T.Plane(new T.Vector3(0,0,1),-region.lower-padding));if(Number.isFinite(region.upper))out.push(new T.Plane(new T.Vector3(0,0,-1),region.upper-padding));return out;}
  function clip(group,regular,surface){group.traverse(o=>{if(!o.material)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){const next=m.userData.natureBounds||m.userData.rockSurface?null:o.userData.regionSurface||m.userData.terrainKind?surface:regular;const changed=(m.clippingPlanes?.length||0)!==(next?.length||0);m.clippingPlanes=next;m.clipShadows=true;if(changed)m.needsUpdate=true;}});}
  function shadow(group,enabled){group.traverse(o=>{if(!o.isMesh)return;if(o.userData.regionShadow===undefined)o.userData.regionShadow=o.castShadow;o.castShadow=enabled&&o.userData.regionShadow;});}
  function setRoute(wave,worldOffset){
   const key=Math.floor((Math.max(1,wave)-1)/3)+':'+worldOffset;if(key===routeKey)return;routeKey=key;plan=regionRoute(wave,worldOffset);trail=trailingRegion(wave,worldOffset);
   for(const g of [...Object.values(locations),...Object.values(echoLocations)])g.visible=false;
   plan.forEach((r,i)=>{const group=i===4?echoLocations[r.biome.id]:locations[r.biome.id];if(!group)return;r.group=group;group.position.z=r.offset;group.visible=true;const regular=planes(r),surface=planes(r,BLEND_HALF);clip(group,regular,surface);cullRegion(group,regular);shadow(group,i<2);const base=grounds[i];base.visible=true;base.position.y=r.biome.id==='city'?-1.28:-4.25;base.material.color.setHex(r.biome.ground);clip(base,surface,surface);});
   for(let i=0;i<4;i++){const a=plan[i],b=plan[i+1];blends[i].update(a.biome.id,b.biome.id,a.lower,a.offset,b.offset);const g=gates[i];g.group.position.z=a.lower;gateName(b.biome.name,g.canvas,g.texture);}
   if(trail){const group=echoLocations[trail.biome.id];if(group){trail.group=group;group.position.z=trail.offset;const regular=planes(trail),surface=planes(trail,BLEND_HALF);clip(group,regular,surface);cullRegion(group,regular);shadow(group,true);setRegionDetail(group,false);trailGround.position.y=trail.biome.id==='city'?-1.28:-4.25;trailGround.material.color.setHex(trail.biome.ground);clip(trailGround,surface,surface);trailBlend.update(trail.biome.id,plan[0].biome.id,trail.lower,trail.offset,plan[0].offset);}}
   setRoadRoute(roadMat,plan);
  }
  const controller={world,motes,moteData,ready,biome:'city',transition:0,travelling:false,anticipating:false,boundary:null,destinationOffset:0,regions:plan,setWetness(value){roadMat.userData.roadCoating.roadWetness.value=value;},reset(){routeKey=null;},update(wave,dt,lights,renderer,journey=null,game=null,visualTime=0){
    updateNature(visualTime);const pose=routePose(game||{wave,mode:'playing',journey}),mix=pose.locationBlend,fromWave=journey?.fromWave??wave,from=biomeForWave(fromWave),target=biomeForWave(Math.ceil(fromWave/3)*3+1);
    setRoute(fromWave,journey?.worldOffset??game?.worldOffset??0);this.regions=plan;const showTrail=!!trail?.group&&pose.offset-(journey?.worldOffset??game?.worldOffset??0)<28;trailGround.visible=trailBlend.mesh.visible=showTrail;if(trail?.group)trail.group.visible=showTrail;for(const r of plan)if(r.group)setRegionDetail(r.group,Number.isFinite(r.upper)&&30-pose.offset+pose.cameraLag-r.upper>220);
    this.travelling=!!journey;this.anticipating=!journey;this.transition=journey?pose.progress:(game?.marchDistance||0)/JOURNEY.landing;
    gates.forEach((g,i)=>{const alpha=i?1:1-pose.gateFade;for(const m of g.materials){m.opacity=alpha;m.depthWrite=alpha>.999;}g.group.visible=alpha>.001;});
    this.boundary=pose.boundary;this.destinationOffset=pose.destinationOffset;this.biome=mix>.5?target.id:from.id;
    const a=palettes.get(from),b=palettes.get(target),color=(key,out)=>out.copy(a[key]).lerp(b[key],mix);color('paint',paint.color);color('horizon',scene.fog.color);scene.background.copy(scene.fog.color);scene.fog.density=T.MathUtils.lerp(from.fog,target.fog,mix);
    if(lights){color('sky',lights.sky.material.uniforms.top.value);color('horizon',lights.sky.material.uniforms.horizon.value);color('sun',lights.sun.color);color('hemi',lights.hemi.color);color('rim',lights.rim.color);const lerp=key=>T.MathUtils.lerp(from[key],target[key],mix),cityAmount=T.MathUtils.lerp(from.id==='city'?1:0,target.id==='city'?1:0,mix);lights.sun.intensity=lerp('keyLight');lights.hemi.intensity=lerp('fillLight');lights.rim.intensity=lerp('rimLight');scene.environmentIntensity=lerp('environmentLight');const playerZ=7-pose.offset;for(const side of [-1,1]){const candidates=[];for(const r of [...plan,...(trail?[trail]:[])])if(r.biome.id==='city')for(let i=0;i<14;i++){const z=11-i*18+r.offset;if(z<=r.upper&&z>=r.lower)candidates.push(z);}candidates.sort((a,b)=>Math.abs(a-playerZ)-Math.abs(b-playerZ));for(let i=0;i<2;i++){const l=lights.lamps[(side<0?0:2)+i],z=candidates[i]??10000,d=Math.abs(z-playerZ);l.position.set(side*6.27,7.17,z);l.target.position.set(side*2.7,0,z-1.5);l.intensity=150*cityAmount*(1-T.MathUtils.smoothstep(d,12,27));}}const offset=pose.offset;lights.sun.position.z=14-offset;lights.sun.target.position.z=-13-offset;}
    if(renderer)renderer.toneMappingExposure=T.MathUtils.lerp(from.exposure,target.exposure,mix);motes.material.color.setHex(this.biome==='snow'?0xebf8ff:this.biome==='desert'?0xffddb4:0xd0dfde);
  }};return controller;
}
