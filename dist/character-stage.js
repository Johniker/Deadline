import * as T from './vendor/three.module.js';
import {loadCharacterAssets,AnimatedBatch,createRig} from './character-assets.js?v=0.51';
import {bossForWave} from './bosses.js?v=0.39';
import {upgradeModel} from './upgrade-art.js?v=0.37';
import {DROP_TIME} from './core.js?v=0.51';
import {RecruitArrivals} from './action-art.js?v=0.45';
import {TRACK} from './track.js?v=0.29';
import {BEAT_SECONDS} from './rhythm.js?v=0.47';
import {routePose} from './journey.js?v=0.44';

function gildDrop(g){
  g.traverse(m=>{
    if(!m.isMesh)return;
    const material=m.material;
    material.color?.lerp(gold,.84);
    if(material.emissive){
      material.emissive.setHex(0xff9209);
      material.emissiveIntensity=.85;
    }
    m.castShadow=false;
  });
}
const gold=new T.Color(0xffcc37);

export class CharacterStage{
  constructor(scene,onProgress,mobile=false,style='classic'){
    this.mobile=mobile;this.reduceMotion=!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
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
  render({game,soldiers,enemies,recruitTargets=[],recruitRank=0,menu,t,dt,movement,recoil,lean=0,beat=null}){
    if(!this.library)return;
    const travel=routePose(game),gallery=this.galleryIndex!==null,buckets=Object.fromEntries(Object.keys(this.batches).map(name=>[name,[]]));
    if(!gallery){
      const running=game.journey||movement>.04;
      const march=!menu&&game.marchSpeed>.02;
      const runDuration=this.batches.survivor.asset.clips.Run_Gun.duration;
      // A stride covers two steps. Keep the lead runner on the backing beat,
      // easing back into phase if music resumes in the middle of a crossing.
      if(!game.journey)this.stride=null;
      else if(dt>0){
        let phase=this.stride==null?(beat?.phase??0):this.stride+dt/BEAT_SECONDS;
        if(beat){
          const drift=beat.phase-phase;
          phase+=(drift-Math.round(drift))*Math.min(1,dt*10);
        }
        this.stride=phase%1;
      }
      buckets.survivor=soldiers.map((p,i)=>{
        const kick=p.joining||!p.firing?0:recoil*(1-.055*(i%4));
        const clip=p.joining||running?'Run_Gun':march?'Walk_Gun':'Idle_Gun';
        const clock=game.journey?(this.stride??0)*runDuration:running?t*1.1:march?game.walkDistance*.9:t;
        return {...p,rotation:Math.PI-lean*.10,roll:lean*.125,scale:.86,clip,
          time:p.joining?p.joinTime:clock+i*(game.journey ? .056 : .13),
          pitch:kick*.09-(game.journey?travel.run*.09:0)};
      });
      for(const target of recruitTargets){const phase=Number(target.id)||String(target.id).charCodeAt(1)||0;buckets.survivor.push({rank:recruitRank,x:target.x,y:.46,z:target.z,rotation:.16+Math.sin(t*.5+phase)*.06,scale:.86,clip:'Idle_Gun',time:t+phase*.17,hit:(target.hit||0)*3});}
      for(const e of enemies){const heavy=e.kind==='brute';buckets[this.kind(e)].push({...e,scale:heavy?1.13:e.kind==='runner'?.88:.94,clip:(e.motionSpeed??e.speed??1)>.02?(e.kind==='runner'?'Run':'Walk'):'Idle',time:(e.motionSpeed??e.speed??1)>.02?(e.walkTime??e.phase*.18+t*1.1):t*.55+e.phase*.18,pitch:-e.hit*(heavy ? .68 : 1.04),roll:e.hit*(e.id%2 ? .48 : -.48),hit:e.hit*6});}
      this.corpses=this.corpses.filter(e=>e.age<1.6).slice(-36);for(const e of this.corpses){e.age+=dt;if(game.journey&&travel.combatAlpha<.005)continue;buckets[e.model].push({...e,z:e.z,scale:e.kind==='brute'?1.13:.94,clip:'Idle',time:e.age,pitch:-Math.min(1,e.age/.55)*Math.PI/2,roll:Math.sin(e.id)*.2*Math.min(1,e.age*3),alpha:Math.min(1,(1.6-e.age)*3)*travel.combatAlpha});}
    }
    for(const name of Object.keys(buckets)){this.batches[name].update(buckets[name].filter(a=>a.z>=-70-travel.offset));this.farBatches[name].update(buckets[name].filter(a=>a.z<-70-travel.offset));}
    for(const r of this.rigs.values()){r.group.visible=false;r.wound.value=0;}
    if(!gallery&&!menu)for(const queued of game.bossQueue||[]){const def=bossForWave(queued.wave,this.style),rig=this.rig(def);rig.play(game.journey?'Idle':def.walk,false,def.stride);rig.update(dt);rig.group.visible=true;rig.group.position.set(queued.x,0,queued.z-travel.combatOffset);rig.group.rotation.set(0,Math.sin(queued.phase*.55)*.035,0);}
    let b=game.journey?null:game.boss,variant=bossForWave(game.wave,this.style);
    if(gallery){variant=bossForWave(this.galleryIndex+1,this.style);b={x:0,z:0,phase:t};}
    else if(menu){variant=bossForWave(this.mobile||this.style==='guardians'?1:8,this.style);b={x:0,z:-34,phase:t};}
    this.attackTime=Math.max(0,this.attackTime-dt);
    if(b){const rig=this.rig(variant);if(!this.currentBoss||this.currentBoss.id!==b.id||this.currentBoss.rig!==rig){this.currentBoss={id:b.id,rig,variant,health:b.hp,stagger:0,heat:0};this.attackTime=0;}
      const attack=this.attackTime>0&&(!menu||gallery),clip=attack?variant.attack:variant.walk,native=rig.actions.get(clip)?.getClip().duration||1;
      rig.play(clip,attack&&!variant.flying,attack?native/(this.attackDuration||1.3):variant.stride);rig.update(dt);rig.group.visible=true;rig.group.position.set(b.x,variant.flying?1.1+Math.sin(t*2.7)*.32:0,b.z-(gallery||menu?0:travel.combatOffset));rig.group.rotation.set(variant.flying&&attack?-.24:0,gallery?Math.sin(t*.28)*.31:Math.sin(b.phase*.55)*.035,0);
      if(!menu&&!gallery&&!game.journey){
        const body=this.currentBoss;
        const loss=Math.max(0,body.health-b.hp)/b.maxHp;
        body.health=b.hp;
        body.heat=Math.max(0,body.heat-dt*4.8);
        body.stagger=Math.max(0,body.stagger-dt*4.4);
        if(loss>0||b.hit>.10)body.heat=1;
        if(loss>0)body.stagger=Math.min(1,body.stagger+Math.min(1,loss*12));
        rig.wound.value=body.heat*(this.reduceMotion ? .46 : 1);
        // Keep the throw animation and the warning's world position intact.
        const impulse=this.reduceMotion?0:body.stagger*(attack ? .26 : 1);
        rig.group.rotation.x-=.13*impulse;
        rig.group.rotation.z+=.065*impulse*(b.id%2?1:-1);
        rig.group.position.z-=.18*impulse;
      }
    }else if(!this.dyingBoss)this.currentBoss=null;
    if(this.dyingBoss&&!gallery&&!menu){
      const d=this.dyingBoss;
      d.age=Math.max(d.age+dt,game.journey?.elapsed||0);
      const fall=Math.min(1,d.age/.8);
      d.rig.group.visible=d.age<2.3;
      d.rig.wound.value=this.reduceMotion?0:Math.max(0,1.4-d.age*4.5);
      d.rig.update(dt);
      d.rig.group.position.set(d.x,-Math.max(0,d.age-1.4)*3,d.z);
      d.rig.group.rotation.x=-fall*fall*1.15;
      d.rig.group.rotation.z=.24*Math.sin(fall*2.35);
      if(d.age>2.3)this.dyingBoss=null;
    }
    const drops=gallery?[]:game.weaponDrops||[],ids=new Set(drops.map(d=>d.id));for(const[id,g]of this.drops)if(!ids.has(id)){this.releaseDrop(g);this.drops.delete(id);}
    for(const d of drops){
      let g=this.drops.get(d.id);
      if(!g){
        g=this.weapon(d.reward);if(!g)continue;
        gildDrop(g);this.scene.add(g);this.drops.set(d.id,g);
      }
      const u=Math.min(1,d.age/DROP_TIME),fly=Math.max(0,(u-.21)/.79),ease=fly*fly*(3-2*fly);
      g.position.set(T.MathUtils.lerp(d.x,T.MathUtils.lerp(game.x,0,travel.center),ease),
        1.2+Math.sin(u*Math.PI)*2.65,T.MathUtils.lerp(d.z-travel.combatOffset,6.6-travel.offset,ease));
      g.rotation.set(.16+Math.sin(u*Math.PI)*.38,.22+(this.reduceMotion?0:2*Math.PI*ease),-.25+u*.44);
      g.scale.setScalar((1+.68*Math.sin(u*Math.PI))*(1-ease*.44));
    }
  }
}
