import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/addons/GLTFLoader.js';
import {clone as cloneSkeleton} from './vendor/addons/SkeletonUtils.js';
import {BOSSES,GUARDIANS} from './bosses.js?v=0.39';

import {loadModel} from './model-loader.js?v=0.56';
function smoothGroups(geometry){
  const p=geometry.attributes.position,groups=new Map();
  for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(n=>Math.round(n*100000)).join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
  // computeVertexNormals already normalized unshared vertices.
  return [...groups.values()].filter(group=>group.length>1);
}
function smoothNormals(geometry,groups){
  geometry.computeVertexNormals();const n=geometry.attributes.normal;
  for(const group of groups){let x=0,y=0,z=0;for(const i of group){x+=n.getX(i);y+=n.getY(i);z+=n.getZ(i);}const length=Math.hypot(x,y,z)||1;for(const i of group)n.setXYZ(i,x/length,y/length,z/length);}
}
// Moving figures retain their road shadows; coarse PCF self-shadowing causes crawling blocks.
function polish(asset){
  asset.scene.traverse(m=>{if(!m.isMesh)return;m.geometry=m.geometry.clone();smoothNormals(m.geometry,smoothGroups(m.geometry));m.castShadow=true;m.receiveShadow=false;m.frustumCulled=false;
    const list=Array.isArray(m.material)?m.material:[m.material];for(const material of list){material.flatShading=false;material.roughness=.57;material.metalness=.025;if(material.map){material.map.anisotropy=4;material.map.minFilter=T.LinearMipmapLinearFilter;material.map.magFilter=T.LinearFilter;}material.needsUpdate=true;}
  });return asset;
}
function prepareSoldier(survivor,rifle){
  survivor.soldier=true;let source;rifle.scene.traverse(m=>{if(m.isMesh&&!source)source=m;});if(!source)return;
  const g=source.geometry.clone();g.computeBoundingBox();const box=g.boundingBox,size=box.getSize(new T.Vector3()),longest=size.x>size.y&&size.x>size.z?new T.Vector3(1,0,0):size.y>size.z?new T.Vector3(0,1,0):new T.Vector3(0,0,1),scale=.87/Math.max(size.x,size.y,size.z);
  g.translate(...box.getCenter(new T.Vector3()).negate().toArray());g.applyQuaternion(new T.Quaternion().setFromUnitVectors(longest,new T.Vector3(0,0,1)));g.scale(scale,scale,scale);const gun=new T.Mesh(g,source.material);gun.name='Held_Rifle';survivor.scene.add(gun);
  for(const clip of survivor.animations)clip.name={Idle:'Idle_Gun',Walk:'Walk_Gun',Run:'Run_Gun'}[clip.name]||clip.name;
  poseSoldier(survivor.scene);
}
function poseSoldier(scene){
  scene.updateMatrixWorld(true);const chest=scene.getObjectByName('Chest'),origin=chest.getWorldPosition(new T.Vector3()),q=new T.Quaternion();
  for(const side of ['L','R']){const arm=scene.getObjectByName('UpperArm_'+side),fore=scene.getObjectByName('LowerArm_'+side),hand=scene.getObjectByName('Hand_'+side),sign=side==='L'?1:-1;
    const elbow=origin.clone().add(new T.Vector3(sign*.29,-.18,.16)),grip=origin.clone().add(new T.Vector3(side==='L'?.06:-.11,-.04,side==='L'?.64:.37));
    for(const [bone,child,target]of [[arm,fore,elbow],[fore,hand,grip]]){const start=bone.getWorldPosition(new T.Vector3()),direction=target.clone().sub(start).normalize().applyQuaternion(bone.parent.getWorldQuaternion(q).invert());bone.quaternion.setFromUnitVectors(child.position.clone().normalize(),direction);bone.updateMatrixWorld(true);}
  }
  const gun=scene.getObjectByName('Held_Rifle');if(gun){gun.position.copy(origin).add(new T.Vector3(-.06,-.035,.52));gun.rotation.set(0,0,0);}scene.updateMatrixWorld(true);
}
export function initialCharacterNames(mobile,style='classic'){
  if(style==='guardians')return ['survivor','rifle','fire-rate'];
  // Three crowd rigs, the first boss, and the desktop menu character.
  // Other bosses load when they enter the preview queue.
  const monsters=['overalls','runner','bloater','butcher'];
  if(!mobile)monsters.push('rotten-suit');
  return ['survivor','rifle','fire-rate',...monsters];
}

