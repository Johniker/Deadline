import {bossVisibility,clearedTitle,medalPose,mountBattleHud} from '../dist/battle-hud.js';
import * as T from '../dist/vendor/three.module.js';import {cullRegion} from '../dist/region-culling.js';import test from 'node:test';import assert from 'node:assert/strict';import {Game,weaponProfile} from '../dist/core.js';import {JOURNEY,journeyPose,makeJourney,approachPose,routePose} from '../dist/journey.js';import {biomeForWave} from '../dist/biomes.js';import {bossGap} from '../dist/track.js';import {seeded,createTacticalController} from './policies.js';
const shot=()=>({damage:1e9,remaining:1,hitIds:new Set()});
function setup(wave=3){const events=[],g=new Game({random:()=>.5,onEvent:e=>events.push(e)});g.start();g.enemies=[];g.targets=[];g.wave=wave;g.marchDistance=60;g.walkDistance=60;g.marchSpeed=.65;g.bossQueue=[g.makeBoss(wave+1,-115),g.makeBoss(wave+2,-155),g.makeBoss(wave+3,-195)];g.spawnBoss(g.makeBoss(wave,-15));g.spawnEnemy(0,-95,'normal',wave+1);g.spawnTarget('squad',-90);g.spawnTarget('speed',-130);return{g,events};}
const defeat=g=>g.damageEntity(g.boss,shot());const state=g=>({time:g.time,spawn:g.spawnTimer,fire:g.fireTimer,nextBoss:g.nextBossAt,hp:g.hp,squad:g.squad,damage:g.damage,interval:g.fireInterval,score:g.score,x:g.x,enemies:g.enemies.map(e=>[e.id,e.z,e.hp]),targets:g.targets.map(t=>[t.id,t.z,t.hp]),bosses:g.bossQueue.map(b=>[b.id,b.z,b.hp])});
test('only the final boss of each three-wave world can start a journey',()=>{for(const wave of [1,2,3,4,5,6,9,12,15]){const{g,events}=setup(wave);defeat(g);assert.equal(!!g.journey,wave%3===0);assert.equal(events.filter(e=>e.type==='journeyStart').length,wave%3===0?1:0);if(g.journey){assert.equal(g.journey.fromWave,wave);assert.equal(g.journey.toWave,wave+1);assert.notEqual(biomeForWave(wave),biomeForWave(wave+1));}}});
test('final blow and sprint happen on the same tick in all four worlds, even with a live escort',()=>{
  for(const wave of [3,6,9,12,15]){
    const {g,events}=setup(wave);
    const escort=[g.spawnEnemy(0,-8,'normal',wave),g.spawnEnemy(1,-19,'brute',wave)];
    const time=g.time, score=g.score, next=g.enemies[0];
    defeat(g);
    assert.equal(g.wave,wave+1);
    assert.equal(g.time,time);
    assert.equal(g.journey.fromWave,wave);
    assert.equal(g.journey.elapsed,0);
    assert.deepEqual(events.filter(e=>e.type==='routed').map(e=>e.id),escort.map(e=>e.id));
    assert.deepEqual(g.enemies,[next]);
    assert.equal(g.score,score+1000);
    assert.equal(g.kills,0);
    assert.equal(events.filter(e=>e.type==='journeyStart').length,1);
    g.step(1/60);
    assert.ok(g.journey.elapsed>0);
    assert.equal(g.time,time);
  }
});
test('clearing monsters before the boss also starts exactly one journey on the final boss hit',()=>{const{g,events}=setup(),last=g.spawnEnemy(0,-8,'normal',3);g.damageEntity(last,shot());assert.equal(g.journey,null);defeat(g);assert.ok(g.journey);assert.equal(events.filter(e=>e.type==='journeyStart').length,1);});
test('a lethal hit stops the rest of the volley and leaves distant enemies and pickups intact',()=>{
  const {g,events}=setup(),far=g.spawnEnemy(1,-135,'normal',2);
  const target=g.spawnTarget('squad',-15);
  g.bullets=[0,-4.2].map(x=>({...shot(),x,z:-14,speed:30}));
  g.fireTimer=Infinity;
  g.step(.05);
  assert.ok(g.journey);
  assert.equal(g.bullets.length,0);
  assert.equal(target.hp,target.maxHp);
  assert.equal(g.squad,1);
  assert.ok(g.enemies.includes(far));
  assert.equal(events.filter(e=>e.type==='journeyStart').length,1);
});
test('the road journey preserves health, upgrades, future entities and combat timers while running',()=>{const{g}=setup();defeat(g);const before=state(g);for(let i=0;i<120;i++)g.step(.05);assert.ok(g.journey);assert.deepEqual(state(g),before);assert.ok(g.travelTime>5.9);});
test('arrival preserves future bodies, scenery and exact marker phase with a fractional march distance',()=>{const{g,events}=setup();g.marchDistance=60.37;g.worldOffset=2.19;defeat(g);const before=state(g),journey=g.journey,start=routePose(g),duration=journey.duration;while(g.journey)g.step(.05);const after=state(g),arrived=routePose(g);for(const key of ['enemies','targets','bosses']){assert.equal(after[key].length,before[key].length);for(let i=0;i<after[key].length;i++){const[id,z,hp]=before[key][i];assert.deepEqual(after[key][i],[id,z+journey.distance,hp]);const previousScreenZ=(z-start.combatOffset)-(30-journey.fromDistance-journey.distance),newScreenZ=(after[key][i][1]-arrived.combatOffset)-(30-arrived.offset);assert.ok(Math.abs(previousScreenZ-newScreenZ)<1e-10);}}for(const key of ['time','hp','squad','damage','interval','score','nextBoss','fire'])assert.equal(after[key],before[key]);assert.equal(journey.rebase%7,0);assert.ok(g.worldOffset>=0&&g.worldOffset<7);const treeZ=-130;assert.ok(Math.abs((treeZ-(30-journey.fromDistance-journey.distance))-((treeZ+journey.rebase)-(30-arrived.offset)))<1e-10);assert.equal(events.filter(e=>e.type==='journeyEnd').length,1);assert.ok(Math.abs(g.travelTime-duration)<1e-6);g.step(.05);assert.ok(g.time>before.time);});
test('pause freezes the run and reset clears it',()=>{const{g}=setup();defeat(g);g.step(.05);const journey=g.journey,elapsed=journey.elapsed;g.pause();for(let i=0;i<50;i++)g.step(.05);assert.equal(journey.elapsed,elapsed);g.resume();g.step(.05);assert.ok(journey.elapsed>elapsed);g.start();assert.equal(g.journey,null);assert.equal(g.travelTime,0);});
test('the same destination is visible from wave one and approaches only as the squad marches',()=>{let gap=Infinity;for(const wave of [1,2,3]){const march=(wave-1)*23,pose=routePose({mode:'playing',wave,marchDistance:march,worldOffset:0});assert.equal(pose.boundary,JOURNEY.boundary);assert.equal(pose.destinationOffset,JOURNEY.boundary-JOURNEY.regionAnchor);const distanceToGate=7-pose.offset-pose.boundary;assert.ok(distanceToGate<gap);gap=distanceToGate;}});
test('the scenery and future mobs approach only through the same monotonic squad-camera movement',()=>{const j=makeJourney(3,60);let previous=0;for(let i=0;i<=680;i++){j.elapsed=j.duration*i/680;const pose=journeyPose(j);assert.ok(pose.distance>=previous-1e-8);assert.ok((pose.distance-previous)/(j.duration/680)<10);assert.ok(Object.values(pose).every(Number.isFinite));assert.equal(pose.boundary,JOURNEY.boundary);assert.equal(pose.destinationOffset,approachPose(60).destinationOffset);const cameraZ=30-pose.distance;assert.ok(Math.abs((pose.boundary-cameraZ)-(-95-cameraZ)-(pose.boundary+95))<1e-10);previous=pose.distance;}assert.equal(previous,j.distance);assert.ok(7-journeyPose(j).offset<JOURNEY.boundary);});
test('even an immediate boss kill has no scenery-only lead-in before the squad runs',()=>{const j=makeJourney(3);assert.equal(j.duration,JOURNEY.duration*JOURNEY.landing/JOURNEY.distance);assert.equal(journeyPose(j).boundary,approachPose(60).boundary);j.elapsed=.05;assert.ok(journeyPose(j).run>0);assert.ok(journeyPose(j).distance>0);});
test('arrival restores camera composition and exact road-marker phase',()=>{const j=makeJourney(3);j.elapsed=j.duration;const pose=journeyPose(j);assert.equal(pose.center,0);assert.ok(pose.cameraArc<1e-10);assert.ok(pose.cameraDip<1e-10);assert.ok(pose.lookY<1e-10);assert.equal(JOURNEY.distance%7,0);assert.equal(pose.locationBlend,1);});
test('a pending pickup finishes exactly once in motion and never delays departure',()=>{
  const {g,events}=setup();
  g.weaponDrops.push({id:9001,kind:'weapon',x:4,z:-2,age:1.05});
  defeat(g);
  assert.ok(g.journey);
  g.pause();g.step(.05);assert.equal(g.weaponDrops[0].age,1.05);
  g.resume();for(let i=0;i<5;i++)g.step(.05);
  assert.equal(g.weaponLevel,1);
  assert.equal(g.weaponDrops.length,0);
  assert.equal(events.filter(e=>e.type==='pickup'&&e.kind==='weapon').length,1);
});
test('the third boss reserves a real road stretch for running and the future horde never enters it',()=>{const g=new Game({random:()=>.5});g.start();const third=g.bossQueue[2],fourth=g.bossQueue[3];assert.equal(third.z-fourth.z,bossGap(3));assert.ok(g.enemies.filter(e=>e.wave===4).every(e=>e.z<=third.z-JOURNEY.distance-3));g.wave=3;g.spawnBoss(third);g.bossQueue=[fourth];g.fireTimer=g.spawnTimer=g.leftTimer=g.rightTimer=Infinity;g.boss.attack=Infinity;g.enemies=g.enemies.filter(e=>e.wave===4);for(let i=0;i<100;i++){g.step(.05);assert.ok(g.enemies.every(e=>e.z<=g.boss.z-JOURNEY.distance-3));}});

