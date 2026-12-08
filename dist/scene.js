import * as T from './vendor/three.module.js';
import {formation} from './core.js?v=0.4';
const C={road:0x263336,edge:0x41544f,acid:0xd5fa58,cyan:0x9beae6,night:0x12242a};
const dummy=new T.Object3D();
const box=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,9,7),capsule=new T.CapsuleGeometry(.29,.44,3,7);
const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.88,flatShading:true,...extra});
const basic=(color,extra={})=>new T.MeshBasicMaterial({color,...extra});
function mesh(geo,material,parent,x,y,z,sx=1,sy=sx,sz=sx){const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m;}
function inst(geo,material,max,parent){const m=new T.InstancedMesh(geo,material,max);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;parent.add(m);return m;}
function set(m,i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);}
function finish(pool,n){for(const [key,m] of Object.entries(pool)){m.count=n*(key==='arms'||key==='legs'?2:1);m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}
function makeFigures(player,parent,max){return{
  body:inst(player?box:capsule,mat(player?0xcbd6d1:0xffffff),max,parent),
  head:inst(sphere,mat(player?0x283c42:0xffffff),max,parent),
  face:inst(box,basic(player?0xb7f0dc:0xf9d77c),max,parent),
  arms:inst(box,mat(player?0x526d69:0x8eaa6e),max*2,parent),
  legs:inst(box,mat(player?0x243b42:0x3c5350),max*2,parent),
  gear:inst(box,mat(player?0x1a3039:0x557263),max,parent),
  shadow:inst(new T.CircleGeometry(1,14),basic(0x05191c,{transparent:true,opacity:.35,depthWrite:false}),max,parent)
};}
const enemyColors={normal:new T.Color(0x8daa77),brute:new T.Color(0x9a6b80),runner:new T.Color(0xc78258)};
function drawFigures(pool,entities,player,time){
  let i=0;for(const e of entities){const s=e.kind==='brute'?1.45:e.kind==='runner'?.9:1;const x=e.x,z=e.z,p=e.phase??time*11,sway=Math.sin(p)*.3,dy=Math.abs(Math.sin(p))*.035;const forward=player?-1:1;
    set(pool.body,i,x,.86*s+dy,z,s*(player?.45:1.04),s*(player?.58:1.04),s*(player?.32:1.1),player?0:.22);
    set(pool.head,i,x,1.42*s+dy,z+forward*.07,.26*s,.29*s,.26*s,-.08);
    set(pool.face,i,x,1.43*s+dy,z+forward*.28,.34*s,.085*s,.035*s);
    set(pool.gear,i,x,player?.91*s:.8*s,z+(player?-.35:.15),player?.16*s:.52*s,player?.13*s:.4*s,player?.85*s:.33*s);
    for(let j=0;j<2;j++){const side=j===0?-1:1;set(pool.arms,i*2+j,x+side*.36*s,.9*s+dy,z+forward*(player?.2:.22),.16*s,.56*s,.19*s,player?-1.03:sway*side+.8,0,side*(player?.08:.18));set(pool.legs,i*2+j,x+side*.17*s,.29*s,z,.19*s,.56*s,.22*s,sway*side,0,0);}
    set(pool.shadow,i,x,.025,z,.55*s,.55*s,.55*s,-Math.PI/2);
    if(!player){const color=e.hit>0?new T.Color(0xf4ffd5):enemyColors[e.kind]||enemyColors.normal;pool.body.setColorAt(i,color);pool.head.setColorAt(i,color);}
    i++;
  }finish(pool,i);
}
function textSprite(text,sub='',color='#e5ffad',width=512){
  const c=document.createElement('canvas');c.width=width;c.height=256;const ctx=c.getContext('2d');
  ctx.fillStyle='rgba(12,30,30,.86)';ctx.beginPath();ctx.roundRect(12,30,width-24,205,16);ctx.fill();ctx.strokeStyle=color+'88';ctx.lineWidth=3;ctx.stroke();
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font='800 104px Arial';ctx.fillText(text,width/2,119);ctx.font='600 25px Arial';ctx.fillStyle='#ceddd3';ctx.fillText(sub,width/2,190);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const sp=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));sp.scale.set(3.2,1.6,1);sp.userData={canvas:c,texture};return sp;
}
export class GameScene{
  constructor(canvas){
    this.canvas=canvas;this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));this.renderer.setClearColor(0x14272d);this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.2;
    this.scene=new T.Scene();this.scene.fog=new T.FogExp2(0x193539,.014);this.camera=new T.PerspectiveCamera(42,1,.1,180);this.cameraX=0;this.ambientTime=0;this.shake=0;this.targetModels=new Map();this.particles=[];this.stains=[];
    this.scene.add(new T.HemisphereLight(0xc9f0e2,0x243c3c,2.4));const sun=new T.DirectionalLight(0xffedb5,3.8);sun.position.set(-15,25,-20);this.scene.add(sun);const fill=new T.DirectionalLight(0x87cee5,1.8);fill.position.set(12,5,12);this.scene.add(fill);
    this.world=new T.Group();this.scene.add(this.world);this.buildRoad();this.buildSurroundings();
    this.players=makeFigures(true,this.scene,30);this.monsters=makeFigures(false,this.scene,240);
    this.projectiles={};const projectileColors={rifle:0xd9fbff,machine:0xffb820,plasma:0x13dfff,rocket:0xff713b};for(const kind of Object.keys(projectileColors)){const geo=kind==='plasma'?new T.SphereGeometry(1,8,6):kind==='rocket'?new T.ConeGeometry(1,1,6):box;this.projectiles[kind]={core:inst(geo,basic(projectileColors[kind],{toneMapped:false}),1000,this.scene),glow:inst(geo,basic(kind==='rocket'?0xffd543:projectileColors[kind],{toneMapped:false,transparent:true,opacity:kind==='rocket'?.6:.22,blending:T.AdditiveBlending,depthWrite:false}),1000,this.scene)};}this.blastRings=[];this.ringGeometry=new T.RingGeometry(.77,1,24);
    this.particleMesh=inst(box,basic(0xffffff),850,this.scene);this.hazardGroup=new T.Group();this.scene.add(this.hazardGroup);this.hazardModels=new Map();
    this.makeBoss();this.preview=Array.from({length:45},(_,i)=>({x:(i%3-1)*.84,z:-9-Math.floor(i/3)*1.7,phase:i,kind:i%19===0?'brute':i%13===0?'runner':'normal',hit:0}));
    this.resize();window.addEventListener('resize',()=>this.resize());
  }
  resize(){const w=window.innerWidth,h=window.innerHeight;this.width=w;this.height=h;this.mobile=w<800;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.fov=this.mobile?54:48;this.camera.updateProjectionMatrix();}
  buildRoad(){
    const asphalt=mat(C.road);mesh(box,asphalt,this.world,0,-.25,-37,13.4,.5,130);mesh(box,mat(0x152c31),this.world,0,-1.1,-40,15,1.2,136);
    const paint=mat(0x9aa796);this.dashes=[];
    for(let z=-90;z<20;z+=7)for(const x of [-2.25,2.25]){const m=mesh(box,paint,this.world,x,.012,z,.1,.012,2.5);this.dashes.push({m,z});}
    for(const [x,color] of [[-4.2,0x6bbdb1],[4.2,0xc0ad57]]){mesh(box,basic(color,{transparent:true,opacity:.055,depthWrite:false}),this.world,x,.015,-28,3.8,.01,92);for(const dx of [-1.76,1.76])mesh(box,basic(color,{transparent:true,opacity:.3}),this.world,x+dx,.025,-28,.025,.01,92);}
    for(const x of [-6.25,6.25]){mesh(box,mat(0xd0c276),this.world,x,.02,-38,.095,.025,128);mesh(box,mat(0x445957),this.world,x+Math.sign(x)*.5,.23,-38,.34,.5,130);
      for(let z=-87;z<22;z+=4.5){mesh(box,mat(0x52635c),this.world,x+Math.sign(x)*.65,.55,z,.17,1.1,.16);mesh(box,mat(0xbaba88,{emissive:0x807e32,emissiveIntensity:.3}),this.world,x+Math.sign(x)*.65,.93,z,.21,.2,.3);}}
    for(let i=0;i<32;i++){const x=Math.sin(i*53)*5.8,z=-90+(i*3.47)%107;const m=mesh(box,mat(0x344340),this.world,x,.019,z,.03,.01,.5+(i%4)*.3);m.rotation.y=i*1.7;}
    const grid=new T.GridHelper(500,100,0x28464a,0x1c383d);grid.position.y=-1.85;this.world.add(grid);mesh(box,mat(0x152e34),this.world,0,-2,-60,400,.2,300);
  }
  buildSurroundings(){
    const concrete=mat(0x2a4145),windows=mat(0x96a681,{emissive:0x51683c,emissiveIntensity:.5}),dark=mat(0x20363d);
    for(let i=0;i<40;i++){const side=i%2?1:-1;const x=side*(11+(i*7%25)),z=-95+(i*11%119),h=3+(i*13%14),w=3+(i%4);mesh(box,i%3?concrete:dark,this.world,x,h/2-1.6,z,w,h,4+(i%5));if(i%3===0){mesh(box,windows,this.world,x,h-1,z+2.55,w*.55,.16,.03);}if(i%4===0)mesh(box,dark,this.world,x+.4,h+.8,z,.3,4,.3);}
    const metal=mat(0x62766b),light=basic(0xe4e9a1);
    for(const side of [-1,1])for(let i=0;i<6;i++){const z=10-i*19;mesh(box,metal,this.world,side*7.9,3.7,z,.14,8,.14);mesh(box,metal,this.world,side*7.15,7.65,z,1.6,.15,.15);mesh(box,light,this.world,side*6.43,7.55,z,.65,.1,.3);}
    const pylon=new T.Group();this.world.add(pylon);for(const x of [-7.3,7.3])mesh(box,mat(0x526665),pylon,x,5.3,-60,.5,11,.5);mesh(box,mat(0x526665),pylon,0,10.6,-60,15.2,.5,.5);const sign=mesh(box,mat(0x203d3b),pylon,0,9.3,-59.6,8,2,.12);const label=textSprite('07','ЗОНА КАРАНТИНА','#c5dcab');label.position.set(0,9.2,-59.35);label.scale.set(5,2.5,1);pylon.add(label);
    for(let i=0;i<9;i++){const x=(i%2?1:-1)*(7.2+(i%3)*1.5),z=5-i*9;const g=new T.Group();g.position.set(x,0,z);this.world.add(g);mesh(new T.ConeGeometry(.25,.65,4),mat(0xc99750),g,0,.2,0,1,1,1);mesh(box,mat(0x1a3338),g,0,-.1,0,.7,.15,.7);}
    this.dust=inst(new T.SphereGeometry(1,4,3),basic(0xc1d4b0,{transparent:true,opacity:.3,depthWrite:false}),65,this.scene);this.dustData=Array.from({length:65},(_,i)=>({x:Math.sin(i*17)*20,y:1+(i*7%12),z:-65+(i*13%80),s:.015+(i%3)*.008}));
    const car=new T.Group();car.position.set(-10,.1,-11);car.rotation.y=.4;this.world.add(car);mesh(box,mat(0x5e6f67),car,0,.45,0,2.1,.8,4);mesh(box,mat(0x354e53),car,0,1.1,-.3,1.9,.8,1.8);for(const x of [-1,1])for(const z of [-1.25,1.25]){const tire=mesh(new T.CylinderGeometry(.42,.42,.3,10),mat(0x14292d),car,x,.18,z);tire.rotation.z=Math.PI/2;}
  }
  makeBoss(){
    this.bossGroup=new T.Group();this.scene.add(this.bossGroup);const g=this.bossGroup;const skin=mat(0x9a8d89),armor=mat(0x3d4d52),pink=mat(0xe87fa5,{emissive:0xbe3c71,emissiveIntensity:.8});
    mesh(sphere,skin,g,0,2.6,0,1.65,1.8,1.1);mesh(box,armor,g,0,2.9,-.35,2.5,1.6,1.55);mesh(sphere,skin,g,0,4.35,.2,.71,.83,.69);mesh(box,basic(0xffb7ac),g,0,4.5,.83,.8,.12,.08);mesh(sphere,pink,g,0,2.8,1.06,.5,.6,.18);
    this.bossArms=[];for(const side of [-1,1]){const arm=new T.Group();arm.position.set(side*1.65,3.15,0);g.add(arm);mesh(sphere,armor,arm,side*.12,0,0,.75,.75,.7);mesh(sphere,skin,arm,side*.26,-.95,.15,.53,1.1,.6);mesh(sphere,armor,arm,side*.3,-1.9,.35,.64,.59,.65);this.bossArms.push(arm);mesh(box,armor,g,side*.7,.78,0,.85,1.55,.9);mesh(box,mat(0x273c44),g,side*.7,.18,.3,1.1,.35,1.5);
      for(let i=0;i<3;i++){const horn=mesh(new T.ConeGeometry(.23,.9,5),pink,g,side*(1.15+i*.3),4.15-i*.16,-.3);horn.rotation.z=-side*(.4+i*.2);}}
    mesh(new T.CircleGeometry(2.6,32),basic(0x081d22,{transparent:true,opacity:.45,depthWrite:false}),g,0,.02,0,1,1,1).rotation.x=-Math.PI/2;
  }
  createTarget(target){
    const g=new T.Group(),color=target.kind==='squad'?0x88e9dd:target.kind==='speed'?0xd5fa58:0xf4bc63;
    const dark=mat(0x233d3d),glow=mat(color,{emissive:color,emissiveIntensity:.35});
    mesh(box,dark,g,0,.16,0,2.5,.3,1.6);mesh(box,glow,g,0,.33,.72,2.15,.08,.08);
    for(const x of [-1.14,1.14]){mesh(box,dark,g,x,1.2,0,.14,2,.15);mesh(box,glow,g,x,2.23,0,.18,.12,.19);}
    if(target.kind==='weapon'){
      mesh(box,dark,g,0,.75,0,.45,.85,.45);mesh(box,glow,g,0,1.2,0,1.05,.55,1.3);mesh(box,dark,g,0,1.2,.9,.42,.3,1.1);for(const x of [-.27,.27])mesh(box,glow,g,x,1.2,1.43,.16,.16,.16);
    }else if(target.kind==='squad'){
      mesh(box,glow,g,0,.9,0,.53,.78,.36);mesh(sphere,glow,g,0,1.53,0,.27,.29,.27);for(const x of [-.17,.17])mesh(box,dark,g,x,.45,0,.2,.6,.24);
    }else{
      const core=mesh(new T.OctahedronGeometry(.63),glow,g,0,1.12,0);core.rotation.z=.25;g.userData.rotor=core;
    }
    const sp=textSprite('','','#e5ffad');sp.position.set(0,2.95,0);sp.scale.set(2.85,1.55,1);g.add(sp);g.userData.label=sp;g.userData.lastKey='';g.userData.glow=glow;this.scene.add(g);return g;
  }
  updateTargetLabel(model,target,weaponLevel){
    const key=Math.ceil(target.hp)+':'+weaponLevel;if(key===model.userData.lastKey)return;model.userData.lastKey=key;
    const sp=model.userData.label,ctx=sp.userData.canvas.getContext('2d'),color=target.kind==='squad'?'#9aece1':target.kind==='speed'?'#d5fa58':'#ffce80';
    ctx.clearRect(0,0,512,256);ctx.fillStyle='#102a2bef';ctx.beginPath();ctx.roundRect(8,5,496,245,14);ctx.fill();ctx.strokeStyle=color+'bb';ctx.lineWidth=3;ctx.stroke();ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.font='800 40px Arial';
    const weapon=target.kind==='weapon';ctx.fillText(weapon?(['ПУЛЕМЁТ','ПЛАЗМА','РАКЕТЫ'][Math.min(2,weaponLevel)]):target.kind==='squad'?'ПОПОЛНЕНИЕ':'СКОРОСТРЕЛЬНОСТЬ',256,43);ctx.font='800 100px Arial';ctx.fillStyle='#f0f3df';ctx.fillText(weapon?String(Math.max(0,Math.ceil(target.hp))):target.kind==='squad'?'+1':'+10%',256,120);ctx.font='500 24px Arial';ctx.fillStyle='#a5bab0';ctx.fillText(weapon?'УРОНА ДО ОРУЖИЯ':target.kind==='squad'?'БОЕЦ':'ТЕМП ОГНЯ',256,188);ctx.fillStyle=color+'33';ctx.fillRect(30,220,452,6);ctx.fillStyle=color;ctx.fillRect(30,220,452*(weapon?Math.max(0,target.hp/target.maxHp):Math.min(1,1-target.hp/target.maxHp)),6);sp.userData.texture.needsUpdate=true;
  }
  disposeModel(g){const materials=new Set();g.traverse(n=>{if(n.material)materials.add(n.material);if(n.isMesh&&n.geometry&&![box,sphere,capsule].includes(n.geometry))n.geometry.dispose();});for(const m of materials){m.map?.dispose();m.dispose();}this.scene.remove(g);}
  particlesAt(x,z,color,count=14,big=false){for(let i=0;i<count;i++){if(this.particles.length>=800)this.particles.shift();const a=Math.random()*Math.PI*2,v=(big?4:2)+Math.random()*4;this.particles.push({x,y:.5+Math.random(),z,vx:Math.cos(a)*v,vy:1+Math.random()*4,vz:Math.sin(a)*v,life:.35+Math.random()*.55,max:1,color:new T.Color(color),s:.045+Math.random()*.09});}}
  event(e){if(e.type==='kill')this.particlesAt(e.x,e.z,e.kind==='boss'?'#f894b7':e.kind==='runner'?'#ed9a65':'#91b178',e.kind==='boss'?90:18,e.kind==='boss');if(e.type==='impact')this.particlesAt(e.x,e.z,e.color,3);if(e.type==='pickup')this.particlesAt(e.x,e.z,e.kind==='squad'?'#9aece1':e.kind==='weapon'?'#ffcf78':'#d5fa58',25);if(e.type==='hurt')this.shake=.35;if(e.type==='slam'){this.particlesAt(e.x,e.z,'#fa9d61',50,true);this.shake=.25;}if(e.type==='start'){for(const g of this.targetModels.values())this.disposeModel(g);this.targetModels.clear();this.particles=[];}}
  blast(e){const ring=mesh(this.ringGeometry,basic(0xff9a42,{toneMapped:false,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}),this.scene,e.x,.09,e.z);ring.rotation.x=-Math.PI/2;this.blastRings.push({mesh:ring,age:0,radius:e.radius});this.particlesAt(e.x,e.z,'#ffb04c',9);if(this.blastRings.length>40){const old=this.blastRings.shift();this.scene.remove(old.mesh);old.mesh.material.dispose();}}
  renderProjectiles(bullets,dt){
    const counts={rifle:0,machine:0,plasma:0,rocket:0};
    for(const b of bullets){const kind=b.kind||'rifle',i=counts[kind]++,p=this.projectiles[kind];if(i>=1000)continue;
      if(kind==='plasma'){set(p.core,i,b.x,1,b.z,.15,.15,.33);set(p.glow,i,b.x,1,b.z+.12,.3,.3,.5);}
      else if(kind==='rocket'){set(p.core,i,b.x,1,b.z,.12,.65,.12,-Math.PI/2);set(p.glow,i,b.x,1,b.z+.62,.15,.95,.15,Math.PI/2);}
      else{const len=kind==='machine'?1.5:.6;set(p.core,i,b.x,1,b.z,.045,.045,len);set(p.glow,i,b.x,1,b.z+.1,.1,.1,len+.25);}
    }
    for(const kind of Object.keys(counts))for(const m of Object.values(this.projectiles[kind])){m.count=Math.min(1000,counts[kind]);m.instanceMatrix.needsUpdate=true;}
    for(const ring of this.blastRings){ring.age+=dt;ring.mesh.scale.setScalar(ring.radius*(.15+ring.age*1.7));ring.mesh.material.opacity=Math.max(0,.8*(1-ring.age/.55));}
    this.blastRings=this.blastRings.filter(r=>{if(r.age<.55)return true;this.scene.remove(r.mesh);r.mesh.material.dispose();return false;});
  }
  pointerX(clientX){const p=new T.Vector3(0,1,7).project(this.camera);const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(clientX/this.width*2-1,p.y),this.camera);const out=new T.Vector3();ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),-7),out);return out.x;}
  render(game,dt){
    dt=Math.min(.05,dt);this.ambientTime+=dt;const menu=game.mode==='menu',t=this.ambientTime,active=game.mode==='playing';
    const target=menu&&!this.mobile?-7.7:0;this.cameraX+=(target-this.cameraX)*Math.min(1,dt*4);this.shake=Math.max(0,this.shake-dt);const jitter=this.shake*(Math.random()-.5)*.4;this.camera.position.set(this.cameraX+jitter,25,28);this.camera.lookAt(this.cameraX,0,this.mobile?-9:-10);
    for(let i=0;i<this.dustData.length;i++){const d=this.dustData[i];set(this.dust,i,d.x+Math.sin(t*.2+i)*.3,d.y,((d.z+t*.65+70)%85)-65,d.s,d.s,d.s);}this.dust.count=this.dustData.length;this.dust.instanceMatrix.needsUpdate=true;
    const soldiers=formation(menu?1:Math.min(30,game.squad)).map(p=>({x:(menu?0:game.x)+p.x,z:7+p.z,phase:active&&Math.abs(game.targetX-game.x)>.12?t*13:0}));drawFigures(this.players,soldiers,true,t);
    const enemies=menu?this.preview.map(e=>({...e,z:e.z+Math.sin(t*.45+e.phase)*.4,phase:e.phase+t*4})):game.enemies;drawFigures(this.monsters,enemies.slice(0,240),false,t);
    this.renderProjectiles(menu?[]:game.bullets,dt);
    const b=game.boss;this.bossGroup.visible=menu||!!b;if(this.bossGroup.visible){this.bossGroup.position.set(menu?0:b.x,0,menu?-38:b.z);this.bossGroup.rotation.y=Math.sin(t*.8)*.04;this.bossGroup.scale.setScalar(menu?1.45:1.55);this.bossArms.forEach((a,i)=>a.rotation.x=Math.sin(t*2+i)*.11);}
    const targetList=menu?[{id:'p1',kind:'squad',x:-4.2,z:-3,hp:22,maxHp:22},{id:'p2',kind:'squad',x:-4.2,z:-14,hp:22,maxHp:22},{id:'p3',kind:'speed',x:4.2,z:-3,hp:34,maxHp:34},{id:'p4',kind:'weapon',x:4.2,z:-20,hp:450,maxHp:450}]:game.targets;
    const targetIds=new Set(targetList.map(o=>o.id));for(const[id,m]of this.targetModels)if(!targetIds.has(id)){this.disposeModel(m);this.targetModels.delete(id);}for(const o of targetList){let m=this.targetModels.get(o.id);if(!m){m=this.createTarget(o);this.targetModels.set(o.id,m);}m.position.set(o.x,0,o.z);m.userData.glow.emissiveIntensity=o.hit>0?1.5:.35;if(m.userData.rotor)m.userData.rotor.rotation.y=t*1.3;this.updateTargetLabel(m,o,game.weaponLevel);}
    const ids=new Set(game.hazards.map(h=>h.id));for(const[id,m]of this.hazardModels)if(!ids.has(id)){this.scene.remove(m);m.geometry.dispose();m.material.dispose();this.hazardModels.delete(id);}for(const h of game.hazards){let m=this.hazardModels.get(h.id);if(!m){m=mesh(new T.PlaneGeometry(3.2,24),basic(0xf87b56,{transparent:true,opacity:.2,depthWrite:false,side:T.DoubleSide}),this.scene,h.x,.06,0);m.rotation.x=-Math.PI/2;this.hazardModels.set(h.id,m);}m.material.opacity=h.fired?.48:.1+.2*Math.abs(Math.sin(h.age*13));}
    this.particles=this.particles.filter(p=>p.life>0);for(let i=0;i<this.particles.length;i++){const p=this.particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=11*dt;if(p.y<.03){p.y=.03;p.vy*= -.2;p.vx*=.8;p.vz*=.8;}const s=p.s*Math.min(1,p.life*5);set(this.particleMesh,i,p.x,p.y,p.z,s,s,s,t*3,i,t);this.particleMesh.setColorAt(i,p.color);}this.particleMesh.count=this.particles.length;this.particleMesh.instanceMatrix.needsUpdate=true;if(this.particleMesh.instanceColor)this.particleMesh.instanceColor.needsUpdate=true;
    this.renderer.render(this.scene,this.camera);
  }
}
