import * as T from './vendor/three.module.js';
import {routePose} from './journey.js?v=0.29';
import {formation,weaponProfile} from './core.js?v=0.29';
import {geometry as G,material as mat,unlit,addMesh as mesh,instances,transform as set,radialTexture} from './render-utils.js?v=0.29';
import {CharacterStage} from './character-stage.js?v=0.31';
import {installLighting,buildEnvironment} from './environment.js?v=0.31';
import {PostFX} from './postfx.js?v=0.29';
import {renderProfile,GRAPHICS_QUALITIES} from './render-quality.js?v=0.29';
import {Weather} from './weather.js?v=0.29';
import {biomeForWave} from './biomes.js?v=0.29';
import {BossRocks} from './action-art.js?v=0.29';
import {TRACK} from './track.js?v=0.29';

const sharedGeometry=new Set(Object.values(G));
function labelSprite(){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
  sprite.scale.set(2.85,1.43,1);sprite.userData={canvas:c,texture};return sprite;
}

function bossWarningTexture(){const c=document.createElement('canvas');c.width=128;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='rgba(255,88,48,.15)';ctx.fillRect(0,0,128,512);ctx.strokeStyle='#ff653e';ctx.lineWidth=5;ctx.strokeRect(4,-4,120,520);ctx.strokeStyle='#ffb05b';ctx.lineWidth=7;ctx.lineJoin='round';for(let y=-20;y<512;y+=72){ctx.beginPath();ctx.moveTo(24,y+8);ctx.lineTo(64,y+38);ctx.lineTo(104,y+8);ctx.stroke();}const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture;}