test('combat march advances slowly on every wave while pause freezes both route and walking clock',()=>{const g=new Game();g.start();g.enemies=[];g.targets=[];g.bossQueue=[];g.nextBossAt=g.spawnTimer=g.leftTimer=g.rightTimer=g.fireTimer=Infinity;for(const wave of [1,2,3]){g.wave=wave;const start=g.marchDistance;for(let i=0;i<120;i++){const before=g.marchDistance;g.step(.05);assert.ok(g.marchDistance>before);assert.ok(g.marchDistance-before<.05);assert.ok(7-routePose(g).offset>routePose(g).boundary);}assert.ok(g.marchDistance>start+3);}g.pause();const position=g.marchDistance,clock=g.walkDistance;for(let i=0;i<40;i++)g.step(.05);assert.equal(g.marchDistance,position);assert.equal(g.walkDistance,clock);g.resume();g.step(.05);assert.ok(g.marchDistance>position);});
test('ordinary route progress is continuous across wave boundaries and reaches both first world exits',()=>{const g=new Game({random:seeded(2)}),control=createTacticalController();g.start();let decision=0,exits=0;g.onEvent=e=>{if(e.type==='journeyEnd')exits++;};while(g.mode==='playing'&&g.wave<8&&g.time<400){if(g.time>=decision){g.targetX=control(g);decision=g.time+.3;}const before=g.marchDistance,wave=g.wave,wasJourney=!!g.journey;g.step(1/60);if(!wasJourney){assert.ok(g.marchDistance>=before);assert.ok(g.marchDistance-before<.02);if(g.wave!==wave&&!g.journey)assert.ok(g.marchDistance>0);}if(g.journey){const pose=routePose(g);assert.ok(g.enemies.every(e=>e.z-pose.combatOffset<7-pose.offset-8));}}assert.ok(g.wave>=8);assert.ok(exits>=2);});