export async function loadCharacterAssets(onProgress=()=>{},mobile=false,style='classic',shared=null){
  const alternate=style==='guardians';
  const base=['survivor','rifle','fire-rate'];
  const files=initialCharacterNames(mobile,style).filter(name=>!shared||!base.includes(name)),loader=new GLTFLoader(),assets={};
  if(shared)for(const name of base)assets[name]=shared.assets[name];
  const pending=new Set(),retryAt=new Map();
  async function load(name,progress){
    const asset=polish(await loadModel(loader,name,mobile,progress));
    if(BOSSES.some(b=>b.model===name)){
      for(const clip of asset.animations)clip.name={'Zombie Idle':'Idle','Zombie Shamble':'Walk','Zombie Reach':'Run','Zombie Drag':'Drag','Zombie Attack':'Attack'}[clip.name]||clip.name;
    }
    assets[name]=asset;
  }
  function requestModel(name){
    if(assets[name]||pending.has(name)||retryAt.get(name)>performance.now())return;
    pending.add(name);
    load(name).catch(error=>{
      retryAt.set(name,performance.now()+30000);
      console.warn('Model temporarily unavailable:',name,error);
    }).finally(()=>pending.delete(name));
  }
  const fractions=files.map(()=>0);
  await Promise.all(files.map(async (name,i)=>{
    const report=fraction=>{
      if(fraction<=fractions[i])return;
      fractions[i]=fraction;
      onProgress(fractions.reduce((a,b)=>a+b,0)/files.length*.6);
    };
    try{await load(name,ratio=>report(ratio*.9));}
    catch(error){
      if(!BOSSES.some(b=>b.model===name))throw error;
      console.warn('Using alternate monster:',name,error);
    }
    report(1);
  }));
  if(!shared){
    assets['fire-rate'].scene.traverse(m=>{if(m.isMesh){m.material.metalness=.72;m.material.roughness=.29;m.material.color.setHex(0xc8bc9e);}});
    prepareSoldier(assets.survivor,assets.rifle);
  }
  const crowds={survivor:shared?.crowds.survivor||await bakeAnimation(assets.survivor,['Idle_Gun','Run_Gun','Walk_Gun'],mobile)};
  if(alternate){
    const {makeCreature}=await import('./creatures.js?v=0.39');
    const grovePoses=new Map();
    for(const [i,def] of GUARDIANS.entries()){
      assets[def.model]=makeCreature(def);
      const small=makeCreature(def,true);
      // The two grove families share the same rig and vertex order. Keep only
      // the new vertex colours and reuse the per-frame GPU data for each tier.
      const source=def.biome==='forest'&&grovePoses.get(def.tier);
      if(source){
        const part=source.parts[0],mesh=small.scene.getObjectByName(def.id);
        const geometry=part.geometry.clone();
        geometry.setAttribute('color',mesh.geometry.attributes.color);
        crowds[def.model]={clips:source.clips,parts:[{...part,geometry}]};
      }else{
        crowds[def.model]=await bakeAnimation(small,['Idle','Run','Walk'],mobile);
        if(def.biome==='jungle')grovePoses.set(def.tier,crowds[def.model]);
      }
      onProgress(.6+.4*(i+1)/GUARDIANS.length);
      if(i%3===2)await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    return {assets,crowds};
  }
  const fallback=assets.overalls||assets.runner||assets.bloater||assets.butcher;
  if(!fallback)throw new Error('Monster assets unavailable');
  assets.zombie=assets.overalls||fallback;
  assets['zombie-maimed']=assets.runner||fallback;
  assets['zombie-heavy']=assets.bloater||fallback;
  const baked=new Map();
  for(const [i,name] of ['zombie','zombie-maimed','zombie-heavy'].entries()){
    const source=assets[name];
    if(!baked.has(source))baked.set(source,await bakeAnimation(source,['Idle','Run','Walk'],mobile));
    crowds[name]=baked.get(source);
    onProgress(.7+(i+1)*.1);
    await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  return {assets,crowds,requestModel};
}
function normalizeMatrix(scene,height){
  scene.updateMatrixWorld(true);const box=new T.Box3();scene.traverse(m=>{if(m.isSkinnedMesh){m.computeBoundingBox();box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld));}});if(box.isEmpty())box.setFromObject(scene);
  const center=box.getCenter(new T.Vector3()),scale=height/(box.max.y-box.min.y);
  if(scene.userData.creature)center.set(0,0,0);
  return new T.Matrix4().makeScale(scale,scale,scale).multiply(new T.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z));
}
export async function bakeAnimation(asset,names,mobile=false){
  const scene=cloneSkeleton(asset.scene),normalizer=normalizeMatrix(scene,1.9),mixer=new T.AnimationMixer(scene),parts=[];
  scene.traverse(m=>{if(m.isMesh){const geometry=m.geometry.clone(),working=geometry.clone();parts.push({source:m,gear:asset.soldier&&veteranGear[m.material.name]?m.material.name:null,geometry,working,groups:smoothGroups(geometry),count:geometry.attributes.position.count,material:m.material});}});
  const clips={},samples=[];
  for(const name of names){const clip=asset.animations.find(a=>a.name===name);if(!clip)continue;const count=asset.creature?(mobile?15:23):mobile?Math.min(22,Math.max(9,Math.ceil(clip.duration*15))):Math.min(40,Math.max(12,Math.ceil(clip.duration*24)));clips[name]={start:samples.length,count,duration:clip.duration};for(let i=0;i<count;i++)samples.push({clip,t:clip.duration*i/(count-1)});}
  // Frames are tightly packed. The vertex shader already addresses them by linear index.
  const compact=mobile||asset.creature;
  const BufferType=compact?Uint16Array:Float32Array,type=compact?T.HalfFloatType:T.FloatType;
  const encode=compact?T.DataUtils.toHalfFloat:x=>x,one=encode(1);
  for(const part of parts){
    part.width=Math.min(1024,part.count);
    part.stride=part.count;
    part.height=Math.ceil(part.stride*samples.length/part.width);
    part.positions=new BufferType(part.width*part.height*4);
    part.normals=new BufferType(part.positions.length);
  }
  let lastYield=performance.now();
  let current=null;const vertex=new T.Vector3();
  for(const [frame,{clip,t}] of samples.entries()){
    if(current!==clip){mixer.stopAllAction();mixer.clipAction(clip).reset().play();current=clip;}mixer.setTime(t);if(asset.soldier)poseSoldier(scene);scene.updateMatrixWorld(true);scene.traverse(m=>{if(m.isSkinnedMesh)m.skeleton.update();});
    for(const part of parts){const p=part.working.attributes.position;
      for(let i=0;i<part.count;i++){part.source.getVertexPosition(i,vertex);vertex.applyMatrix4(part.source.matrixWorld).applyMatrix4(normalizer);p.setXYZ(i,vertex.x,vertex.y,vertex.z);const n=(frame*part.stride+i)*4;part.positions[n]=encode(vertex.x);part.positions[n+1]=encode(vertex.y);part.positions[n+2]=encode(vertex.z);part.positions[n+3]=one;}
      smoothNormals(part.working,part.groups);const normals=part.working.attributes.normal;
      for(let i=0;i<part.count;i++){const n=(frame*part.stride+i)*4;part.normals[n]=encode(normals.getX(i));part.normals[n+1]=encode(normals.getY(i));part.normals[n+2]=encode(normals.getZ(i));part.normals[n+3]=one;}
    }
    if(performance.now()-lastYield>14){
      await new Promise(resolve=>setTimeout(resolve,0));
      lastYield=performance.now();
    }
  }
  mixer.stopAllAction();mixer.uncacheRoot(scene);
  for(const part of parts){
    part.positionTexture=new T.DataTexture(part.positions,part.width,part.height,T.RGBAFormat,type);part.normalTexture=new T.DataTexture(part.normals,part.width,part.height,T.RGBAFormat,type);
    for(const tex of [part.positionTexture,part.normalTexture]){tex.minFilter=tex.magFilter=T.NearestFilter;tex.needsUpdate=true;}
    part.geometry.deleteAttribute('skinIndex');part.geometry.deleteAttribute('skinWeight');part.geometry.setAttribute('vatIndex',new T.Float32BufferAttribute(Array.from({length:part.count},(_,i)=>i),1));
    delete part.positions;delete part.normals;part.working.dispose();delete part.working;delete part.source;delete part.groups;
  }
  return{parts,clips};
}

