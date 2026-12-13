import * as T from './vendor/three.module.js';
import {geometry as G,material as mat,unlit,addMesh as mesh,instances,transform as set,radialTexture} from './render-utils.js?v=0.21';
import {routePose,JOURNEY} from './journey.js?v=0.21';
import {BIOMES,biomeForWave} from './biomes.js?v=0.21';
import {buildNature,enhanceCity,loadNatureAssets,naturalSurface,updateNature,natureDepth} from './nature.js?v=0.21';
import {TRACK} from './track.js?v=0.21';
import {cullRegion} from './region-culling.js?v=0.21';
import {installRoadCoating,setRoadCoating} from './road-surface.js?v=0.21';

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
  const hemi=new T.HemisphereLight(0xb9dbff,0x263746,1.08);scene.add(hemi);
  const sun=new T.DirectionalLight(0xffd7ab,3.5);sun.position.set(-18,32,14);sun.target.position.set(0,0,-13);sun.castShadow=true;
  sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-27,right:27,top:32,bottom:-29,near:1,far:100});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.055;sun.shadow.bias=-.00008;sun.shadow.radius=3;scene.add(sun,sun.target);
  const rim=new T.DirectionalLight(0x7dbaff,1.65);rim.position.set(9,12,-32);scene.add(rim);
  // A small procedural studio environment supplies reflections without an HDR download.
  const studio=new T.Scene();studio.background=new T.Color(0x7a95ae);
  for(const [x,y,z,sx,sy,sz,color] of [[-8,8,2,1,16,24,0xffd8b7],[8,5,-5,1,12,16,0x77b9ff],[0,12,0,20,1,20,0xd7e9ff]])mesh(G.box,unlit(color),studio,x,y,z,sx,sy,sz);
  const pmrem=new T.PMREMGenerator(renderer),environment=pmrem.fromScene(studio,.04,.1,80);scene.environment=environment.texture;scene.environmentIntensity=.38;pmrem.dispose();studio.traverse(o=>{if(o.isMesh)o.material.dispose();});
  const street=new T.PointLight(0xffba70,70,20,2);street.position.set(-6.2,5.8,2);scene.add(street);
  const blue=new T.PointLight(0x72bdff,45,19,2);blue.position.set(6.5,5.7,-20);scene.add(blue);
  const sky=new T.Mesh(new T.SphereGeometry(570,24,16),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{top:{value:new T.Color(0x19364f)},horizon:{value:new T.Color(0x71899a)}},vertexShader:'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top;uniform vec3 horizon;varying vec3 direction;void main(){float h=clamp(normalize(direction).y*2.,0.,1.);gl_FragColor=vec4(mix(horizon,top,pow(h,.55)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));sky.renderOrder=-100;scene.add(sky);
  return{sun,hemi,rim,street,blue,sky,environment};
}

function facadeTexture(){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d'),img=ctx.createImageData(256,256);for(let y=0;y<256;y++)for(let x=0;x<256;x++){const broad=Math.sin(x*.033+Math.sin(y*.041))*.5+Math.cos(y*.052-x*.017)*.5,v=232-y*.105+broad*5+random(x+y*256)*8;img.data.set([v,v,v,255],(y*256+x)*4);}ctx.putImageData(img,0,0);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;}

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
  world.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||o.material.transparent||Array.isArray(o.material))return;const m=o.material,key=[o.geometry.uuid,m.type,m.color?.getHex(),m.emissive?.getHex(),m.emissiveIntensity,m.roughness,m.metalness,m.map?.uuid,m.normalMap?.uuid,o.castShadow,m.side,m.vertexColors].join('|');if(!batches.has(key))batches.set(key,{geometry:o.geometry,material:m,items:[]});batches.get(key).items.push(o);remove.push(o);});
  for(const batch of batches.values()){
    const material=uniqueMaterials?batch.material.clone():batch.material;if(uniqueMaterials){material.onBeforeCompile=batch.material.onBeforeCompile;material.customProgramCacheKey=batch.material.customProgramCacheKey;}material.clipShadows=true;const m=new T.InstancedMesh(batch.geometry,material,batch.items.length);m.castShadow=batch.items.some(o=>o.castShadow);m.receiveShadow=true;
    batch.items.forEach((o,i)=>{m.setMatrixAt(i,o.matrixWorld);if(material.userData.natureBounds){const e=o.matrixWorld.elements,n=random(e[12]*3.1+e[14]*.73);m.setColorAt(i,new T.Color().setRGB(.91+n*.12,.94+n*.10,.90+n*.10));}});if(material.userData.natureBounds)m.customDepthMaterial=natureDepth(material.userData.natureBounds);world.add(m);
  }
  for(const o of remove)o.removeFromParent();
}