test('march speed joins the sprint and returns to walking without a stationary frame',()=>{const{g}=setup();defeat(g);const j=g.journey,epsilon=.0001;j.elapsed=epsilon;const initialSpeed=journeyPose(j).distance/epsilon;assert.ok(Math.abs(initialSpeed-j.fromSpeed)<.001);j.elapsed=j.duration;const final=journeyPose(j).distance;j.elapsed=j.duration-epsilon;const finalSpeed=(final-journeyPose(j).distance)/epsilon;assert.ok(Math.abs(finalSpeed-j.fromSpeed)<.001);j.elapsed=j.duration;g.arrive();assert.equal(g.marchSpeed,j.fromSpeed);const before=g.marchDistance;g.step(.05);assert.ok(g.marchDistance>before);});

test('region pruning preserves full boundary trees, their colours and original transforms on reuse',()=>{const group=new T.Group(),material=new T.MeshBasicMaterial();material.userData.natureBounds=[-1,1];const mesh=new T.InstancedMesh(new T.BoxGeometry(2,2,2),material,3);group.add(mesh);for(let i=0;i<3;i++){mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,[10,-10,-.5][i]));mesh.setColorAt(i,new T.Color([0xff0000,0x00ff00,0x0000ff][i]));}const original=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice();cullRegion(group,new T.Plane(new T.Vector3(0,0,1),0));assert.equal(mesh.count,1);assert.equal(mesh.instanceMatrix.array[14],10);cullRegion(group,new T.Plane(new T.Vector3(0,0,-1),0));assert.equal(mesh.count,2);assert.equal(mesh.instanceMatrix.array[14],-10);assert.equal(mesh.instanceMatrix.array[30],-.5);assert.deepEqual([...mesh.instanceColor.array.slice(0,3)],[0,1,0]);cullRegion(group,null);assert.equal(mesh.count,3);assert.deepEqual(mesh.instanceMatrix.array,original);assert.deepEqual(mesh.instanceColor.array,colors);});
test('region pruning retains intersecting terrain and respects translated region coordinates',()=>{const group=new T.Group(),mesh=new T.InstancedMesh(new T.BoxGeometry(2,2,4),new T.MeshBasicMaterial(),2);group.add(mesh);mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-1));mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,-10));const plane=new T.Plane(new T.Vector3(0,0,1),0);cullRegion(group,plane);assert.equal(mesh.count,1);group.position.z=12;cullRegion(group,plane);assert.equal(mesh.count,2);group.position.z=0;cullRegion(group,plane);assert.equal(mesh.count,1);});

