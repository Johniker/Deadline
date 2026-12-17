import * as T from './vendor/three.module.js';
import {stones} from './art-geometry.js?v=0.29';
const clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>x*x*(3-2*x);
// Displace only the render copy. The soldier, platform and sign share one impulse.
export function supplyPose(target,offset=0){
  const remaining=clamp((target.hit||0)/.18);
  const direction=target.id%2===0?1:-1;
  const kick=remaining?direction*remaining*Math.cos((1-remaining)*Math.PI*3):0;
  return {...target,x:target.x+.135*kick,z:target.z-offset-.14*remaining,kick,pulse:remaining};
}
export const JOIN_TIME=.54;
export function recruitPose(p,age,duration=JOIN_TIME,side=1){
  const u=clamp(age/duration),rest=1-ease(u);
  return {...p,x:p.x+side*1.14*rest,z:p.z+4.4*rest,joining:u<1,joinTime:age*1.45,joinProgress:u};
}
export class RecruitArrivals{
 constructor(){this.entries=new Map();}
 event(e){if(e.type==='start')this.entries.clear();if(e.type==='pickup'&&e.kind==='squad'&&e.gained)this.entries.set(e.squad-1,{age:0,side:e.squad%2?1:-1});}
 update(soldiers,dt){for(const [i,a]of this.entries){if(i>=soldiers.length){this.entries.delete(i);continue;}a.age+=dt;if(a.age>=JOIN_TIME)this.entries.delete(i);}return soldiers.map((p,i)=>{const a=this.entries.get(i);return a?recruitPose(p,a.age,JOIN_TIME,a.side):p;});}
}
export function bossRockPose(h){const delay=h.delay||1.6,release=delay*.42,u=clamp((h.age-release)/(delay-release)),sx=h.sourceX||0,sy=h.sourceY||3.4,sz=h.sourceZ??-16,arc=Math.min(10,3+Math.abs(7-sz)*.11);return{x:sx+(h.x-sx)*u,y:sy*(1-u)+.35*u+Math.sin(u*Math.PI)*arc,z:sz+(7-sz)*u,progress:u,held:h.age<release,impact:h.age>=delay};}
export class BossRocks{
 constructor(scene,contactMap){this.scene=scene;this.shadowGeometry=new T.PlaneGeometry(1,1);this.ringGeometry=new T.RingGeometry(.8,1,32);this.contactMap=contactMap;this.items=new Map();this.material=new T.MeshStandardMaterial({color:0x9b9589,vertexColors:true,roughness:.93});this.handPosition=new T.Vector3();}
 clear(){for(const item of this.items.values()){item.group.removeFromParent();item.shadow.material.dispose();item.ring.material.dispose();}this.items.clear();}
 render(hazards,characters,offset){const ids=new Set(hazards.map(h=>h.id));for(const [id,item]of this.items)if(!ids.has(id)){item.group.removeFromParent();item.shadow.material.dispose();item.ring.material.dispose();this.items.delete(id);}
  for(const h of hazards){let item=this.items.get(h.id);if(!item){const group=new T.Group(),rock=new T.Mesh(stones[h.id%3],this.material),shadow=new T.Mesh(this.shadowGeometry,new T.MeshBasicMaterial({color:0x18202a,map:this.contactMap,transparent:true,opacity:.2,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})),ring=new T.Mesh(this.ringGeometry,new T.MeshBasicMaterial({color:0xd9c7a6,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));rock.castShadow=true;rock.receiveShadow=false;rock.scale.set(.68,.76,.62);shadow.rotation.x=ring.rotation.x=-Math.PI/2;group.add(rock,shadow,ring);this.scene.add(group);item={group,rock,shadow,ring,released:false};this.items.set(h.id,item);}
   const pose=bossRockPose(h),rig=characters.currentBoss?.rig;let hand=null;if(rig&&characters.currentBoss.id===h.bossId){if(rig.throwHand===undefined){rig.throwHand=null;rig.model.traverse(o=>{if(o.isBone&&/LeftHand$|Hand_L$|hand_l$|Left_Hand$/i.test(o.name))rig.throwHand=o;});}hand=rig.throwHand;}
   if(pose.held){if(hand){hand.getWorldPosition(this.handPosition);item.rock.position.copy(this.handPosition);}else item.rock.position.set(h.sourceX||0,h.sourceY||3.4,(h.sourceZ??-16)-offset);item.origin={x:item.rock.position.x,y:item.rock.position.y,z:item.rock.position.z+offset};}
   else{if(!item.released){item.released=true;item.origin??={x:h.sourceX||0,y:h.sourceY||3.4,z:h.sourceZ??-16};}const p=bossRockPose({...h,sourceX:item.origin.x,sourceY:item.origin.y,sourceZ:item.origin.z});item.rock.position.set(p.x,p.y,p.z-offset);item.rock.rotation.set(p.progress*8,p.progress*11,p.progress*4);}
   item.rock.visible=!pose.impact;item.shadow.visible=!pose.held&&!pose.impact;item.shadow.position.set(item.rock.position.x,.039,item.rock.position.z);item.shadow.scale.setScalar(1+item.rock.position.y*.045);item.shadow.material.opacity=.3/(1+item.rock.position.y*.08);const age=Math.max(0,h.age-(h.delay||1.6));item.ring.visible=pose.impact;item.ring.position.set(h.x,.055,7-offset);item.ring.scale.setScalar(.7+age*7);item.ring.material.opacity=Math.max(0,.7*(1-age/.4));
  }
 }
}
