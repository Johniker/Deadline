import * as T from './vendor/three.module.js';
import {formation,weaponProfile} from './core.js?v=0.8';
import {geometry as G,material as mat,unlit,addMesh as mesh,instances,transform as set,radialTexture} from './render-utils.js?v=0.8';
import {createCrowd,drawCrowd,buildBoss} from './figures.js?v=0.8';
import {installLighting,buildEnvironment} from './environment.js?v=0.8';
import {PostFX} from './postfx.js?v=0.8';

const sharedGeometry=new Set(Object.values(G));
function labelSprite(){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
  sprite.scale.set(2.85,1.43,1);sprite.userData={canvas:c,texture};return sprite;
}

export class GameScene{
  constructor(canvas){
    this.canvas=canvas;this.lowPower=window.innerWidth<700||(navigator.deviceMemory&&navigator.deviceMemory<=4);
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,this.lowPower?1.25:1.75));this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.renderer.info.autoReset=false;
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(48,1,.1,180);
    this.cameraX=0;this.ambientTime=0;this.shake=0;this.recoil=0;this.previousPlayerX=0;this.movement=0;
    this.targetModels=new Map();this.hazardModels=new Map();this.particles=[];this.blastRings=[];
    this.lighting=installLighting(this.scene,this.renderer,this.lowPower);
    const world=buildEnvironment(this.scene);this.world=world.world;this.dust=world.motes;this.dustData=world.moteData;
    this.players=createCrowd(true,this.scene,30);this.monsters=createCrowd(false,this.scene,240);
    const boss=buildBoss(this.scene);this.bossGroup=boss.group;this.bossArms=boss.arms;this.bossCore=boss.reactor;this.bossHalo=boss.halo;
    this.projectiles={};const colors={rifle:0xf9e6ba,machine:0xffcb70,plasma:0x72efff,rocket:0xff925c};
    for(const kind of Object.keys(colors)){
      const geo=kind==='plasma'?G.sphere:kind==='rocket'?G.cone:G.box;
      this.projectiles[kind]={core:instances(geo,unlit(colors[kind],{toneMapped:false}),1000,this.scene,1,false),glow:instances(G.sphere,unlit(colors[kind],{transparent:true,opacity:.2,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),1000,this.scene,1,false)};
    }
    this.muzzle=instances(G.sphere,unlit(0xffedc4,{toneMapped:false}),30,this.scene,1,false);
    this.flash=new T.PointLight(0xffd5a4,0,9,2);this.scene.add(this.flash);
    this.particleMesh=instances(G.box,unlit(0xffffff,{toneMapped:false}),850,this.scene,1,false);
    this.ringGeometry=new T.RingGeometry(.8,1,48);this.smokeTexture=radialTexture();
    this.preview=Array.from({length:51},(_,i)=>({id:i+1,x:(i%3-1)*.92,z:-8-Math.floor(i/3)*1.62,phase:i,kind:i%19===0?'brute':i%13===0?'runner':'normal',hit:0}));
    this.post=new PostFX(this.renderer,this.lowPower);this.resize();window.addEventListener('resize',()=>this.resize());
    this.frameStats={cpuMs:0,triangles:0,calls:0};
  }
  resize(){
    const w=window.innerWidth,h=window.innerHeight;this.width=w;this.height=h;this.mobile=w<800;
    this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.fov=this.mobile?54:48;this.camera.updateProjectionMatrix();
    this.post.resize(w,h,this.renderer.getPixelRatio());
  }
  createTarget(target,weaponLevel){
    const g=new T.Group(),color=target.kind==='squad'?0x71e5db:target.kind==='speed'?0xd5fa58:0xffc58a;
    const metal=mat(0x405764,{metalness:.7,roughness:.36}),dark=mat(0x172b3b,{metalness:.5,roughness:.42}),edge=mat(0xa2b8c2,{metalness:.72,roughness:.27});
    const glow=mat(color,{emissive:color,emissiveIntensity:.7,roughness:.25,metalness:.2});
    mesh(G.round,dark,g,0,.2,0,2.4,.4,1.58);mesh(G.round,metal,g,0,.37,0,2.18,.16,1.36);
    for(const x of [-1.12,1.12])for(const z of [-.58,.58]){mesh(G.round,edge,g,x,.3,z,.18,.35,.2);mesh(G.sphere,glow,g,x,.55,z,.075,.075,.075);}
    mesh(G.round,glow,g,0,.2,.79,1.75,.07,.03);
    if(target.kind==='weapon'){
      mesh(G.cylinder,metal,g,0,.74,0,.19,.68,.19);
      const gun=new T.Group();gun.position.set(0,1.22,0);gun.rotation.y=.3;g.add(gun);
      mesh(G.round,metal,gun,0,0,0,1.02,.52,.85);mesh(G.round,dark,gun,0,.13,-.37,.67,.23,.47);
      if(weaponLevel>=2){for(const x of [-.25,.25]){mesh(G.cylinder,dark,gun,x,0,.32,.19,1.26,.19).rotation.x=Math.PI/2;mesh(G.cone,glow,gun,x,0,1.01,.18,.4,.18).rotation.x=Math.PI/2;}}
      else if(weaponLevel===1){mesh(G.sphere,glow,gun,0,.02,.61,.29,.29,.38);mesh(new T.TorusGeometry(.34,.055,8,24),edge,gun,0,.02,.63);}
      else{for(let j=0;j<4;j++){const a=j*Math.PI/2;mesh(G.cylinder,edge,gun,Math.cos(a)*.14,Math.sin(a)*.14,.65,.065,.9,.065).rotation.x=Math.PI/2;}mesh(new T.TorusGeometry(.25,.05,8,24),dark,gun,0,0,.97);}
    }else if(target.kind==='squad'){
      mesh(G.round,glow,g,0,1.04,0,.48,.65,.31);mesh(G.sphere,glow,g,0,1.61,0,.25,.28,.24);
      for(const side of [-1,1]){mesh(G.limb,metal,g,side*.15,.58,0,.12,.17,.12);mesh(G.limb,glow,g,side*.32,1.05,0,.09,.22,.1);mesh(G.round,edge,g,side*.15,.33,.06,.22,.16,.29);}
    }else{
      const rotor=new T.Group();rotor.position.y=1.16;g.add(rotor);mesh(G.sphere,glow,rotor,0,0,0,.3,.3,.3);
      const ring=mesh(new T.TorusGeometry(.58,.065,10,36),edge,rotor);ring.rotation.x=.45;mesh(new T.TorusGeometry(.44,.035,8,32),glow,rotor).rotation.y=Math.PI/2;g.userData.rotor=rotor;
    }
    const hologram=mesh(new T.CircleGeometry(1,48),unlit(color,{transparent:true,opacity:.1,blending:T.AdditiveBlending,depthWrite:false}),g,0,.45,0,1.03,1.03,1);hologram.rotation.x=-Math.PI/2;hologram.castShadow=false;
    const sp=labelSprite();sp.position.set(0,2.67,0);g.add(sp);g.userData.label=sp;g.userData.lastKey='';g.userData.glow=glow;this.scene.add(g);return g;
  }
  updateTargetLabel(model,target,weaponLevel){
    const key=Math.ceil(target.hp)+':'+weaponLevel;if(key===model.userData.lastKey)return;model.userData.lastKey=key;
    const sp=model.userData.label,ctx=sp.userData.canvas.getContext('2d'),color=target.kind==='squad'?'#9aece1':target.kind==='speed'?'#d5fa58':'#ffce98';
    ctx.clearRect(0,0,512,256);const fill=ctx.createLinearGradient(0,0,512,256);fill.addColorStop(0,'#1c3445f0');fill.addColorStop(1,'#0c1826ef');ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(8,5,496,245,18);ctx.fill();ctx.strokeStyle=color+'77';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=color;ctx.fillRect(8,28,5,76);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 35px Arial';
    const weapon=target.kind==='weapon';ctx.fillText(weapon?['ПУЛЕМЁТ','ПЛАЗМА','РАКЕТЫ'][Math.min(2,weaponLevel)]:target.kind==='squad'?'ПОПОЛНЕНИЕ':'СКОРОСТРЕЛЬНОСТЬ',256,43);
    ctx.font='800 95px Arial';ctx.fillStyle='#f0f3e8';ctx.fillText(weapon?String(Math.max(0,Math.ceil(target.hp))):target.kind==='squad'?'+1':'+8%',256,120);
    ctx.font='500 24px Arial';ctx.fillStyle='#b1c2ca';ctx.fillText(weapon?'УРОНА ДО ОРУЖИЯ':target.kind==='squad'?'БОЕЦ':'ТЕМП ОГНЯ',256,188);
    ctx.fillStyle=color+'33';ctx.fillRect(32,220,448,6);ctx.fillStyle=color;ctx.fillRect(32,220,448*(weapon?Math.max(0,target.hp/target.maxHp):Math.min(1,1-target.hp/target.maxHp)),6);sp.userData.texture.needsUpdate=true;
  }
  disposeModel(g){
    const materials=new Set(),geometries=new Set();g.traverse(n=>{if(n.material)materials.add(n.material);if(n.geometry&&!sharedGeometry.has(n.geometry))geometries.add(n.geometry);});
    for(const m of materials){m.map?.dispose();m.dispose();}for(const geo of geometries)geo.dispose();g.removeFromParent();
  }
  particlesAt(x,z,color,count=14,big=false){
    const c=new T.Color(color);for(let i=0;i<count;i++){if(this.particles.length>=800)this.particles.shift();const a=Math.random()*Math.PI*2,v=(big?4:2)+Math.random()*4;this.particles.push({x,y:.45+Math.random(),z,vx:Math.cos(a)*v,vy:1+Math.random()*4,vz:Math.sin(a)*v,life:.25+Math.random()*.55,color:c,s:.025+Math.random()*.065});}
  }
  event(e){
    if(e.type==='kill')this.particlesAt(e.x,e.z,e.kind==='boss'?'#ff9e7d':e.kind==='runner'?'#b8a77f':'#a2b3a0',e.kind==='boss'?100:14,e.kind==='boss');
    if(e.type==='impact')this.particlesAt(e.x,e.z,e.color,4);
    if(e.type==='pickup')this.particlesAt(e.x,e.z,e.kind==='squad'?'#9aece1':e.kind==='weapon'?'#ffcf98':'#d5fa58',32);
    if(e.type==='shoot')this.recoil=1;
    if(e.type==='hurt')this.shake=.3;
    if(e.type==='slam'){this.particlesAt(e.x,e.z,'#ffb37b',55,true);this.shake=.25;}
    if(e.type==='start'){for(const g of this.targetModels.values())this.disposeModel(g);this.targetModels.clear();this.particles=[];this.recoil=0;this.previousPlayerX=0;}
  }
  blast(e){
    const ring=mesh(this.ringGeometry,unlit(0xffb073,{toneMapped:false,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}),this.scene,e.x,.075,e.z);ring.rotation.x=-Math.PI/2;ring.castShadow=false;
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
    const p=new T.Vector3(0,1,7).project(this.camera),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(clientX/this.width*2-1,p.y),this.camera);
    const out=new T.Vector3();ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),-7),out);return out.x;
  }
  render(game,dt){
    const started=performance.now();this.renderer.info.reset();dt=Math.min(.05,dt);this.ambientTime+=dt;
    const menu=game.mode==='menu',t=this.ambientTime,active=game.mode==='playing';
    const target=menu&&!this.mobile?-7.7:0;this.cameraX+=(target-this.cameraX)*Math.min(1,dt*4);this.shake=Math.max(0,this.shake-dt);const jitter=this.shake*(Math.random()-.5)*.4;
    if(this.inspectionCamera){this.camera.position.copy(this.inspectionCamera.position);this.camera.lookAt(this.inspectionCamera.target);}else{this.camera.position.set(this.cameraX+jitter,25,28);this.camera.lookAt(this.cameraX,0,this.mobile?-9:-10);}this.camera.updateMatrixWorld();
    for(let i=0;i<this.dustData.length;i++){const d=this.dustData[i];set(this.dust,i,d.x+Math.sin(t*.2+i)*.3,d.y,((d.z+t*.35+70)%85)-65,d.s,d.s,d.s);}this.dust.count=this.dustData.length;this.dust.instanceMatrix.needsUpdate=true;
    const weapon=weaponProfile(game.equippedLevel()).kind;this.recoil=Math.max(0,this.recoil-dt*10);
    this.movement=Math.min(1,Math.max(Math.abs(game.x-this.previousPlayerX)*5,this.movement-dt*3));this.previousPlayerX=game.x;
    const soldiers=formation(menu?1:Math.min(30,game.squad)).map(p=>({x:(menu?0:game.x)+p.x,z:7+p.z,phase:t*13,moving:active&&this.movement>.03}));
    drawCrowd(this.players,soldiers,true,t,this.recoil,weapon);
    const enemies=menu?this.preview.map(e=>({...e,z:e.z+Math.sin(t*.45+e.phase)*.4,phase:e.phase+t*4})):game.enemies;
    drawCrowd(this.monsters,enemies.slice(0,240),false,t);
    this.muzzle.count=active&&this.recoil>.35?soldiers.length:0;
    for(let i=0;i<this.muzzle.count;i++){const p=soldiers[i],s=.06+this.recoil*.09;set(this.muzzle,i,p.x+.075,1.05,p.z-.98,s,s,s*2.7);}this.muzzle.instanceMatrix.needsUpdate=true;
    this.flash.position.set(game.x,2.2,5.6);this.flash.intensity=active?this.recoil*24:0;
    this.renderProjectiles(menu?[]:game.bullets,dt);
    const b=game.boss;this.bossGroup.visible=menu||!!b;
    if(this.bossGroup.visible){this.bossGroup.position.set(menu?0:b.x,0,menu?-35:b.z);this.bossGroup.rotation.y=Math.sin(t*.65)*.035;this.bossGroup.scale.setScalar(menu?1.45:1.55);this.bossArms.forEach((a,i)=>a.rotation.x=Math.sin(t*2+i)*.09);this.bossHalo.material.opacity=.3+Math.sin(t*4)*.08;}
    const targetList=menu?[{id:'p1',kind:'squad',x:-4.2,z:-3,hp:22,maxHp:22},{id:'p2',kind:'squad',x:-4.2,z:-14,hp:22,maxHp:22},{id:'p3',kind:'speed',x:4.2,z:-3,hp:34,maxHp:34},{id:'p4',kind:'weapon',x:4.2,z:-20,hp:300,maxHp:300}]:game.targets;
    const ids=new Set(targetList.map(o=>o.id));for(const[id,m]of this.targetModels)if(!ids.has(id)){this.disposeModel(m);this.targetModels.delete(id);}
    for(const o of targetList){let m=this.targetModels.get(o.id);if(!m){m=this.createTarget(o,game.weaponLevel);this.targetModels.set(o.id,m);}m.position.set(o.x,0,o.z);m.userData.glow.emissiveIntensity=o.hit>0?2:.65;if(m.userData.rotor)m.userData.rotor.rotation.y=t*1.3;this.updateTargetLabel(m,o,game.weaponLevel);}
    const hazards=new Set(game.hazards.map(h=>h.id));for(const[id,m]of this.hazardModels)if(!hazards.has(id)){m.removeFromParent();m.geometry.dispose();m.material.dispose();this.hazardModels.delete(id);}
    for(const h of game.hazards){let m=this.hazardModels.get(h.id);if(!m){m=mesh(new T.PlaneGeometry(3.2,24),unlit(0xffb25f,{transparent:true,opacity:.2,depthWrite:false,side:T.DoubleSide}),this.scene,h.x,.045,0);m.rotation.x=-Math.PI/2;m.castShadow=false;this.hazardModels.set(h.id,m);}m.material.opacity=h.fired?.46:.1+.22*Math.abs(Math.sin(h.age*13));}
    this.particles=this.particles.filter(p=>p.life>0);
    for(let i=0;i<this.particles.length;i++){const p=this.particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=11*dt;if(p.y<.03){p.y=.03;p.vy*=-.2;p.vx*=.8;p.vz*=.8;}const s=p.s*Math.min(1,p.life*5);set(this.particleMesh,i,p.x,p.y,p.z,s,s,s,t*3,i,t);this.particleMesh.setColorAt(i,p.color);}this.particleMesh.count=this.particles.length;this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
    this.post.render(this.scene,this.camera);this.frameStats={cpuMs:performance.now()-started,triangles:this.renderer.info.render.triangles,calls:this.renderer.info.render.calls};
  }
}
