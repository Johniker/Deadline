import test from 'node:test';import assert from 'node:assert/strict';import {supplyPose,recruitPose,RecruitArrivals,bossRockPose} from '../dist/action-art.js';import {Game} from '../dist/core.js';
test('a recruit runs from behind and joins the exact formation slot without a final jump',()=>{const p={x:1.2,z:7},start=recruitPose(p,0),near=recruitPose(p,.53999),end=recruitPose(p,.54);assert.ok(start.z>p.z+3&&start.z<p.z+6);assert.equal(start.joining,true);assert.ok(Math.abs(near.z-p.z)<.00001);assert.equal(end.x,p.x);assert.equal(end.z,p.z);assert.equal(end.joining,false);});
test('recruit arrival pauses, follows the moving squad and clears on losses or reset',()=>{const a=new RecruitArrivals();a.event({type:'pickup',kind:'squad',gained:true,squad:2});a.update([{x:0,z:7},{x:1,z:7}],.5);const before=a.entries.get(1).age;const posed=a.update([{x:4,z:-20},{x:5,z:-20}],0);assert.equal(a.entries.get(1).age,before);assert.ok(posed[1].z> -20);a.update([{x:0,z:7}],0);assert.equal(a.entries.size,0);a.event({type:'pickup',kind:'squad',gained:false,squad:30});assert.equal(a.entries.size,0);});
test('boss rock has a windup, visible arc and impacts the warned lane at the existing damage deadline',()=>{const h={x:4.2,sourceX:.1,sourceY:3.5,sourceZ:-24,delay:1.6,age:0};assert.equal(bossRockPose(h).held,true);const mid=bossRockPose({...h,age:1.1});assert.ok(mid.y>3.5&&mid.z> -24&&mid.z<7);const end=bossRockPose({...h,age:1.6});assert.equal(end.x,4.2);assert.ok(Math.abs(end.y-.35)<1e-10);assert.equal(end.z,7);assert.equal(end.impact,true);});
test('real boss warnings include throw origins and the attack still resolves once at its original time',()=>{const g=new Game({random:()=>.5});g.start();g.enemies=[];g.targets=[];g.bossQueue=[];g.spawnTimer=g.fireTimer=g.leftTimer=g.rightTimer=Infinity;g.spawnBoss(g.makeBoss(1,-15));g.boss.attack=0;g.step(.01);const h=g.hazards[0];assert.equal(h.bossId,g.boss.id);assert.ok(Number.isFinite(h.sourceZ)&&h.sourceY>2);const hp=g.hp;g.pause();g.step(.05);assert.equal(h.age,.01);g.resume();while(!h.fired)g.step(.01);assert.equal(g.hp,hp-20);const after=g.hp;g.step(.05);assert.equal(g.hp,after);});

test('supply recoil kicks, rebounds and settles without moving the hit box or accumulating per shot',()=>{
  const game=new Game();game.start();
  for(const kind of ['squad','speed','weapon']){
    const t=game.spawnTarget(kind,0),x=t.x,z=t.z;
    const hit=()=>game.damageEntity(t,{x,damage:1,remaining:1,hitIds:new Set()});
    const steady=supplyPose(t,8);
    assert.equal(steady.x,x);
    assert.equal(steady.z,z-8);
    hit();
    const first=supplyPose(t,8);
    hit();
    assert.equal(supplyPose(t,8).x,first.x);
    assert.ok(Math.abs(first.x-x)>.1&&first.z<steady.z);
    assert.equal(t.x,x);
    assert.equal(t.z,z);
    assert.ok(first.kick*supplyPose({...t,hit:t.hit-.06}).kick<0);
    game.pause();game.step(.04);
    assert.equal(supplyPose(t).kick,first.kick);
    game.resume();game.fireTimer=1;
    for(let i=0;i<5;i++)game.step(.04);
    assert.equal(supplyPose(t).kick,0);
    assert.equal(supplyPose(t).x,x);
  }
});