test('the squad visibly runs ahead of the camera across the boundary and returns to the normal framing',()=>{const j=makeJourney(3,60,0,.65),camera=new T.PerspectiveCamera(54,390/844,.75,650),project=p=>{j.elapsed=j.duration*p;const pose=journeyPose(j);camera.position.set(pose.cameraArc,22-pose.cameraDip,30-pose.offset+pose.cameraLag);camera.lookAt(0,pose.lookY,-15-pose.offset+pose.cameraLag*.2);camera.updateMatrixWorld();return new T.Vector3(0,1,7-pose.offset).project(camera).y;};const start=project(0),middle=project(.5),end=project(1);assert.ok(middle>start+.12);assert.ok(Math.abs(start-end)<1e-10);assert.ok(journeyPose(j).cameraLag<1e-10);});
test('crossing the world boundary emits one completion cue before arrival without changing combat state',()=>{const{g,events}=setup();defeat(g);const before=state(g);while(g.journey)g.step(.05);const crossing=events.filter(e=>e.type==='journeyCross');assert.equal(crossing.length,1);assert.ok(events.indexOf(crossing[0])<events.findIndex(e=>e.type==='journeyEnd'));assert.equal(g.score,before.score);assert.equal(g.hp,before.hp);assert.equal(g.squad,before.squad);});