export function buildEnvironment(scene,onNatureProgress=()=>{}){
  const world=new T.Group();scene.add(world);const maps=asphaltMaps(),length=28-TRACK.roadStart,center=(28+TRACK.roadStart)/2;for(const map of Object.values(maps))map.repeat.y=length/7;

  const city=new T.Group();world.add(city);
  const roadMat=installRoadCoating(mat(0xc3cdd5,{...maps,normalScale:new T.Vector2(.24,.24),roughness:.64,metalness:.16,envMapIntensity:.5}));
  const road=mesh(G.box,roadMat,world,0,-.24,center,13.4,.48,length);road.castShadow=false;
  const ground=mesh(G.box,mat(0x233640,{roughness:.95}),world,0,-1.28,-90,330,1.8,500);ground.castShadow=false;
  const concrete=mat(0x687a80,{roughness:.85}),curb=mat(0x4b6069,{roughness:.8}),paint=mat(0xc8c9b3,{roughness:.66,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  for(let z=TRACK.roadStart;z<20;z+=7)for(const x of [-2.25,2.25]){const mark=mesh(G.box,paint,world,x,.012,z,.095,.016,2.5);mark.castShadow=false;}
  for(const x of [-6.25,6.25]){
    mesh(G.box,paint,world,x,.017,center,.095,.02,length).castShadow=false;
    mesh(G.round,curb,city,x+Math.sign(x)*.49,.18,center,.39,.45,length);
    for(let z=TRACK.roadStart;z<20;z+=4.5){mesh(G.round,concrete,city,x+Math.sign(x)*.64,.63,z,.18,1.26,.18);mesh(G.round,unlit(0xc5cba7),city,x+Math.sign(x)*.64,1.03,z,.19,.12,.19);}
    mesh(G.round,mat(0x6a8188,{metalness:.65,roughness:.35}),city,x+Math.sign(x)*.64,.86,center,.13,.14,length);
  }
  // Narrow, static sector paint preserves the familiar three lanes.
  for(const [x,color] of [[-4.2,0x76cfc6],[4.2,0xe3c28e]])for(const dx of [-1.76,1.76])mesh(G.box,unlit(color,{transparent:true,opacity:.18}),world,x+dx,.023,center,.028,.012,length).castShadow=false;
  const puddleMat=new T.MeshPhysicalMaterial({color:0x364b59,metalness:.48,roughness:.09,clearcoat:1,clearcoatRoughness:.05,transparent:true,opacity:.3,depthWrite:false,envMapIntensity:1.5});
  for(let i=0;i<22;i++){
    const shape=new T.CircleGeometry(1,64),pos=shape.attributes.position;for(let j=1;j<pos.count;j++){const angle=Math.atan2(pos.getY(j),pos.getX(j)),f=.86+Math.sin(angle*3+i)*.08+Math.sin(angle*5+i*2)*.04;pos.setX(j,pos.getX(j)*f);pos.setY(j,pos.getY(j)*f);}shape.computeVertexNormals();
    const puddle=mesh(shape,puddleMat,city,(random(i+17)-.5)*10.4,.022,10-i*4.8,.4+random(i+22)*1.3,1.1+random(i+28)*2.1,1);puddle.rotation.x=-Math.PI/2;puddle.rotation.z=random(i+51)*3;puddle.castShadow=false;
  }
  const wall=facadeTexture();const buildingMats=[0x3e5363,0x4b5c66,0x344c5d,0x50626d].map(c=>mat(c,{roughness:.88,map:wall,bumpMap:wall,bumpScale:.025}));
  const glass=mat(0x183444,{roughness:.2,metalness:.5}),frames=mat(0x2a414f,{metalness:.4,roughness:.7}),led=unlit(0xffd2a0,{toneMapped:false});
  const windowPositions=[];
  for(let i=0;i<70;i++){
    const side=i%2?1:-1,x=side*(11+(i*7%25)),z=i<42?-100+(i*11%120):-124-(i-42)*4.2,h=6+(i*13%19),w=3.5+(i%4),depth=4.5+(i%5),m=buildingMats[i%4];
    mesh(G.box,m,city,x,h/2-1.6,z,w,h,depth);
    mesh(G.box,frames,city,x,h-1.42,z,w+.14,.3,depth+.14);
    for(let floor=1;floor<h/1.6;floor++)for(let col=0;col<Math.floor(w/1.15);col++){
      const xx=x+(col-(Math.floor(w/1.15)-1)/2)*1.13,yy=floor*1.55-1.1,zz=z+depth/2+.032;
      windowPositions.push({x:xx,y:yy,z:zz,lit:random(i*73+floor*7+col)>.65,color:i%3});
    }
    for(let j=0;j<Math.ceil(w/2);j++)mesh(G.box,frames,city,x+(j-(Math.ceil(w/2)-1)/2)*1.9,h/2-1.6,z+depth/2+.02,.09,h,.06);
    if(i%3===0){mesh(G.round,frames,city,x,h-.75,z,1.5,1.15,1.3);mesh(G.cylinder,concrete,city,x+w*.25,h-.3,z-depth*.23,.45,2.1,.45);}
    if(i%5===0)mesh(G.round,mat(0x566d77),city,x-w*.4,h+.65,z+depth*.1,.13,4.3,.13);
  }
  const windows=instances(G.box,glass,windowPositions.length,city,1,false),litWindows=instances(G.box,led,windowPositions.length,city,1,false);let wi=0,li=0;
  for(const p of windowPositions){const target=p.lit?litWindows:windows,j=p.lit?li++:wi++;set(target,j,p.x,p.y,p.z,.72,.93,.055);if(p.lit)target.setColorAt(j,new T.Color(p.color===0?0xffd6a1:p.color===1?0xa8d8ec:0xffbb86).multiplyScalar(1.25));}windows.count=wi;litWindows.count=li;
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
  car(city,-9.6,-10,0x596f7d,.35);car(city,10.5,-29,0x655b52,-.24);car(city,-10.1,-48,0x3d5a63,.14);
  for(let i=0;i<25;i++){
    const side=i%2?1:-1,x=side*(7.2+random(i+13)*2),z=12-i*4.2;
    if(i%3===0){const cone=mesh(G.cone,mat(0xc78246),city,x,.32,z,.23,.62,.23);mesh(G.round,mat(0xc2b895),city,x,.34,z,.27,.12,.27);mesh(G.round,frames,city,x,.035,z,.5,.08,.5);}
    else mesh(G.round,buildingMats[i%4],city,x,.15,z,.2+random(i+44)*.6,.3,.3+random(i+62)*.6).rotation.y=i;
  }
  const track=new T.Group();for(const child of [...world.children])if(child!==city&&child!==ground&&child!==road)track.add(child);world.add(track);batchWorld(track);
  const locations={city};for(const kind of ['desert','snow','jungle']){const group=new T.Group();world.add(group);group.visible=false;locations[kind]=group;}
  const ready=loadNatureAssets(onNatureProgress).then(()=>{enhanceCity(city);batchWorld(city,true);for(const kind of ['desert','snow','jungle']){buildNature(locations[kind],kind);batchWorld(locations[kind],true);}});
  const motes=instances(G.sphere,unlit(0xd0dfde,{transparent:true,opacity:.25,depthWrite:false}),90,scene,1,false);
  const moteData=Array.from({length:90},(_,i)=>({x:Math.sin(i*17)*20,y:1+(i*7%12),z:-65+(i*13%80),s:.012+(i%3)*.008}));
  const nextRoadMat=installRoadCoating(roadMat.clone()),nextGroundMat=ground.material.clone(),nextRoad=road.clone(),nextGround=ground.clone();nextRoad.material=nextRoadMat;nextGround.material=nextGroundMat;world.add(nextRoad,nextGround);nextRoad.visible=nextGround.visible=false;
  const oldPlane=new T.Plane(new T.Vector3(0,0,1),-JOURNEY.boundary),newPlane=new T.Plane(new T.Vector3(0,0,-1),JOURNEY.boundary);
  const gate=new T.Group();world.add(gate);gate.position.z=JOURNEY.boundary;gate.visible=false;const gateMetal=mat(0x415764,{roughness:.65,metalness:.45}),gateEdge=mat(0x9ca99e,{roughness:.6,metalness:.4});for(const side of [-1,1]){mesh(G.round,gateMetal,gate,side*7.3,3.35,0,.72,6.7,.8);mesh(G.round,gateEdge,gate,side*7.3,.28,0,1.3,.56,1.5);mesh(G.round,gateEdge,gate,side*7.3,5.4,.43,.84,.16,.08);}mesh(G.round,gateMetal,gate,0,6.7,0,15.2,.65,.82);for(const x of [-5.8,5.8])mesh(G.round,mat(0xe4c580,{emissive:0xd19b49,emissiveIntensity:.7}),gate,x,6.68,.46,1.2,.12,.07);const signCanvas=document.createElement('canvas');signCanvas.width=768;signCanvas.height=144;const signTexture=new T.CanvasTexture(signCanvas);signTexture.colorSpace=T.SRGBColorSpace;const sign=mesh(new T.PlaneGeometry(5.8,1.09),unlit(0xffffff,{map:signTexture}),gate,0,6.7,.435);sign.castShadow=false;
  const gateMaterials=new Set();gate.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material]){m.transparent=true;m.depthWrite=false;gateMaterials.add(m);}}});
  function gateName(name){const c=signCanvas.getContext('2d');c.fillStyle='#203747';c.fillRect(0,0,768,144);c.strokeStyle='#e7c780';c.lineWidth=7;c.strokeRect(5,5,758,134);c.fillStyle='#fff0c1';c.font='900 62px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(name.toUpperCase(),384,77);signTexture.needsUpdate=true;}
  let from=BIOMES[0],target=from,current=from,lastWave=1,pairKey=null,activeJourney=null;const palettes=new Map(BIOMES.map(b=>[b,Object.fromEntries(['sky','horizon','ground','road','paint','sun','hemi','rim'].map(key=>[key,new T.Color(b[key])]))]));
  function clip(group,plane){group.traverse(o=>{if(!o.material)return;for(const m of Array.isArray(o.material)?o.material:[o.material]){const localPlane=m.userData.natureBounds?null:plane,changed=!!m.clippingPlanes?.length!==!!localPlane;m.clippingPlanes=localPlane?[localPlane]:null;m.clipShadows=true;if(changed)m.needsUpdate=true;}});}
  function shadow(group,enabled){group.traverse(o=>{if(!o.isMesh)return;if(o.userData.regionShadow===undefined)o.userData.regionShadow=o.castShadow;o.castShadow=enabled&&o.userData.regionShadow;});}
  function surface(material,biome){const map=maps.map,changed=material.map!==map,filtering=material.map?.anisotropy||1;material.map=map;map.anisotropy=filtering;if(changed)map.needsUpdate=true;material.color.setHex(biome.road);setRoadCoating(material,biome.id);material.roughness=biome.id==='desert'?.86:biome.id==='snow'?.78:biome.id==='jungle'?.60:.64;material.normalScale.setScalar(.24);if(changed)material.needsUpdate=true;}
  function groundY(biome){return biome.id==='city'?-1.28:-4.25;}
  function stable(biome,offset=0){for(const [id,g]of Object.entries(locations)){g.visible=id===biome.id;clip(g,null);shadow(g,true);cullRegion(g,null);}locations[biome.id].position.z=offset;clip(road,null);clip(ground,null);nextRoad.visible=nextGround.visible=gate.visible=false;surface(roadMat,biome);ground.position.y=groundY(biome);ground.material.color.setHex(biome.ground);from=target=current=biome;pairKey=null;}
  function pair(fromWave,toWave){const key=fromWave+':'+toWave;if(pairKey===key)return;pairKey=key;from=biomeForWave(fromWave);target=biomeForWave(toWave);current=from;for(const [id,g]of Object.entries(locations)){g.visible=id===from.id||id===target.id;clip(g,id===from.id?oldPlane:id===target.id?newPlane:null);}surface(roadMat,from);surface(nextRoadMat,target);clip(road,oldPlane);clip(ground,oldPlane);clip(nextRoad,newPlane);clip(nextGround,newPlane);ground.position.y=groundY(from);nextGround.position.y=groundY(target);ground.material.color.setHex(from.ground);nextGroundMat.color.setHex(target.ground);nextRoad.visible=nextGround.visible=gate.visible=true;gateName(target.name);}
  const controller={world,motes,moteData,ready,biome:'city',transition:0,travelling:false,anticipating:false,boundary:null,destinationOffset:0,reset(){activeJourney=null;lastWave=1;for(const g of Object.values(locations))g.position.z=0;stable(BIOMES[0]);},update(wave,dt,lights,renderer,journey=null,game=null,visualTime=0){
    updateNature(visualTime);const pose=routePose(game||{wave,mode:'playing',journey}),mix=pose.locationBlend;
    if(journey){pair(journey.fromWave,journey.toWave);activeJourney=journey;}else{if(activeJourney){stable(target,locations[target.id].position.z+(activeJourney.rebase||0));activeJourney=null;}const next=biomeForWave(wave);if(wave<lastWave||next!==current)stable(next);const endWave=Math.ceil(wave/3)*3;pair(endWave,endWave+1);}
    this.travelling=!!journey;this.anticipating=!journey;this.transition=journey?pose.progress:(game?.marchDistance||0)/JOURNEY.landing;
    for(const material of gateMaterials){material.opacity=1-pose.gateFade;material.depthWrite=pose.gateFade<.001;}gate.visible=pose.gateFade<.999;oldPlane.constant=-pose.boundary;newPlane.constant=pose.boundary;locations[target.id].position.z=pose.destinationOffset;gate.position.z=pose.boundary;cullRegion(locations[from.id],oldPlane);cullRegion(locations[target.id],newPlane);shadow(locations[target.id],true);this.boundary=pose.boundary;this.destinationOffset=pose.destinationOffset;this.biome=mix>.5?target.id:from.id;
    lastWave=wave;const a=palettes.get(from),b=palettes.get(target),color=(key,out)=>out.copy(a[key]).lerp(b[key],mix);if(!pose){color('road',roadMat.color);color('ground',ground.material.color);}color('paint',paint.color);color('horizon',scene.fog.color);scene.background.copy(scene.fog.color);scene.fog.density=T.MathUtils.lerp(from.fog,target.fog,mix);
    if(lights){color('sky',lights.sky.material.uniforms.top.value);color('horizon',lights.sky.material.uniforms.horizon.value);color('sun',lights.sun.color);color('hemi',lights.hemi.color);color('rim',lights.rim.color);lights.street.intensity=this.biome==='city'?55:0;lights.blue.intensity=this.biome==='city'?35:0;const offset=pose.offset;lights.sun.position.z=14-offset;lights.sun.target.position.z=-13-offset;}
    if(renderer)renderer.toneMappingExposure=T.MathUtils.lerp(from.exposure,target.exposure,mix);motes.material.color.setHex(this.biome==='snow'?0xebf8ff:this.biome==='desert'?0xffddb4:0xd0dfde);
  }};return controller;
}