const vatCode=`
attribute float vatIndex;attribute vec3 animFrame;attribute float actorAlpha;attribute float actorHit;
uniform sampler2D posePositions;uniform sampler2D poseNormals;uniform vec2 poseSize;uniform float poseStride;
varying float vActorAlpha;varying float vActorHit;varying float vActorHeight;
vec3 readPose(sampler2D source,float frame){float index=frame*poseStride+vatIndex;return texture2D(source,(vec2(mod(index,poseSize.x),floor(index/poseSize.x))+.5)/poseSize).xyz;}
`;
// Eye slits and inlaid gems are part of the skin. No extra transparent quads or lights.
function inlays(shader){
  shader.vertexShader='attribute float spark; varying float vSpark;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvSpark=spark;');
  shader.fragmentShader='varying float vSpark;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(vSpark*1.65+.08);');
}
// Paint the actual helmet, vest and sleeves in bind space. The markings follow
// the rig through every pose, including the low-detail mobile mesh.
const veteranGear={
  Helmet_Olive:`
    float stripe=smoothstep(.015,.021,abs(kit.x));
    float rim=smoothstep(1.704,1.713,kit.y);
    trim=stripe*(.15+.85*rim);
    shade=.48+.68*smoothstep(1.718,1.804,kit.y);
    paint=1.0;`,
  Olive_Drab:`
    float chevron=kit.y+.62*abs(kit.x)-1.207;
    float badge=1.0-smoothstep(.025,.034,min(abs(chevron),abs(chevron-.105)));
    trim=max(badge*(1.0-smoothstep(.115,.13,abs(kit.x))),smoothstep(.15,.16,abs(kit.x)));
    shade=.84;
    paint=1.0;`,
  Camo:`
    paint=smoothstep(1.0,1.10,kit.y);
    trim=smoothstep(1.29,1.34,kit.y)*smoothstep(.115,.19,abs(kit.x));
    shade=.48+.5*smoothstep(1.335,1.48,kit.y);`
};
function wireVeteran(shader,gear){
  shader.vertexShader='attribute float soldierRank; varying vec4 vKit;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
    'vKit=vec4(position,soldierRank);\n#include <begin_vertex>');
  shader.fragmentShader='varying vec4 vKit;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 rankGlow=vec3(0.);
    if(vKit.w>.5){
      vec3 kit=vKit.xyz;
      float paint=0.0,trim=0.0,shade=1.0;
      ${veteranGear[gear]}
      vec3 enamel=shade*(vKit.w<1.5 ? vec3(1.,.421,.028) : vec3(.22,.86,1.));
      vec3 vest=vec3(.014,.047,.085)+diffuseColor.rgb*.14;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vest,enamel,trim),paint);
      rankGlow=enamel*trim*paint*.48;
    }`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=rankGlow;');
}
function wireAnimation(material,part,depth=false){
  material.onBeforeCompile=shader=>{
    if(!depth&&part.geometry.attributes.spark)inlays(shader);
    if(!depth&&part.gear)wireVeteran(shader,part.gear);
    Object.assign(shader.uniforms,{posePositions:{value:part.positionTexture},poseNormals:{value:part.normalTexture},poseSize:{value:new T.Vector2(part.width,part.height)},poseStride:{value:part.stride}});
    shader.vertexShader=vatCode+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(mix(readPose(poseNormals,animFrame.x),readPose(poseNormals,animFrame.y),animFrame.z));\n#ifdef USE_TANGENT\nvec3 objectTangent=vec3(tangent.xyz);\n#endif');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','vec3 transformed=mix(readPose(posePositions,animFrame.x),readPose(posePositions,animFrame.y),animFrame.z);vActorAlpha=actorAlpha;vActorHit=actorHit;vActorHeight=transformed.y;');
    shader.fragmentShader='varying float vActorAlpha;varying float vActorHit;varying float vActorHeight;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(vActorAlpha<fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453))discard;');
    if(!depth)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat paintedLight=mix(.70,1.10,smoothstep(.08,1.75,vActorHeight));float pigment=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(pigment),diffuseColor.rgb,1.08)*paintedLight;');
    if(!depth)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.35,.15,.07)*vActorHit;');
  };
  material.customProgramCacheKey=()=>`animated-v5-${part.gear||'plain'}-${!!part.geometry.attributes.spark}-${depth?'depth':'surface'}`;return material;
}
const dummy=new T.Object3D();
export class AnimatedBatch{
  constructor(asset,parent,capacity=270,shadows=true){
    this.asset=asset;this.capacity=capacity;this.group=new T.Group();parent.add(this.group);this.parts=[];
    const ranks=asset.parts.some(p=>p.gear)?new T.InstancedBufferAttribute(new Float32Array(capacity),1):null;
    this.ranks=ranks;
    for(const part of asset.parts){
      const geometry=part.geometry.clone(),frames=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3),alpha=new T.InstancedBufferAttribute(new Float32Array(capacity),1),hit=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
      if(part.gear)geometry.setAttribute('soldierRank',ranks);
      geometry.setAttribute('animFrame',frames);geometry.setAttribute('actorAlpha',alpha);geometry.setAttribute('actorHit',hit);
      const material=wireAnimation(part.material.clone(),part),mesh=new T.InstancedMesh(geometry,material,capacity);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.castShadow=shadows;mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.count=0;mesh.customDepthMaterial=wireAnimation(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),part,true);this.group.add(mesh);this.parts.push({mesh,frames,alpha,hit});
    }
  }
  update(actors){
    const n=Math.min(actors.length,this.capacity);
    if(this.ranks&&n){
      for(let i=0;i<n;i++)this.ranks.setX(i,actors[i].rank||0);
      this.ranks.needsUpdate=true;
    }
    for(const part of this.parts){part.mesh.count=n;part.mesh.visible=n>0;if(!n)continue;
      for(let i=0;i<n;i++){const a=actors[i],clip=this.asset.clips[a.clip]||Object.values(this.asset.clips)[0],phase=a.once?Math.min(.99999,Math.max(0,a.time/clip.duration)):((a.time/clip.duration)%1+1)%1,frame=phase*(clip.count-1),lo=Math.floor(frame),hi=Math.min(clip.count-1,lo+1);
        part.frames.setXYZ(i,clip.start+lo,clip.start+hi,frame-lo);part.alpha.setX(i,a.alpha??1);part.hit.setX(i,a.hit||0);
        dummy.position.set(a.x,a.y||0,a.z);dummy.rotation.set(a.pitch||0,a.rotation||0,a.roll||0);dummy.scale.setScalar(a.scale||1);dummy.updateMatrix();part.mesh.setMatrixAt(i,dummy.matrix);
      }
      part.frames.needsUpdate=part.alpha.needsUpdate=part.hit.needsUpdate=part.mesh.instanceMatrix.needsUpdate=true;
    }
  }
}

// A Fresnel rim on the skinned surface keeps every limb and silhouette in
// sync with the pose. One uniform shared by the rig, no outline render pass.
function wireWound(shader,wound){
  shader.uniforms.bossWound=wound;
  shader.fragmentShader='uniform float bossWound;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float facing=abs(dot(normal,normalize(vViewPosition)));
    float rim=1.0-smoothstep(0.06,0.64,facing);
    outgoingLight+=bossWound*(vec3(.39,.021,.005)+rim*vec3(3.35,.37,.017));
    #include <opaque_fragment>
  `);
}
export function createRig(asset,parent,height){
  const wound={value:0};
  const model=cloneSkeleton(asset.scene),normalizer=normalizeMatrix(model,height),group=new T.Group(),pivot=new T.Group();pivot.matrix.copy(normalizer);pivot.matrixAutoUpdate=false;pivot.add(model);group.add(pivot);parent.add(group);
  model.traverse(m=>{if(!m.isMesh)return;m.material=m.material.clone();m.material.onBeforeCompile=shader=>{if(asset.creature)inlays(shader);wireWound(shader,wound);shader.uniforms.styleHeight={value:height};shader.vertexShader='varying float figureHeight;uniform float styleHeight;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nfigureHeight=(modelMatrix*vec4(transformed,1.)).y/styleHeight;');shader.fragmentShader='varying float figureHeight;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\nfloat valueLight=mix(.71,1.10,smoothstep(.03,.9,figureHeight));float pigment=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));diffuseColor.rgb=mix(vec3(pigment),diffuseColor.rgb,1.06)*valueLight;');};m.material.customProgramCacheKey=()=>asset.creature?'ember-guardian':'ember-boss';});
  const mixer=new T.AnimationMixer(model),actions=new Map(asset.animations.map(clip=>[clip.name,mixer.clipAction(clip)]));let current=null;
  return{group,model,mixer,actions,wound,play(name,once=false,speed=1){const next=actions.get(name)||actions.get('Idle')||actions.values().next().value;if(!next)return;if(current!==next){next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).play();next.setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);next.clampWhenFinished=once;if(current)current.crossFadeTo(next,.16,false);current=next;}else next.setEffectiveTimeScale(speed);},update(dt){mixer.update(dt);if(asset.soldier)poseSoldier(model);}};
}