test('the entire visible cascade already exists before arrival and retains all promoted segment transforms',async()=>{
 const {regionRoute,trailingRegion}=await import('../dist/region-route.js');
 for(const wave of [3,6,9,12,15])for(const march of [0,20,60,70])for(const residual of [0,2.19]){const j=makeJourney(wave,march,residual,.65),total=j.fromDistance+j.distance,rebase=Math.floor((total+1e-8)/7)*7,old=regionRoute(wave,residual),next=regionRoute(wave+1,total-rebase);assert.equal(old.length,5);assert.equal(march+j.distance,JOURNEY.regionLength);assert.equal(j.duration,JOURNEY.duration*Math.max(JOURNEY.distance,JOURNEY.landing-march)/JOURNEY.distance);for(let i=1;i<old.length;i++){assert.equal(old[i].biome.id,next[i-1].biome.id);assert.ok(Math.abs(old[i].offset+rebase-next[i-1].offset)<1e-10);assert.ok(Math.abs(old[i].upper+rebase-next[i-1].upper)<1e-10);if(Number.isFinite(old[i].lower))assert.ok(Math.abs(old[i].lower+rebase-next[i-1].lower)<1e-10);}const tail=trailingRegion(wave+1,total-rebase);assert.equal(tail.biome.id,old[0].biome.id);assert.ok(Math.abs(tail.offset-old[0].offset-rebase)<1e-10);assert.ok(Math.abs(tail.lower-old[0].lower-rebase)<1e-10);assert.ok(old[4].upper< -420);}
});
test('segment pruning respects both ends without deleting instances from the reusable source',()=>{const group=new T.Group(),m=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),4);group.add(m);for(let i=0;i<4;i++)m.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,[-10,-30,-70,-90][i]));cullRegion(group,[new T.Plane(new T.Vector3(0,0,1),80),new T.Plane(new T.Vector3(0,0,-1),-20)]);assert.equal(m.count,2);assert.equal(m.instanceMatrix.array[14],-30);assert.equal(m.instanceMatrix.array[30],-70);cullRegion(group,null);assert.equal(m.count,4);});


test('rock outcrops remain closed and fully outside the blended ground strip',()=>{const group=new T.Group(),material=new T.MeshBasicMaterial();material.userData.rockSurface=true;const m=new T.InstancedMesh(new T.BoxGeometry(8,8,12),material,3);group.add(m);for(let i=0;i<3;i++)m.setMatrixAt(i,new T.Matrix4().makeTranslation(30,0,[-84,-105,-120][i]));cullRegion(group,new T.Plane(new T.Vector3(0,0,-1),-84));assert.equal(m.count,1);assert.equal(m.instanceMatrix.array[14],-120);cullRegion(group,null);assert.equal(m.count,3);});


test('distant detail retains terrain and tree silhouettes and restores small props when approaching',async()=>{const {setRegionDetail}=await import('../dist/region-culling.js'),group=new T.Group(),small=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),1),big=new T.InstancedMesh(new T.BoxGeometry(5,12,4),new T.MeshBasicMaterial(),1);small.setMatrixAt(0,new T.Matrix4());big.setMatrixAt(0,new T.Matrix4());group.add(small,big);setRegionDetail(group,true);assert.equal(small.visible,false);assert.equal(big.visible,true);setRegionDetail(group,false);assert.equal(small.visible,true);assert.equal(big.visible,true);});

test('a full run through the first twelve waves preserves the next horde at each boss handoff',()=>{
  const g=new Game({random:seeded(7)}),control=createTacticalController(),crossed=[];
  let decision=0,frame=0,lastBossFrame=-1,waiting=[];
  g.start();
  g.onEvent=e=>{
    if(e.type==='kill'&&e.kind==='boss'&&g.wave%3===0){
      lastBossFrame=frame;
      waiting=g.enemies.filter(m=>m.wave>g.wave&&!m.dead).map(m=>m.id);
    }
    if(e.type==='journeyStart'){
      assert.equal(frame,lastBossFrame);
      assert.ok(waiting.length);
      const alive=new Set(g.enemies.map(m=>m.id));
      for(const id of waiting)assert.ok(alive.has(id));
      assert.ok(g.enemies.every(m=>m.z+g.journey.distance<=-13+1e-6));
    }
    if(e.type==='journeyEnd')crossed.push(e.wave-1);
  };
  while(g.mode==='playing'&&crossed.length<4&&frame++<600*60){
    if(g.time>=decision){g.targetX=control(g);decision=g.time+.3;}
    g.step(1/60);
  }
  assert.deepEqual(crossed,[3,6,9,12]);
});

test('a final splash resolves its hits once before the nearby escort falls',()=>{
  const {g,events}=setup(9);
  const close=g.spawnEnemy(.1,-15,'normal',9),escort=g.spawnEnemy(0,-11,'runner',9);
  const boss=g.boss;
  g.damageEntity(boss,{...shot(),...weaponProfile(3),x:0});
  g.damageEntity(boss,shot());
  assert.equal(g.kills,1);
  assert.deepEqual(events.filter(e=>e.type==='kill').map(e=>e.id),[boss.id,close.id]);
  assert.deepEqual(events.filter(e=>e.type==='routed').map(e=>e.id),[escort.id]);
  assert.equal(events.filter(e=>e.type==='journeyStart').length,1);
  assert.equal(g.journey.fromWave,9);
});

