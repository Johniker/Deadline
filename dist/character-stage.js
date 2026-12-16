import * as T from './vendor/three.module.js';
import {loadCharacterAssets,AnimatedBatch,createRig} from './character-assets.js?v=0.35';
import {bossForWave} from './bosses.js?v=0.32';
import {upgradeModel} from './upgrade-art.js?v=0.37';
import {RecruitArrivals} from './action-art.js?v=0.38';
import {TRACK} from './track.js?v=0.29';
import {routePose} from './journey.js?v=0.29';

export class CharacterStage{
  constructor(scene,onProgress,mobile=false,style='classic'){
    this.mobile=mobile;
    this.scene=scene;this.arrivals=new RecruitArrivals();this.corpses=[];this.rigs=new Map();this.currentBoss=null;this.dyingBoss=null;this.attackTime=0;this.galleryIndex=null;this.drops=new Map();
    this.style=style;
    this.ready=loadCharacterAssets(onProgress,mobile,style).then(library=>{
      this.install(library);
      return this;
    });
  }
  install(library){
    this.library=library;
    this.batches={};this.farBatches={};
    for(const name of Object.keys(library.crowds)){
      const capacity=name==='survivor'?64:TRACK.maxEnemies+36;
      this.batches[name]=new AnimatedBatch(library.crowds[name],this.scene,capacity);
      this.farBatches[name]=new AnimatedBatch(library.crowds[name],this.scene,capacity,false);
    }
  }
  async switchStyle(style,onProgress,signal){
    if(style===this.style)return;
    const library=await loadCharacterAssets(onProgress,this.mobile,style,this.library);
    if(signal?.aborted)return;
    // Keep the shared soldier data and props. Only one enemy set stays in GPU memory.
    const release=new Set();
    for(const batches of [this.batches,this.farBatches])for(const batch of Object.values(batches)){
      batch.group.removeFromParent();
      for(const {mesh} of batch.parts){
        release.add(mesh);release.add(mesh.geometry);release.add(mesh.material);release.add(mesh.customDepthMaterial);
      }
    }
    for(const [name,batch] of Object.entries(this.library.crowds)){
      if(name==='survivor')continue;
      for(const p of batch.parts){
        release.add(p.positionTexture);release.add(p.normalTexture);release.add(p.geometry);
      }
    }
    function collect(mesh){
      if(!mesh.isMesh)return;
      release.add(mesh.geometry);release.add(mesh.material);release.add(mesh.skeleton);
      for(const value of Object.values(mesh.material))if(value?.isTexture)release.add(value);
    }
    for(const [name,asset] of Object.entries(this.library.assets)){
      if(asset!==library.assets[name])asset.scene.traverse(collect);
    }
    for(const rig of this.rigs.values()){
      rig.group.removeFromParent();rig.model.traverse(collect);
    }
    for(const item of release)item?.dispose?.();
    this.rigs.clear();this.currentBoss=null;this.dyingBoss=null;this.corpses=[];
    this.style=style;
    this.install(library);
  }
  kind(e){
    if(this.style==='guardians')return bossForWave(e.wave||1,this.style).model;
    return e.kind==='brute'?'zombie-heavy':e.kind==='runner'||e.id%4===0?'zombie-maimed':'zombie';
  }
  weapon(kind='machine'){
    if(kind!=='machine')return upgradeModel(kind);
    const model=this.prop('rifle',1.48);if(!model)return null;const group=new T.Group();model.rotation.y=Math.PI/2;group.add(model);return group;}
  prop(name,maxSize){
    if(!this.library)return null;const root=this.library.assets[name].scene.clone(true);root.updateMatrixWorld(true);const box=new T.Box3().setFromObject(root),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3()),scale=maxSize/Math.max(size.x,size.y,size.z),g=new T.Group();
    root.position.copy(center.negate().multiplyScalar(scale));root.scale.setScalar(scale);g.add(root);
    root.traverse(m=>{if(m.isMesh){m.geometry=m.geometry.clone();m.material=m.material.clone();m.material.userData.assetMaterial=true;m.castShadow=true;}});return g;
  }
  rig(variant){
    if(!this.library)return null;
    const {assets,requestModel}=this.library;
    const source=assets[variant.model];
    if(!source)requestModel?.(variant.model);
    const previous=this.rigs.get(variant.id);
    if(previous&&(!previous.placeholder||!source))return previous;
    if(previous){
      previous.group.removeFromParent();
      previous.group.traverse(m=>{if(m.isMesh)m.material.dispose();m.skeleton?.dispose();});
    }
    const rig=createRig(source||assets.butcher||assets.zombie,this.scene,variant.height);
    rig.placeholder=!source;
    rig.group.visible=false;
    this.rigs.set(variant.id,rig);
    return rig;
  }
  soldierPoses(soldiers,dt){return this.arrivals.update(soldiers,dt);}
  releaseDrop(model){
    model.removeFromParent();
    model.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
  }
  event(e){
    this.arrivals.event(e);
    if(e.type==='start'){this.corpses=[];this.dyingBoss=null;this.currentBoss=null;this.attackTime=0;for(const d of this.drops.values())this.releaseDrop(d);this.drops.clear();}
    if(e.type==='routed'||(e.type==='kill'&&e.kind!=='boss'))this.corpses.push({...e,model:this.kind(e),age:0});
    if(e.type==='warning')this.attackTime=this.attackDuration=e.delay||1.3;
    if(e.type==='kill'&&e.kind==='boss'&&this.currentBoss){const r=this.currentBoss.rig;r.play('Death',true);this.dyingBoss={rig:r,variant:this.currentBoss.variant,x:e.x,z:e.z,age:0};this.currentBoss=null;}
  }
  render({game,soldiers,enemies,recruitTargets=[],menu,t,dt,movement,recoil}){
    if(!this.library)return;
    const travel=routePose(game),gallery=this.galleryIndex!==null,buckets=Object.fromEntries(Object.keys(this.batches).map(name=>[name,[]]));
    if(!gallery){
      buckets.survivor=soldiers.map((p,i)=>({...p,rotation:Math.PI,scale:.86,clip:p.joining||game.journey||movement>.04?'Run_Gun':!menu&&game.marchSpeed>.02?'Walk_Gun':'Idle_Gun',time:p.joining?p.joinTime:(game.journey?game.walkDistance*.24:movement>.04?t*1.1:!menu&&game.marchSpeed>.02?game.walkDistance*.9:t)+i*.13,pitch:(game.journey?travel.run*.07:0)-recoil*.035}));
      for(const target of recruitTargets){const phase=Number(target.id)||String(target.id).charCodeAt(1)||0;buckets.survivor.push({x:target.x,y:.46,z:target.z,rotation:.16+Math.sin(t*.5+phase)*.06,scale:.86,clip:'Idle_Gun',time:t+phase*.17,hit:(target.hit||0)*3});}
      for(const e of enemies){const heavy=e.kind==='brute';buckets[this.kind(e)].push({...e,scale:heavy?1.13:e.kind==='runner'?.88:.94,clip:(e.motionSpeed??e.speed??1)>.02?(e.kind==='runner'?'Run':'Walk'):'Idle',time:(e.motionSpeed??e.speed??1)>.02?(e.walkTime??e.phase*.18+t*1.1):t*.55+e.phase*.18,pitch:-e.hit*.4,hit:e.hit*6});}
      this.corpses=this.corpses.filter(e=>e.age<1.6).slice(-36);for(const e of this.corpses){e.age+=dt;if(game.journey&&travel.combatAlpha<.005)continue;buckets[e.model].push({...e,z:e.z,scale:e.kind==='brute'?1.13:.94,clip:'Idle',time:e.age,pitch:-Math.min(1,e.age/.55)*Math.PI/2,roll:Math.sin(e.id)*.2*Math.min(1,e.age*3),alpha:Math.min(1,(1.6-e.age)*3)*travel.combatAlpha});}
    }
    for(const name of Object.keys(buckets)){this.batches[name].update(buckets[name].filter(a=>a.z>=-70-travel.offset));this.farBatches[name].update(buckets[name].filter(a=>a.z<-70-travel.offset));}
    for(const r of this.rigs.values())r.group.visible=false;
    if(!gallery&&!menu)for(const queued of game.bossQueue||[]){const def=bossForWave(queued.wave,this.style),rig=this.rig(def);rig.play(game.journey?'Idle':def.walk,false,def.stride);rig.update(dt);rig.group.visible=true;rig.group.position.set(queued.x,0,queued.z-travel.combatOffset);rig.group.rotation.set(0,Math.sin(queued.phase*.55)*.035,0);}
    let b=game.journey?null:game.boss,variant=bossForWave(game.wave,this.style);
    if(gallery){variant=bossForWave(this.galleryIndex+1,this.style);b={x:0,z:0,phase:t};}
    else if(menu){variant=bossForWave(this.mobile||this.style==='guardians'?1:8,this.style);b={x:0,z:-34,phase:t};}
    this.attackTime=Math.max(0,this.attackTime-dt);
    if(b){const rig=this.rig(variant);if(!this.currentBoss||this.currentBoss.id!==b.id||this.currentBoss.rig!==rig){this.currentBoss={id:b.id,rig,variant};this.attackTime=0;}
      const attack=this.attackTime>0&&(!menu||gallery),clip=attack?variant.attack:variant.walk,native=rig.actions.get(clip)?.getClip().duration||1;
      rig.play(clip,attack&&!variant.flying,attack?native/(this.attackDuration||1.3):variant.stride);rig.update(dt);rig.group.visible=true;rig.group.position.set(b.x,variant.flying?1.1+Math.sin(t*2.7)*.32:0,b.z-(gallery||menu?0:travel.combatOffset));rig.group.rotation.set(variant.flying&&attack?-.24:0,gallery?Math.sin(t*.28)*.31:Math.sin(b.phase*.55)*.035,0);
      if(b.hit)rig.group.position.x+=Math.sin(t*110)*b.hit*.28;
    }else if(!this.dyingBoss)this.currentBoss=null;
    if(this.dyingBoss&&!gallery&&!menu){const d=this.dyingBoss;d.age=Math.max(d.age+dt,game.journey?.elapsed||0);d.rig.group.visible=d.age<2.3;d.rig.update(dt);d.rig.group.position.set(d.x,-Math.max(0,d.age-1.4)*3,d.z);d.rig.group.rotation.x=-Math.min(1,d.age/.8)*Math.PI/2;d.rig.group.rotation.z=Math.sin(d.x+1)*Math.min(.2,d.age*.2);if(d.age>2.3){d.rig.group.visible=false;this.dyingBoss=null;}}
    const drops=gallery?[]:game.weaponDrops||[],ids=new Set(drops.map(d=>d.id));for(const[id,g]of this.drops)if(!ids.has(id)){this.releaseDrop(g);this.drops.delete(id);}
    for(const d of drops){let g=this.drops.get(d.id);if(!g){g=this.weapon(d.reward);this.scene.add(g);this.drops.set(d.id,g);}const u=Math.min(1,d.age/1.15),fly=Math.max(0,(u-.48)/.52),ease=fly*fly*(3-2*fly);g.position.set(T.MathUtils.lerp(d.x,T.MathUtils.lerp(game.x,0,travel.center),ease),1.2+Math.sin(u*Math.PI)*2.8,T.MathUtils.lerp(d.z-travel.combatOffset,6-travel.offset,ease));g.rotation.set(u*Math.PI*.7,u*Math.PI*4,Math.sin(u*Math.PI)*.35);g.scale.setScalar(1-ease*.65);}
  }
}