export class GameScene{
  constructor(canvas,onProgress=()=>{},options={}){
    this.canvas=canvas;this.options=options;this.quality=GRAPHICS_QUALITIES.includes(options.quality)?options.quality:'sharp';this.coarsePointer=window.matchMedia('(pointer:coarse)').matches;this.limitedShadows=this.coarsePointer||window.innerWidth<800||(navigator.deviceMemory&&navigator.deviceMemory<=4);
    const lightAssets=this.limitedShadows||this.quality==='economy';
    this.renderer=new T.WebGLRenderer({canvas,antialias:!lightAssets,alpha:false,powerPreference:'high-performance'});
    this.renderer.localClippingEnabled=true;
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.info.autoReset=false;
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(48,1,.75,650);
    this.cameraX=0;this.ambientTime=0;this.shake=0;this.recoil=0;this.previousPlayerX=0;this.movement=0;
    this.targetModels=new Map();this.hazardModels=new Map();this.warningTexture=bossWarningTexture();this.particles=[];this.blastRings=[];
    this.farTargetPools=new Map();this.targetMatrix=new T.Matrix4();
    this.lighting=installLighting(this.scene,this.renderer,this.limitedShadows);
    let natureProgress=0,characterProgress=0;const progress=()=>onProgress(characterProgress*.8+natureProgress*.2);const world=buildEnvironment(this.scene,p=>{natureProgress=p;progress();},{mobile:lightAssets});this.environment=world;this.world=world.world;this.dust=world.motes;this.dustData=world.moteData;
    this.characters=new CharacterStage(this.scene,p=>{characterProgress=p;progress();},lightAssets);this.ready=Promise.all([this.characters.ready,world.ready]).then(()=>{this.applyTextureFiltering();return this.characters;});
    this.projectiles={};const colors={rifle:0xf9e6ba,machine:0xffcb70,plasma:0x72efff,rocket:0xff925c};
    for(const kind of Object.keys(colors)){
      const geo=kind==='plasma'?G.sphere:kind==='rocket'?G.cone:G.box;
      this.projectiles[kind]={core:instances(geo,unlit(colors[kind],{toneMapped:false}),1000,this.scene,1,false),glow:instances(G.sphere,unlit(colors[kind],{transparent:true,opacity:.2,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),1000,this.scene,1,false)};
    }
    this.muzzle=instances(G.sphere,unlit(0xffedc4,{toneMapped:false}),30,this.scene,1,false);
    this.flash=new T.PointLight(0xffd5a4,0,9,2);this.scene.add(this.flash);
    this.particleMesh=instances(G.box,unlit(0xffffff,{toneMapped:false}),850,this.scene,1,false);
    this.ringGeometry=new T.RingGeometry(.8,1,48);this.smokeTexture=radialTexture();this.bossRocks=new BossRocks(this.scene,this.smokeTexture);
    this.contactShadows=instances(new T.PlaneGeometry(1,1),unlit(0x12212a,{map:this.smokeTexture,transparent:true,opacity:.22,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),512,this.scene,1,false);
    this.preview=Array.from({length:51},(_,i)=>({id:i+1,x:(i%3-1)*.92,z:-8-Math.floor(i/3)*1.62,phase:i,kind:i%19===0?'brute':i%13===0?'runner':'normal',hit:0}));
    this.post=new PostFX(this.renderer);this.resize();window.addEventListener('resize',()=>this.resize());
    this.weather=new Weather(this.scene,this.limitedShadows);this.setEffects(options);this.frameStats={cpuMs:0,triangles:0,calls:0};
  }
  setEffects({weather=true,shadows=!this.limitedShadows}={}){
    this.weather.enabled=weather;
    this.dust.visible=weather;
    this.renderer.shadowMap.enabled=shadows;
    this.lighting.sun.castShadow=shadows;
  }
  resize(){
    const w=window.innerWidth,h=window.innerHeight;this.width=w;this.height=h;this.mobile=w<800;
    this.renderSettings=renderProfile({width:w,height:h,devicePixelRatio:this.options.pixelRatioOverride??window.devicePixelRatio,coarsePointer:this.coarsePointer,quality:this.quality,maxTextureSize:this.renderer.capabilities.maxTextureSize});this.renderer.setDrawingBufferSize(w,h,this.renderSettings.pixelRatio);this.camera.aspect=w/h;this.camera.fov=this.mobile?54:48;this.camera.updateProjectionMatrix();
    this.post.direct=this.renderSettings.direct;this.post.resize(w,h,this.renderSettings.pixelRatio);
  }
  setQuality(quality){this.quality=GRAPHICS_QUALITIES.includes(quality)?quality:'sharp';this.resize();this.applyTextureFiltering();}
  applyTextureFiltering(){
    const level=Math.max(1,Math.min(this.renderSettings.anisotropy,this.renderer.capabilities.getMaxAnisotropy())),seen=new Set(),roots=[this.scene,...Object.values(this.characters?.library?.assets||{}).map(asset=>asset.scene)];
    for(const root of roots)root.traverse(mesh=>{if(!mesh.material)return;for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']){const texture=material[key];if(!texture||seen.has(texture))continue;seen.add(texture);if(texture.anisotropy!==level){texture.anisotropy=level;texture.needsUpdate=true;}}});
  }
  createTarget(target,weaponLevel){
    const g=new T.Group(),color=target.kind==='squad'?0x71e5db:target.kind==='speed'?0xd5fa58:0xffc58a;
    const metal=mat(0x405764,{metalness:.7,roughness:.36}),dark=mat(0x172b3b,{metalness:.5,roughness:.42}),edge=mat(0xa2b8c2,{metalness:.72,roughness:.27});
    const glow=mat(color,{emissive:color,emissiveIntensity:.7,roughness:.25,metalness:.2});
    mesh(G.round,dark,g,0,.2,0,2.4,.4,1.58).receiveShadow=false;mesh(G.round,metal,g,0,.37,0,2.18,.16,1.36).receiveShadow=false;
    for(const x of [-1.12,1.12])for(const z of [-.58,.58]){mesh(G.round,edge,g,x,.3,z,.18,.35,.2);mesh(G.sphere,glow,g,x,.55,z,.075,.075,.075);}
    mesh(G.round,glow,g,0,.2,.79,1.75,.07,.03);
    if(target.kind==='weapon'){
      mesh(G.cylinder,metal,g,0,.74,0,.19,.68,.19);
      const gun=this.characters.weapon();if(gun){gun.position.set(0,1.28,0);gun.rotation.y=.3;g.add(gun);g.userData.gun=gun;}
    }else if(target.kind==='squad'){
      // The recruit uses the same animated soldier batch as the active squad.
      for(const x of [-.85,.85])mesh(G.round,glow,g,x,.53,0,.08,.07,1.1);
    }else{
      const olive=mat(0x677561,{metalness:.48,roughness:.5});
      mesh(G.round,olive,g,0,.83,0,1.36,.74,.92);mesh(G.box,dark,g,0,1.19,0,1.18,.025,.75);
      const lid=new T.Group();lid.position.set(0,1.2,-.44);lid.rotation.x=-.65;g.add(lid);mesh(G.round,olive,lid,0,.28,0,1.38,.55,.09);mesh(G.round,edge,lid,0,.48,.055,.37,.09,.05);
      for(const x of [-.57,.57])mesh(G.round,edge,g,x,.83,.47,.1,.35,.035);
      const ammo=this.characters.prop('fire-rate',.58);if(ammo){ammo.position.set(0,1.31,0);ammo.rotation.y=.12;g.add(ammo);g.userData.ammo=ammo;}
      g.userData.chargeLights=[];for(let i=0;i<3;i++){const light=mesh(G.round,glow.clone(),g,(i-1)*.25,.84,.482,.14,.08,.025);g.userData.chargeLights.push(light);}
    }
    if(target.kind==='squad'){const foot=mesh(new T.PlaneGeometry(1,1),unlit(0x15252a,{map:this.smokeTexture,transparent:true,opacity:.18,alphaTest:.008,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),g,0,.465,0,.74,.56,1);foot.rotation.x=-Math.PI/2;foot.castShadow=foot.receiveShadow=false;}else{const hologram=mesh(new T.CircleGeometry(1,48),unlit(color,{transparent:true,opacity:.1,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),g,0,.495,0,1.03,1.03,1);hologram.rotation.x=-Math.PI/2;hologram.castShadow=hologram.receiveShadow=false;}
    const sp=labelSprite();sp.position.set(0,target.kind==='squad'?3.02:2.67,0);g.add(sp);g.userData.label=sp;g.userData.lastKey='';g.userData.glow=glow;this.scene.add(g);return g;
  }
  updateTargetLabel(model,target,weaponLevel){
    const key=Math.ceil(target.hp)+':'+weaponLevel;if(key===model.userData.lastKey)return;model.userData.lastKey=key;
    const sp=model.userData.label,ctx=sp.userData.canvas.getContext('2d'),color=target.kind==='squad'?'#36c4ac':target.kind==='speed'?'#738de0':'#edaa46';
    ctx.clearRect(0,0,512,256);ctx.fillStyle='#142e4b';ctx.beginPath();ctx.roundRect(8,16,496,236,36);ctx.fill();
    const fill=ctx.createLinearGradient(0,8,0,235);fill.addColorStop(0,color);fill.addColorStop(1,target.kind==='squad'?'#198778':target.kind==='speed'?'#475fa7':'#b96c2b');ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(9,7,494,230,34);ctx.fill();ctx.strokeStyle='#163453';ctx.lineWidth=9;ctx.stroke();
    ctx.strokeStyle='#ffffff55';ctx.lineWidth=5;ctx.beginPath();ctx.roundRect(22,20,468,204,25);ctx.stroke();ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 33px Trebuchet MS,Arial';
    const weapon=target.kind==='weapon';ctx.fillStyle='#f4faff';ctx.shadowColor='#16345388';ctx.shadowOffsetY=3;ctx.fillText(weapon?['ПУЛЕМЁТ','ПЛАЗМА','РАКЕТЫ'][Math.min(2,weaponLevel)]:target.kind==='squad'?'БОЕЦ':'СКОРОСТЬ',256,44);
    ctx.font='900 111px Trebuchet MS,Arial';ctx.lineWidth=8;ctx.strokeStyle='#163453';const value=target.distant&&weapon?'?':weapon?String(Math.max(0,Math.ceil(target.hp))):target.kind==='squad'?'+1':'+8%';ctx.strokeText(value,256,117);ctx.fillStyle='#fff9e6';ctx.fillText(value,256,117);ctx.shadowOffsetY=0;
    ctx.fillStyle='#163453';ctx.beginPath();ctx.roundRect(35,193,442,22,10);ctx.fill();const progress=weapon?Math.max(0,target.hp/target.maxHp):Math.min(1,1-target.hp/target.maxHp);if(progress>0){ctx.fillStyle='#ffe07f';ctx.beginPath();ctx.roundRect(40,198,432*progress,12,6);ctx.fill();}sp.userData.texture.needsUpdate=true;
  }
  renderFarTargets(targets,weaponLevel){
    for(const kind of ['squad','speed','weapon']){
      const actors=targets.filter(t=>t.kind===kind);let pool=this.farTargetPools.get(kind);
      if(!pool&&actors.length){
        const template=this.createTarget({kind},weaponLevel);template.updateMatrixWorld(true);const parts=[];
        template.traverse(part=>{if(part.isMesh){const batch=instances(part.geometry,part.material,64,this.scene,1,false);batch.receiveShadow=false;parts.push({batch,local:part.matrixWorld.clone()});}});
        const label=template.userData.label,labelBatch=instances(new T.PlaneGeometry(2.85,1.43),new T.MeshBasicMaterial({map:label.userData.texture,transparent:true,depthTest:false,depthWrite:false}),64,this.scene,1,false);labelBatch.receiveShadow=false;labelBatch.renderOrder=2;
        pool={template,parts,labelBatch};template.removeFromParent();this.farTargetPools.set(kind,pool);
      }
      if(!pool)continue;
      for(const{batch,local}of pool.parts){batch.count=actors.length;for(let i=0;i<actors.length;i++){this.targetMatrix.makeTranslation(actors[i].x,0,actors[i].z).multiply(local);batch.setMatrixAt(i,this.targetMatrix);}batch.instanceMatrix.needsUpdate=true;}
      if(actors.length)this.updateTargetLabel(pool.template,{...actors[0],hp:0,maxHp:1,distant:true},weaponLevel);
      pool.labelBatch.count=actors.length;for(let i=0;i<actors.length;i++){this.targetMatrix.compose(new T.Vector3(actors[i].x,kind==='squad'?3.02:2.67,actors[i].z),this.camera.quaternion,new T.Vector3(1,1,1));pool.labelBatch.setMatrixAt(i,this.targetMatrix);}pool.labelBatch.instanceMatrix.needsUpdate=true;
    }
  }
  disposeModel(g){
    const materials=new Set(),geometries=new Set();g.traverse(n=>{if(n.material)materials.add(n.material);if(n.geometry&&!sharedGeometry.has(n.geometry))geometries.add(n.geometry);});
    for(const m of materials){if(!m.userData.assetMaterial&&m.map!==this.smokeTexture)m.map?.dispose();m.dispose();}for(const geo of geometries)geo.dispose();g.removeFromParent();
  }
  targetOpacity(model,alpha){model.traverse(o=>{for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){if(m.userData.originalTransparent===undefined){m.userData.originalTransparent=m.transparent;m.userData.originalOpacity=m.opacity;}m.transparent=alpha<.999||m.userData.originalTransparent;m.opacity=m.userData.originalOpacity*alpha;}});}
  particlesAt(x,z,color,count=14,big=false){
    const c=new T.Color(color);for(let i=0;i<count;i++){if(this.particles.length>=800)this.particles.shift();const a=Math.random()*Math.PI*2,v=(big?4:2)+Math.random()*4;this.particles.push({x,y:.45+Math.random(),z,vx:Math.cos(a)*v,vy:1+Math.random()*4,vz:Math.sin(a)*v,life:.25+Math.random()*.55,color:c,s:.025+Math.random()*.065});}
  }
  event(e){
    if(Number.isFinite(e.z))e={...e,z:e.z-(this.combatOffset||0)};this.characters.event(e);
    if(e.type==='weaponDrop'){this.particlesAt(e.x,e.z,'#ffd3a0',45,true);this.shake=.12;}
    if(e.type==='boss'){this.shake=.2;}
    if(e.type==='kill')this.particlesAt(e.x,e.z,e.kind==='boss'?'#ff9e7d':e.kind==='runner'?'#b8a77f':'#a2b3a0',e.kind==='boss'?100:14,e.kind==='boss');
    if(e.type==='impact')this.particlesAt(e.x,e.z,e.color,4);
    if(e.type==='pickup')this.particlesAt(e.x,e.z,e.kind==='squad'?'#9aece1':e.kind==='weapon'?'#ffcf98':'#d5fa58',32);
    if(e.type==='journeyCross'){this.particlesAt(-4.7,e.z,'#ffcf70',24);this.particlesAt(4.7,e.z,'#91e4f2',24);}
    if(e.type==='shoot')this.recoil=1;
    if(e.type==='hurt')this.shake=.3;
    if(e.type==='slam'){this.particlesAt(e.x,e.z,'#c7b9a2',48,true);this.shake=.25;}
    if(e.type==='start'){this.bossRocks.clear();this.combatOffset=this.routeOffset=0;this.environment.reset();for(const g of this.targetModels.values())this.disposeModel(g);this.targetModels.clear();this.particles=[];this.recoil=0;this.previousPlayerX=0;}
  }
  blast(e){
    e={...e,z:e.z-(this.combatOffset||0)};const ring=mesh(this.ringGeometry,unlit(0xffb073,{toneMapped:false,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),this.scene,e.x,.075,e.z);ring.rotation.x=-Math.PI/2;ring.castShadow=false;
    this.blastRings.push({mesh:ring,age:0,radius:e.radius});this.particlesAt(e.x,e.z,'#ffc079',12);
    if(this.blastRings.length>40){const old=this.blastRings.shift();old.mesh.removeFromParent();old.mesh.material.dispose();}
  }
  renderProjectiles(bullets,dt){
    const counts={rifle:0,machine:0,plasma:0,rocket:0};
    for(const b of bullets){const kind=b.kind||'rifle',i=counts[kind]++,p=this.projectiles[kind];if(i>=1000)continue;
      if(kind==='plasma'){set(p.core,i,b.x,1.05,b.z,.105,.105,.28);set(p.glow,i,b.x,1.05,b.z+.13,.24,.24,.52);}
      else if(kind==='rocket'){set(p.core,i,b.x,1.05,b.z,.10,.55,.10,-Math.PI/2);set(p.glow,i,b.x,1.05,b.z+.57,.105,.105,.75);}
      else{const len=kind==='machine'?1.1:.48;set(p.core,i,b.x,1.05,b.z,.025,.025,len);set(p.glow,i,b.x,1.05,b.z+.12,.07,.07,len+.16);}
    }
    for(const kind of Object.keys(counts))for(const m of Object.values(this.projectiles[kind])){m.count=Math.min(1000,counts[kind]);m.instanceMatrix.needsUpdate=true;}
    for(const ring of this.blastRings){ring.age+=dt;ring.mesh.scale.setScalar(ring.radius*(.15+ring.age*1.7));ring.mesh.material.opacity=Math.max(0,.8*(1-ring.age/.55));}
    this.blastRings=this.blastRings.filter(r=>{if(r.age<.55)return true;r.mesh.removeFromParent();r.mesh.material.dispose();return false;});
  }
  pointerX(clientX){
    const playerZ=7-(this.routeOffset||0),p=new T.Vector3(0,1,playerZ).project(this.camera),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(clientX/this.width*2-1,p.y),this.camera);
    const out=new T.Vector3();ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),-playerZ),out);return out.x;
  }
  render(game,dt){
    const started=performance.now();this.renderer.info.reset();dt=Math.min(.05,dt);if(game.mode!=='paused')this.ambientTime+=dt;
    const menu=game.mode==='menu',t=this.ambientTime,active=game.mode==='playing',journey=game.journey,travel=routePose(menu?null:game);this.combatOffset=travel.combatOffset;this.routeOffset=travel.offset;this.environment.update(menu?1:game.wave,active||menu?dt:0,this.lighting,this.renderer,journey,game,this.ambientTime);
    const target=menu&&!this.mobile?-7.7:0;this.cameraX+=(target-this.cameraX)*Math.min(1,dt*4);this.shake=Math.max(0,this.shake-dt);const jitter=this.shake*(Math.random()-.5)*.4;
    const gallery=this.characters.galleryIndex!==null;
    if(gallery){this.camera.position.set(this.mobile?4:5,this.mobile?8:6.8,this.mobile?20:14);this.camera.lookAt(0,this.mobile?1.4:2.7,0);}else if(this.inspectionCamera){this.camera.position.copy(this.inspectionCamera.position);this.camera.lookAt(this.inspectionCamera.target);}else{this.camera.position.set(this.cameraX+jitter+travel.cameraArc,22-travel.cameraDip,30-travel.offset+travel.cameraLag);this.camera.lookAt(this.cameraX,travel.lookY,-15-travel.offset+travel.cameraLag*.2);}this.camera.updateMatrixWorld();
    if(this.dust.visible){for(let i=0;i<this.dustData.length;i++){const d=this.dustData[i];set(this.dust,i,d.x+Math.sin(t*.2+i)*.3,d.y,((d.z+t*.35+70)%85)-65,d.s,d.s,d.s);}this.dust.count=this.dustData.length;this.dust.instanceMatrix.needsUpdate=true;}
    const weapon=weaponProfile(game.equippedLevel()).kind;this.recoil=Math.max(0,this.recoil-dt*10);
    this.movement=Math.min(1,Math.max(Math.abs(game.x-this.previousPlayerX)*5,this.movement-dt*3));this.previousPlayerX=game.x;
    const soldiers=this.characters.soldierPoses(formation(menu?1:Math.min(30,game.squad)).map(p=>({x:(menu?0:T.MathUtils.lerp(game.x,0,travel.center))+p.x,z:7+p.z-travel.offset,phase:t*13,moving:active&&this.movement>.03})),active?dt:0);
    const enemies=menu?this.preview.map(e=>({...e,z:e.z+Math.sin(t*.45+e.phase)*.4,phase:e.phase+t*4})):game.enemies.map(e=>({...e,z:e.z-travel.combatOffset,...(journey?{motionSpeed:0}:{})}));
    const targetList=gallery||!this.characters.library?[]:menu?[{id:'p1',kind:'squad',x:-4.2,z:-3,hp:22,maxHp:22},{id:'p2',kind:'squad',x:-4.2,z:-14,hp:22,maxHp:22},{id:'p3',kind:'speed',x:4.2,z:-3,hp:34,maxHp:34},{id:'p4',kind:'weapon',x:4.2,z:-20,hp:300,maxHp:300}]:game.targets.map(o=>({...o,z:o.z-travel.combatOffset}));
    this.characters.render({game,soldiers,enemies:enemies.slice(0,TRACK.maxEnemies),recruitTargets:targetList.filter(o=>o.kind==='squad'),menu,t:menu?t:game.time+(journey?.elapsed||0),dt:active||menu?dt:0,movement:journey?travel.run:this.movement,recoil:this.recoil});
    const contacts=[...soldiers,...enemies.filter(e=>e.z>-65-travel.offset&&e.alpha!==0)];this.contactShadows.count=Math.min(512,contacts.length);for(let i=0;i<this.contactShadows.count;i++){const p=contacts[i],r=p.kind==='brute'?1.5:.94;set(this.contactShadows,i,p.x,.03,p.z,r,r,1,-Math.PI/2);}this.contactShadows.instanceMatrix.needsUpdate=true;
    const shooters=soldiers.filter(p=>!p.joining);this.muzzle.count=active&&!journey&&!gallery&&this.recoil>.35?shooters.length:0;
    for(let i=0;i<this.muzzle.count;i++){const p=shooters[i],s=.06+this.recoil*.09;set(this.muzzle,i,p.x+.075,1.05,p.z-.98,s,s,s*2.7);}this.muzzle.instanceMatrix.needsUpdate=true;
    this.flash.position.set(game.x,2.2,5.6-travel.combatOffset);this.flash.intensity=active&&!journey?this.recoil*24:0;
    this.renderProjectiles(menu||journey?[]:game.bullets.map(b=>({...b,z:b.z-travel.combatOffset})),dt);
    const nearTargets=targetList.filter(o=>o.z>=-55-travel.offset);this.renderFarTargets(targetList.filter(o=>o.z<-55-travel.offset),game.weaponLevel);
    const ids=new Set(nearTargets.map(o=>o.id));for(const[id,m]of this.targetModels)if(!ids.has(id)){this.disposeModel(m);this.targetModels.delete(id);}
    for(const o of nearTargets){let m=this.targetModels.get(o.id);if(!m){m=this.createTarget(o,game.weaponLevel);this.targetModels.set(o.id,m);}m.visible=true;this.targetOpacity(m,1);m.position.set(o.x,0,o.z);m.userData.glow.emissiveIntensity=o.hit>0?2:.65;if(m.userData.ammo)m.userData.ammo.rotation.y=.12;m.userData.chargeLights?.forEach((lamp,i)=>lamp.material.emissiveIntensity=o.hit>0?2.2:Math.floor(t*4)%3===i?1.4:.15);if(m.userData.gun){m.userData.gun.rotation.y=.3+Math.sin(t*1.1)*.18;m.userData.gun.position.y=1.28+Math.sin(t*2)*.08;}this.updateTargetLabel(m,o,game.weaponLevel);}
    const hazards=new Set((journey?[]:game.hazards).map(h=>h.id));for(const[id,m]of this.hazardModels)if(!hazards.has(id)){m.removeFromParent();m.geometry.dispose();m.material.dispose();this.hazardModels.delete(id);}
    for(const h of journey?[]:game.hazards){let m=this.hazardModels.get(h.id);if(!m){m=mesh(new T.PlaneGeometry(3.2,24),unlit(0xffffff,{map:this.warningTexture,transparent:true,opacity:.7,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,side:T.DoubleSide}),this.scene,h.x,.045,0);m.rotation.x=-Math.PI/2;m.castShadow=false;this.hazardModels.set(h.id,m);}m.position.z=-travel.combatOffset;m.material.color.setHex(h.fired?0xff6d55:0xffffff);m.material.opacity=h.fired?.92:.62+.17*Math.abs(Math.sin(h.age*13));}
    this.bossRocks.render(menu||journey?[]:game.hazards,this.characters,travel.combatOffset);
    this.particles=this.particles.filter(p=>p.life>0);
    for(let i=0;i<this.particles.length;i++){const p=this.particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=11*dt;if(p.y<.03){p.y=.03;p.vy*=-.2;p.vx*=.8;p.vz*=.8;}const s=p.s*Math.min(1,p.life*5);set(this.particleMesh,i,p.x,p.y,p.z,s,s,s,t*3,i,t);this.particleMesh.setColorAt(i,p.color);}this.particleMesh.count=this.particles.length;this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
    const weatherWave=menu?1:(journey?.fromWave??game.wave),weatherFrom=biomeForWave(weatherWave),weatherTo=biomeForWave(Math.ceil(weatherWave/3)*3+1),atmosphere=this.weather.update(t,-travel.offset,weatherFrom.id,weatherTo.id,travel.locationBlend,this.renderSettings.pixelRatio);this.environment.setWetness(atmosphere.wetness);this.scene.fog.density+=atmosphere.sand*.0016+atmosphere.snow*.0013;
    this.post.render(this.scene,this.camera);this.frameStats={cpuMs:performance.now()-started,triangles:this.renderer.info.render.triangles,calls:this.renderer.info.render.calls};
  }
}