test('crossing awards name the completed world and clear before the next fight',()=>{
  const names=['Город пройден','Пустыня пройдена','Снежный перевал пройден','Джунгли пройдены','Тёмный лес пройден','Город пройден'];
  for(const [i,name] of names.entries())assert.equal(clearedTitle(3*(i+1)),name);
  assert.equal(medalPose(0).opacity,0);
  assert.equal(medalPose(.55).opacity,1);
  assert.equal(medalPose(2.4).opacity,1);
  assert.ok(medalPose(2.98).opacity<.6);
  assert.equal(medalPose(JOURNEY.duration).opacity,0);
});

test('the medal sounds once on reveal, including after pauses and on a fresh replay',()=>{
  const node=()=>({hidden:true,style:{},classList:{toggle(){}},querySelector:()=>node()});
  const award=node(),heard=[];
  const hud=mountBattleHud({insertAdjacentHTML(){},querySelector:s=>s==='.region-clear'?award:node()},
    wave=>{assert.ok(!award.hidden&&award.style.opacity>0);heard.push(wave);});
  const run={fromWave:3,elapsed:0};
  const frame=(journey,mode='playing')=>hud({characters:{},reducedMotion:true},{journey,mode},1/60);
  frame(run);
  run.elapsed=.18;frame(run);frame(run,'paused');
  assert.deepEqual(heard,[]);
  run.elapsed=.28;frame(run);frame(run);
  frame(run,'paused');frame(run);
  assert.deepEqual(heard,[3]);
  run.elapsed=3.3;frame(run);
  frame({fromWave:6,elapsed:2.6});
  assert.deepEqual(heard,[3]);
  for(const fromWave of [6,9,12,15,3])frame({fromWave,elapsed:.3});
  assert.deepEqual(heard,[3,6,9,12,15,3]);
});

test('one health marker follows the live boss above the head across camera moves and rebases',()=>{
  const node=()=>({hidden:true,style:{},classList:{toggle(){}},querySelector:()=>node(),setAttribute(k,v){this[k]=v;}});
  const bar=node(),award=node();
  const hud=mountBattleHud({insertAdjacentHTML(){},querySelector:s=>s==='.boss-meter'?bar:award});
  const b={id:3,hp:100,maxHp:100,z:-42,name:'test'};
  const game={mode:'playing',boss:b};
  assert.equal(bossVisibility(b),0);
  b.hp=77;assert.equal(bossVisibility(b),1);
  const position=new T.Vector3(),actor={id:3,rig:{group:{position}},variant:{height:6}};
  for(const [width,height] of [[390,844],[1440,900]]){
    const camera=new T.PerspectiveCamera(width<800?54:48,width/height,.1,500);
    const scene={camera,width,height,characters:{currentBoss:actor}};
    let lastY=0;
    for(const z of [-42,-24,-10,2]){
      b.z=z;
      let first;
      for(const offset of [0,70]){
        position.set(0,0,z-offset);
        camera.position.set(0,22,30-offset);camera.lookAt(0,0,-15-offset);camera.updateMatrixWorld();
        hud(scene,game,1/60);
        assert.equal(bar.hidden,false);
        assert.equal(bar['aria-valuenow'],77);
        const [,x,y]=bar.style.transform.match(/translate3d\((\d+)px,(\d+)px/).map(Number);
        assert.equal(x,width/2);
        const head=position.clone();head.y+=6;head.project(camera);
        assert.ok(y<(1-head.y)*height/2);
        if(first===undefined)first=y;else assert.equal(y,first);
      }
      assert.ok(first>lastY);lastY=first;
    }
    hud(scene,{...game,boss:null,journey:{fromWave:3,elapsed:1}},.016);
    assert.ok(bar.hidden&&!award.hidden);
    hud(scene,{...game,mode:'paused'},0);
    assert.ok(bar.hidden&&award.hidden);
    hud(scene,{...game,boss:{...b,id:4}},.016);
    assert.ok(bar.hidden);
  }
});
