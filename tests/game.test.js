import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,LANES,BALANCE,waveConfig,pulseInterval,weaponProfile,weaponName,WEAPONS,LAST_WEAPON,rewardFor,veteranRank} from '../dist/core.js';
import {TRACK} from '../dist/track.js';
import {scenario,seeded,activePolicy,createTacticalController} from './policies.js';
import {campResult,collectorRun} from './benchmarks.js';
const fresh=()=>{const events=[];const game=new Game({random:()=>.5,onEvent:e=>events.push(e)});game.start();game.enemies=[];game.targets=[];game.bossQueue=[];game.spawnTimer=999;game.leftTimer=999;game.rightTimer=999;game.fireTimer=999;return{game,events};};
const shot=(x,z,damage=3,remaining=1)=>({x,z,damage,remaining,hitIds:new Set()});

test('the first volley is prompt and a solo squad fires seven times in the first three seconds',()=>{
  const volleys=[];
  const game=new Game({random:()=>.5,onEvent:e=>{if(e.type==='shoot')volleys.push(game.time);}});
  game.start();
  for(let i=0;i<60;i++)game.step(.05);
  assert.equal(game.wave,1);
  assert.equal(game.squad,1);
  assert.ok(volleys[0]<=.25);
  assert.equal(volleys.length,7);
  assert.equal(game.shots,7);
});

test('volley cadence survives fractional frames on a phone and on desktop',()=>{
  for(const hz of [20,30,60,144]){
    const {game}=fresh();
    game.weaponLevel=game.equippedWeapon=1;
    game.fireTimer=.22;
    game.fireInterval=.47;
    const interval=pulseInterval(game.fireInterval,weaponProfile(1));
    for(let i=0;i<10*hz;i++)game.step(1/hz);
    assert.equal(game.shots,1+Math.floor((10-.22)/interval),String(hz));
  }
});
test('a normal opening monster needs two starting bullets',()=>{const{game}=fresh();const e=game.spawnEnemy(0,0);game.damageEntity(e,shot(0,0));assert.equal(game.kills,0);assert.ok(e.hp>0);game.damageEntity(e,shot(0,0));assert.equal(game.kills,1);});
test('swept collisions detect a projectile crossing an enemy',()=>{const{game}=fresh();const e=game.spawnEnemy(0,0);e.hp=1;e.speed=0;game.bullets=[shot(0,1.1,2)];game.step(.05);assert.equal(game.kills,1);assert.equal(game.enemies.length,0);});
test('recruitment requires multiple hits and applies without pausing',()=>{const{game,events}=fresh();const t=game.spawnTarget('squad',0);game.damageEntity(t,shot(t.x,0));assert.equal(game.squad,1);game.damageEntity(t,shot(t.x,0));assert.equal(game.squad,1);game.damageEntity(t,shot(t.x,0));assert.equal(game.squad,2);assert.equal(game.mode,'playing');assert.equal(events.filter(e=>e.type==='pickup').length,1);assert.ok(game.spawnTarget('squad').hp>t.maxHp);});
test('passing a side target without shooting does not grant a bonus',()=>{const{game,events}=fresh();game.x=game.targetX=LANES.squad;game.spawnTarget('squad',8.99);game.step(.05);assert.equal(game.squad,1);assert.equal(game.targets.length,0);assert.equal(events.filter(e=>e.type==='pickup').length,0);});
test('the first weapon costs 150 damage to fit the faster opening and equips without a pause',()=>{const{game,events}=fresh();game.wave=2;const t=game.spawnTarget('weapon',0);for(let i=0;i<2;i++)game.damageEntity(t,shot(t.x,0,50));assert.equal(game.weaponLevel,0);assert.equal(t.hp,50);game.damageEntity(t,shot(t.x,0,50));assert.equal(game.weaponLevel,0);assert.equal(game.weaponDrops.length,1);assert.equal(events.filter(e=>e.type==='weaponDrop').length,1);for(let i=0;i<24;i++)game.step(.05);assert.equal(game.weaponLevel,1);assert.equal(game.weaponDrops.length,0);assert.equal(game.mode,'playing');assert.equal(game.spawnTarget('weapon').hp,400);for(let i=0;i<50;i++)game.step(.05);assert.equal(game.weaponLevel,1);assert.equal(events.filter(e=>e.type==='pickup'&&e.kind==='weapon').length,1);});
test('the first eight bosses have distinct authored models and voices, then cycle',async()=>{const{BOSSES,bossForWave}=await import('../dist/bosses.js');assert.equal(new Set(BOSSES.map(b=>b.model)).size,8);assert.equal(new Set(BOSSES.map(b=>b.voice)).size,8);const{game,events}=fresh();for(let wave=1;wave<=8;wave++){game.wave=wave;game.spawnBoss();assert.equal(game.boss.name,BOSSES[wave-1].name);assert.equal(events.at(-1).voice,wave-1);}assert.equal(bossForWave(9),BOSSES[0]);});
test('speed bonuses have a cap instead of unlimited multiplication',()=>{const{game}=fresh();for(let i=0;i<60;i++){const t=game.spawnTarget('speed');game.grant(t);}assert.equal(game.fireInterval,.36);assert.equal(game.mode,'playing');});
test('a front reinforcement target shields the target behind it',()=>{const{game}=fresh();const front=game.spawnTarget('squad',.8),back=game.spawnTarget('squad',-.2);game.bullets=[shot(LANES.squad,2,100,3)];game.step(.05);assert.equal(front.dead,true);assert.equal(back.hp,back.maxHp);assert.equal(game.squad,2);});
test('the wave changes only when its boss dies, never from elapsed time',()=>{const{game,events}=fresh();game.time=130;game.nextBossAt=Infinity;game.step(.05);assert.equal(game.wave,1);game.spawnBoss();game.boss.z=-15;game.boss.hp=1;game.bullets=[shot(0,-14,2)];game.step(.05);assert.equal(game.wave,2);assert.equal(game.bosses,1);assert.equal(game.mode,'playing');assert.equal(events.filter(e=>e.type==='finish').length,0);game.time=game.nextBossAt;game.step(.05);assert.equal(game.bossNumber,2);assert.equal(game.wave,2);});
test('later waves spawn more monsters with more health',()=>{function sample(wave){const{game}=fresh();game.wave=wave;game.spawnTimer=0;game.nextBossAt=Infinity;for(let i=0;i<400;i++)game.step(.05);return game.enemies;}const opening=sample(1),later=sample(3);assert.ok(later.length>opening.length*2);assert.ok(later[0].hp>opening[0].hp*1.5);assert.ok(waveConfig(4).hp>waveConfig(3).hp);});
test('a breach removes soldiers; grouped breaches have a short grace period',()=>{const{game}=fresh();game.squad=5;for(let i=0;i<3;i++){const e=game.spawnEnemy(0,7.6);e.speed=0;}game.step(.05);assert.equal(game.squad,4);assert.equal(game.casualties,1);assert.equal(game.hp,90);game.fireTimer=0;game.step(.05);assert.equal(game.shots,4);});
test('losing the final soldier ends the run even with health remaining',()=>{const{game,events}=fresh();game.hurt(10,1);assert.equal(game.squad,0);assert.equal(game.hp,90);assert.equal(game.mode,'lost');game.hurt(10,1);assert.equal(events.filter(e=>e.type==='finish').length,1);});
test('boss strikes cause troop losses and can be dodged; manual pause works',()=>{const{game}=fresh();game.squad=5;game.spawnBoss();game.boss.attack=999;game.hazards=[{id:2,x:0,age:1.59,fired:false}];game.x=game.targetX=LANES.squad;game.step(.05);assert.equal(game.squad,5);game.hazards=[{id:3,x:LANES.squad,age:1.59,fired:false}];game.step(.05);assert.equal(game.hp,80);assert.equal(game.squad,4);game.pause();const t=game.time;game.step(.05);assert.equal(game.time,t);game.resume();assert.equal(game.mode,'playing');});
test('center camping loses; switching sectors and dodging can reach wave three',()=>{for(const seed of [1,2,3]){const idle=scenario({seed,policy:'center',maxTime:180}),active=scenario({seed,policy:'human',maxTime:150});assert.equal(idle.mode,'lost');assert.ok(idle.time<80);assert.ok(active.wave>=3);assert.ok(active.recruits>0);assert.ok(active.time>idle.time*2);}});
test('a squad earned through three bosses cannot idle in the center forever',()=>{const run=scenario({seed:1,policy:'tactical',maxTime:350,afterThirdIdle:true});assert.equal(run.parked,true);assert.equal(run.mode,'lost');assert.ok(run.parkSeconds<150);assert.ok(run.losses>0);});
test('the boss blocks the rear horde; queues do not overlap him',()=>{const{game}=fresh();for(let i=0;i<12;i++)game.spawnEnemy((i%3-1)*.8,-28-i*1.5);game.spawnBoss();game.boss.attack=999;for(let i=0;i<200;i++)game.step(.05);assert.ok(game.enemies.every(e=>e.z<=game.boss.z-3.09));for(const sign of [-1,0,1]){const lane=game.enemies.filter(e=>(e.x<-.5?-1:e.x>.5?1:0)===sign).sort((a,b)=>b.z-a.z);for(let i=1;i<lane.length;i++)assert.ok(lane[i-1].z-lane[i].z>=1.34);}assert.equal(game.casualties,0);});
test('blocked monsters resume movement after the boss dies',()=>{const{game}=fresh();game.spawnEnemy(0,-30);game.spawnBoss();game.boss.hp=1;const before=game.enemies[0].z;game.bullets=[shot(0,game.boss.z+1,2)];game.step(.05);assert.equal(game.boss,null);const held=game.enemies[0].z;game.step(.05);assert.ok(game.enemies[0].z>held);assert.equal(before,-30);});
test('boss arrival preserves every existing monster, its position and its health',()=>{const{game}=fresh();for(const z of [-5,-16,-23,-24.5,-25,-30,-30.1,-40])game.spawnEnemy(0,z);const before=game.enemies.map(e=>({id:e.id,z:e.z,hp:e.hp}));game.spawnBoss();assert.deepEqual(game.enemies.map(e=>({id:e.id,z:e.z,hp:e.hp})),before);});
test('monsters already ahead keep approaching and can breach while the boss is alive',()=>{const{game}=fresh();game.squad=5;const front=game.spawnEnemy(0,7.49),rear=game.spawnEnemy(0,-29);game.spawnBoss();game.boss.attack=999;game.step(.05);assert.ok(front.z>7.5);assert.equal(game.casualties,1);assert.ok(game.boss);assert.ok(game.enemies.includes(rear));});
test('dense queues settle behind a boss without ever moving a monster backwards',()=>{const{game}=fresh();for(const z of [-24.5,-25,-25.1,-26,-30])game.spawnEnemy(0,z);game.spawnBoss();game.boss.attack=999;for(let frame=0;frame<200;frame++){const before=game.enemies.map(e=>e.z);game.step(.05);game.enemies.forEach((e,i)=>assert.ok(e.z>=before[i]));}for(let i=1;i<game.enemies.length;i++)assert.ok(game.enemies[i-1].z-game.enemies[i].z>=1.34);});
test('pointer targets are reached next frame without lag, including rapid reversals',()=>{for(const dt of [1/30,1/60,1/144]){const{game}=fresh();for(const x of [-4.2,4.2,-1.7,0]){game.targetX=x;game.step(dt);assert.equal(game.x,x);}game.targetX=99;game.step(dt);assert.equal(game.x,4.8);game.targetX=-99;game.step(dt);assert.equal(game.x,-4.8);}});
test('weapons change cadence, penetration and actual area damage',()=>{assert.ok(weaponProfile(1).cadence<weaponProfile(0).cadence);assert.equal(weaponProfile(2).pierce,1);const{game,events}=fresh();const a=game.spawnEnemy(0,0),b=game.spawnEnemy(.7,0),far=game.spawnEnemy(0,-5);game.damageEntity(a,{...shot(0,0,3),...weaponProfile(3)});assert.ok(b.hp<b.maxHp);assert.equal(far.hp,far.maxHp);assert.equal(events.filter(e=>e.type==='blast').length,1);});
test('rocket splash has a strict damage budget and cannot clear an entire crowd',()=>{const{game}=fresh();const a=game.spawnEnemy(0,0),crowd=Array.from({length:12},(_,i)=>game.spawnEnemy((i%3)*.1,.1+Math.floor(i/3)*.1));game.damageEntity(a,{...shot(0,0,4),...weaponProfile(3)});assert.equal(crowd.filter(e=>e.hp<e.maxHp).length,3);assert.equal(crowd.reduce((sum,e)=>sum+e.maxHp-e.hp,0),3);});
test('shots expire before reaching the spawn line, leaving a visible approach',()=>{const{game}=fresh();const far=game.spawnEnemy(0,-33);far.speed=0;game.fireTimer=0;game.step(.05);game.fireTimer=999;for(let i=0;i<40;i++)game.step(.05);assert.equal(far.hp,far.maxHp);assert.equal(game.bullets.length,0);});
test('the player can switch among unlocked weapons, including on mobile',()=>{const{game}=fresh();assert.equal(game.selectWeapon(3),false);for(let i=1;i<=3;i++){game.wave=WEAPONS[i].wave;game.grant(game.spawnTarget('weapon'));}assert.equal(game.equippedLevel(),3);assert.equal(game.selectWeapon(1),true);assert.equal(game.equippedLevel(),1);game.fireTimer=0;game.step(.05);assert.equal(game.bullets[0].kind,'machine');game.cycleWeapon();assert.equal(game.equippedLevel(),2);game.cycleWeapon();game.cycleWeapon();assert.equal(game.equippedLevel(),0);assert.equal(game.selectWeapon(4),false);});
test('every later wave increases horde health, density, speed and boss pressure',()=>{for(let wave=2;wave<=10;wave++){const a=waveConfig(wave-1),b=waveConfig(wave);assert.ok(b.hp>a.hp);assert.ok(b.speed>a.speed);assert.ok(b.batch/b.interval>a.batch/a.interval);assert.ok(b.bossHp>a.bossHp);assert.ok(b.bossSpeed>a.bossSpeed);}assert.ok(29.5/waveConfig(8).bossSpeed<18);});
test('late waves increase total incoming health smoothly instead of doubling at six and eight',()=>{for(let wave=5;wave<=12;wave++){const a=waveConfig(wave-1),b=waveConfig(wave),load=c=>c.hp*c.batch/c.interval;assert.ok(load(b)/load(a)<1.55,`wave ${wave}: ${load(b)/load(a)}`);if(wave>=6)assert.ok(b.bossHp*b.bossSpeed/(a.bossHp*a.bossSpeed)<1.55);}});
test('flank rushes start after the introductory wave and enter at the horizon',()=>{const{game,events}=fresh();game.wave=2;game.rushTimer=0;game.step(.05);assert.equal(events.filter(e=>e.type==='rush').length,1);assert.ok(game.enemies.some(e=>Math.abs(e.x)>1.9));assert.ok(game.enemies.every(e=>e.z<TRACK.spawnZ+7));});
test('later side targets cost more, while traffic accelerates gradually with the wave',()=>{const a=fresh().game,b=fresh().game;b.wave=4;const easy=a.spawnTarget('squad',0),late=b.spawnTarget('squad',0);a.step(.05);b.step(.05);assert.ok(late.hp>easy.hp);assert.ok(late.z>easy.z);assert.ok(late.z-easy.z<.001);});
// Measure real combat pressure; the empty travel corridor adds no hidden near-mob time.
test('ordinary runs must trade upgrades for survival and eventually suffer losses',()=>{for(const seed of [1,2,3,4,5]){const run=scenario({seed,policy:'human',maxTime:650});assert.ok(run.wave>=4,JSON.stringify(run));assert.ok(run.missed>=10,JSON.stringify(run));assert.ok(run.pressureSeconds>=30,JSON.stringify(run));assert.ok(run.losses>0,JSON.stringify(run));assert.ok(run.recruits>0);assert.ok(run.weapon>=1);}});
test('five ordinary tactical runs can clear wave seven with delayed decisions',()=>{for(const seed of [1,2,3,4,5]){const run=scenario({seed,policy:'tactical',maxTime:650}),seventh=run.checkpoints.find(c=>c.wave===8);assert.ok(seventh,JSON.stringify(run));assert.ok(seventh.bossMargin>=2,JSON.stringify(seventh));assert.ok(seventh.missed>=2);assert.ok(seventh.t<=240,JSON.stringify(seventh));assert.ok(run.losses>0);}});
test('even a maximally upgraded rocket squad cannot camp against normal wave-seven mobs',()=>{const run=campResult({wave:7,weapon:3});assert.equal(run.mode,'lost');assert.ok(run.firstLoss<20,JSON.stringify(run));assert.ok(run.time<45,JSON.stringify(run));assert.ok(run.losses>=8);});

test('new mobs, recruits, fire-rate modules and weapons all enter at the far end',()=>{
  const game=new Game({random:()=>.5});game.start();const births=[];
  game.targets=[];game.rightSequence=3;
  for(const name of ['spawnEnemy','spawnTarget']){const original=game[name];game[name]=function(...args){const actor=original.apply(this,args);births.push({kind:actor.kind,z:actor.z});return actor;};}
  game.spawnBoss(game.bossQueue[0]);
  game.damageEntity(game.boss,shot(0,game.boss.z,1e9));
  game.spawnTimer=game.leftTimer=game.rightTimer=0;game.step(.05);
  game.targets=[];game.rightTimer=0;game.step(.05);
  for(const kind of ['normal','squad','speed','weapon'])assert.ok(births.some(b=>b.kind===kind),kind);
  assert.ok(births.every(b=>b.z<=TRACK.spawnZ),JSON.stringify(births));
});

test('four real bosses approach in order; activation preserves the same body and position',()=>{
  const{game}=fresh();game.start();game.enemies=[];game.targets=[];game.spawnTimer=game.leftTimer=game.rightTimer=game.fireTimer=Infinity;
  const original=[...game.bossQueue];assert.deepEqual(original.map(b=>b.wave),[1,2,3,4]);
  assert.ok(original.every(b=>b.hp===waveConfig(b.wave).bossHp));
  for(let frame=0;frame<1000&&!game.boss;frame++){
    const before=original.map(b=>b.z);game.step(.05);
    original.forEach((b,i)=>{assert.ok(b.z>=before[i]);assert.ok(b.z-before[i]<2);if(i)assert.ok(original[i-1].z-b.z>=TRACK.bossGap-.05);});
  }
  assert.equal(game.boss,original[0]);assert.ok(Math.abs(game.boss.z-TRACK.bossEntryZ)<.1);
  assert.deepEqual(game.bossQueue,original.slice(1));assert.equal(game.wave,1);
});

test('boss death keeps the future convoy intact and appends the next boss beyond the entry',()=>{
  const{game}=fresh();game.start();game.spawnBoss(game.bossQueue[0]);
  const future=game.bossQueue.map(b=>({body:b,z:b.z,hp:b.hp}));
  game.damageEntity(game.boss,shot(0,game.boss.z,1e9));
  assert.equal(game.wave,2);assert.equal(game.boss,null);assert.equal(game.bossQueue.length,4);
  future.forEach((b,i)=>{assert.equal(game.bossQueue[i],b.body);assert.equal(b.body.z,b.z);assert.equal(b.body.hp,b.hp);});
  const last=game.bossQueue.at(-1);assert.equal(last.wave,5);assert.ok(last.z<TRACK.spawnZ);assert.ok(last.z<=future.at(-1).z-TRACK.bossGap);
});

test('mobs queue behind distant bosses, with no passing or backwards movement',()=>{
  const{game}=fresh();game.bossQueue=[game.makeBoss(1,-80),game.makeBoss(2,-120)];game.nextBossAt=Infinity;
  const front=game.spawnEnemy(0,-75),middle=game.spawnEnemy(0,-90),rear=game.spawnEnemy(0,-130);
  for(let i=0;i<100;i++){const before=game.enemies.map(e=>e.z);game.step(.05);game.enemies.forEach((e,j)=>assert.ok(e.z>=before[j]));assert.ok(middle.z<=game.bossQueue[0].z-3.09);assert.ok(rear.z<=game.bossQueue[1].z-3.09);}
  assert.ok(front.z>game.bossQueue[0].z);assert.equal(game.enemies.length,3);
});

test('the horde approaches continuously and side targets never change pace with distance',()=>{
  const{game}=fresh();game.nextBossAt=Infinity;const enemy=game.spawnEnemy(0),target=game.spawnTarget('speed');
  const startEnemy=enemy.z,startTarget=target.z;let previousEnemy=enemy.z,previousTarget=target.z;
  for(let i=0;i<120;i++){game.step(.05);assert.ok(enemy.z>=previousEnemy&&enemy.z-previousEnemy<7);assert.ok(target.z>=previousTarget&&target.z-previousTarget<7);previousEnemy=enemy.z;previousTarget=target.z;}
  assert.ok(enemy.z>startEnemy+150);assert.ok(enemy.z<-25);assert.ok(Math.abs(target.z-startTarget-6*waveConfig(1).speed)<1e-8);assert.equal(enemy.hp,enemy.maxHp);
  assert.equal(game.squad,1);assert.equal(game.weaponLevel,0);
});

test('both side lanes are populated from the foreground to the horizon on start',()=>{
  const game=new Game();game.start();for(const squad of [true,false]){const lane=game.targets.filter(t=>(t.kind==='squad')===squad).sort((a,b)=>b.z-a.z);assert.ok(lane[0].z>=-4);assert.ok(lane.at(-1).z<=TRACK.spawnZ+26);assert.ok(lane.length>=8);for(let i=1;i<lane.length;i++)assert.ok(lane[i-1].z-lane[i].z>=(squad?6:12));}
  assert.ok(game.targets.some(t=>t.kind==='weapon'));
});

test('recruit, speed and weapon targets share the same speed at every road depth',()=>{
  const{game}=fresh();const actors=[];for(const z of [-208,-120,-55,-34,-10])for(const kind of ['squad','speed','weapon'])actors.push(game.spawnTarget(kind,z));
  for(let frame=0;frame<100;frame++){const before=actors.map(t=>t.z);game.step(.05);const distances=actors.map((t,i)=>t.z-before[i]);assert.ok(distances.every(d=>Math.abs(d-distances[0])<1e-9));}
});

test('prefilled targets price themselves for the current squad before entering firing range',()=>{
  const{game}=fresh();const target=game.spawnTarget('squad',-34.01);game.recruits=9;game.wave=4;const expected=game.targetHealth('squad');game.step(.05);assert.equal(target.maxHp,expected);assert.equal(target.hp,expected);game.damageEntity(target,shot(target.x,target.z,3));game.recruits++;game.step(.05);assert.equal(target.maxHp,expected);assert.equal(target.hp,expected-3);
});

test('the opening has hits immediately and keeps delivering targets during its first twelve seconds',()=>{let firstKill=null;const game=new Game({random:()=>.5,onEvent:e=>{if(e.type==='kill'&&e.kind!=='boss'&&firstKill===null)firstKill=game.time;}});game.start();while(game.mode==='playing'&&game.time<12)game.step(1/60);assert.ok(firstKill!==null&&firstKill<3,JSON.stringify({firstKill}));assert.ok(game.kills>=4);assert.equal(game.squad,1);});
test('the first boss approaches in 18–19 seconds without relocating the queued body',()=>{const{game}=fresh();game.start();game.enemies=[];game.targets=[];game.spawnTimer=game.leftTimer=game.rightTimer=game.fireTimer=Infinity;const first=game.bossQueue[0];while(!game.boss&&game.time<24)game.step(.05);assert.equal(game.boss,first);assert.ok(game.time>=18&&game.time<19);assert.ok(Math.abs(first.z-TRACK.bossEntryZ)<.1);});
test('defeating a boss keeps the convoy intact and brings the next boss in 16 seconds',()=>{const{game}=fresh();game.start();game.enemies=[];game.targets=[];game.spawnTimer=game.leftTimer=game.rightTimer=game.fireTimer=Infinity;game.spawnBoss(game.bossQueue[0]);game.boss.z=-12;const next=game.bossQueue[0],position=next.z;game.damageEntity(game.boss,shot(0,-12,1e9));assert.equal(next.z,position);let previous=next.z;while(!game.boss&&game.time<20){game.step(.05);assert.ok(next.z>=previous&&next.z-previous<1);previous=next.z;}assert.equal(game.boss,next);assert.ok(Math.abs(game.time-16)<.06);});


test('zombies constrained by a moving boss keep walking instead of sliding in idle',()=>{const{game}=fresh();game.spawnBoss();game.boss.attack=999;const e=game.spawnEnemy(0,game.boss.z-3.1);game.step(.05);const time=e.walkTime;assert.ok(e.blocked);assert.ok(e.motionSpeed>.1);game.step(.05);assert.ok(e.walkTime>time);});
test('a stationary blocked zombie stops its walk cycle and resumes when the road opens',()=>{const{game}=fresh();game.spawnBoss();const e=game.spawnEnemy(0,game.boss.z-3.1);game.holdHorde(.05);const time=e.walkTime;game.holdHorde(.05);assert.equal(e.motionSpeed,0);assert.equal(e.walkTime,time);game.boss=null;game.holdHorde(.05);assert.ok(e.walkTime>time);});

test('the opening teaches the middle before filling all three columns of the combat lane',()=>{
  const game=new Game({random:()=>.5});
  game.start();
  const pack=game.enemies.filter(e=>e.wave===1).sort((a,b)=>b.z-a.z);
  assert.ok(pack.slice(0,3).every(e=>e.x===0));
  assert.equal(pack.length,19);
  assert.deepEqual(pack.filter(e=>e.x!==0).map(e=>Math.sign(e.x)),[1,-1,-1,1,1,-1,1,-1,1]);
  assert.equal(game.enemies.filter(e=>e.wave===2).length,36);
  assert.equal(game.enemies.filter(e=>e.wave===3).length,39);
  assert.ok(pack.every(e=>e.z>game.bossQueue[0].z+3));
});

test('the whole column inherits the boss pace without a sprint, then reaches an undefended squad',()=>{
  for(const hz of [30,60])for(const boss of [1,2]){
    const game=new Game({random:seeded(1)}),choose=createTacticalController();
    game.start();
    let at=0;
    while(game.mode==='playing'&&game.bosses<boss&&game.time<100){
      if(game.time>=at){game.targetX=choose(game);at=game.time+.3;}
      game.step(1/hz);
    }
    assert.equal(game.bosses,boss);
    assert.equal(game.journey,null);
    const group=game.enemies.filter(e=>e.wave===game.wave&&e.rankOffset);
    assert.ok(group.length>=30);
    const start=game.time,losses=game.casualties;
    let pace=waveConfig(boss).bossSpeed;
    game.targetX=boss===1?LANES.squad:LANES.weapon;
    while(game.time-start<16&&game.casualties===losses&&game.mode==='playing'){
      const before=group.map(e=>e.z);
      game.step(1/hz);
      assert.ok(game.enemies.every(e=>Math.abs(e.x)<=2.05));
      const speeds=group.map((e,i)=>(e.z-before[i])*hz).filter((_,i)=>!group[i].dead);
      assert.ok(speeds.length>=24);
      assert.ok(Math.max(...speeds)-Math.min(...speeds)<1e-6);
      assert.ok(speeds[0]>.9&&speeds[0]<2.5);
      assert.ok(Math.abs(speeds[0]-pace)<1/hz);
      pace=speeds[0];
    }
    assert.ok(game.casualties>losses,JSON.stringify({hz,boss}));
    assert.ok(game.time-start>6);
  }
});

test('the charge ripples across the lanes, reverses each wave and eases off before contact',()=>{
  function boost(wave,time,z=-17){
    const {game}=fresh();
    game.wave=wave;
    game.waveTime=time;
    const row=[-1.9,0,1.9].map(x=>game.spawnEnemy(x,z));
    game.holdHorde(.05);
    return row.map(e=>e.motionSpeed-e.speed);
  }
  const equalSpeeds=(a,b)=>a.forEach((speed,i)=>assert.ok(Math.abs(speed-b[i])<1e-8));
  const steady=[0,0,0];
  equalSpeeds(boost(2,3),steady);
  const [left,middle,right]=boost(3,3);
  assert.ok(left>middle&&middle>right&&Math.abs(right)<1e-8);
  equalSpeeds(boost(4,3),[right,middle,left]);
  equalSpeeds(boost(3,6.2),[right,middle,left]);
  equalSpeeds(boost(3,10),steady);
  equalSpeeds(boost(3,3,1),steady);
  equalSpeeds(boost(3,3,-33),steady);
});

test('rocket bonus applies only to the boss and splash retains its normal budget',()=>{
  const {game}=fresh();
  game.spawnBoss();
  const boss=game.boss,near=game.spawnEnemy(.6,boss.z);
  game.damageEntity(boss,{...shot(0,boss.z,10),...weaponProfile(3)});
  assert.equal(boss.maxHp-boss.hp,12);
  assert.equal(near.maxHp-near.hp,2.5);
  const target=game.spawnTarget('weapon',0);
  game.damageEntity(target,{...shot(target.x,0,10),...weaponProfile(3)});
  assert.equal(target.maxHp-target.hp,10);
});

test('on a 30 Hz display, delayed lane decisions can clear the first city without long breaks',()=>{
  const game=new Game({random:seeded(3)});
  game.start();
  let next=0,streak=0,longest=0;
  while(game.mode==='playing'&&game.wave<=3&&game.time<110){
    if(game.time>=next){
      game.targetX=activePolicy(game,.35);
      next=game.time+.45;
    }
    const limit=6-weaponProfile(game.equippedLevel()).range;
    const available=game.enemies.some(e=>e.z+e.radius>=limit)||
      game.targets.some(t=>t.z+.8>=limit)||(game.boss||game.bossQueue[0]).z+1.8>=limit;
    streak=available?0:streak+1/30;
    longest=Math.max(longest,streak);
    game.step(1/30);
  }
  assert.equal(game.bosses,3);
  assert.ok(game.time<95);
  assert.ok(longest<2);
  assert.ok(game.weaponLevel>0);
});

test('all seven weapons unlock in order, and arsenal upgrades keep the chosen slot',()=>{
  const {game,events}=fresh();
  assert.deepEqual(WEAPONS.map(w=>w.profile.kind),['rifle','machine','plasma','rocket','rail','tesla','nova']);
  const names=new Set();
  for(let i=1;i<=LAST_WEAPON;i++){
    game.wave=WEAPONS[i].wave;
    const preview=rewardFor(game,'weapon');
    assert.equal(preview.type,weaponProfile(i).kind);
    assert.ok(!game.selectWeapon(i));
    const target=game.spawnTarget('weapon',-2);
    game.damageEntity(target,shot(target.x,target.z,1e6));
    assert.equal(game.weaponDrops[0].reward,preview.type);
    assert.equal(game.weaponLevel,i-1);
    const next=rewardFor(game,'weapon').type;
    game.advanceDrops(1.16);
    assert.equal(rewardFor(game,'weapon').type,next);
    assert.equal(game.equippedLevel(),i);
    names.add(weaponName(i));
  }
  assert.equal(names.size,LAST_WEAPON);
  for(let i=0;i<=LAST_WEAPON;i++){game.cycleWeapon();assert.equal(game.equippedLevel(),i);}
  assert.equal(rewardFor(game,'weapon').type,'arsenal');
  game.selectWeapon(4);
  const old=game.damage;
  game.grant(game.spawnTarget('weapon'));
  assert.ok(Math.abs(game.damage/old-1.12)<1e-8);
  assert.equal(game.equippedLevel(),4);
  assert.equal(game.selectWeapon(7),false);
  assert.equal(events.filter(e=>e.type==='pickup').length,7);
});

test('each pickup promotes one unique soldier per pass and losses consume the latest ranks first',()=>{
  const {game,events}=fresh();
  game.squad=29;
  const collect=()=>game.damageEntity(game.spawnTarget('squad',1),shot(-4.2,1,1e9));
  collect();
  assert.equal(game.squad,30);
  assert.equal(events.at(-1).gained,true);
  assert.equal(game.promotions,0);
  const ranks=()=>formationSlots.map(i=>veteranRank(i,game.promotions));
  const formationSlots=Array.from({length:30},(_,i)=>i);
  for(let n=1;n<=31;n++){
    const before=ranks();
    collect();
    const after=ranks(),event=events.at(-1),slot=event.promotion.slot;
    assert.equal(event.gained,false);
    assert.deepEqual(formationSlots.filter(i=>before[i]!==after[i]),[slot]);
    assert.equal(after[slot],before[slot]+1);
    assert.equal(after[slot],event.promotion.rank);
    assert.equal(after.reduce((sum,r)=>sum+r,0),n);
    assert.equal(game.firepower,30+n);
    assert.equal(game.squad,30);
    assert.equal(game.veterans,Math.min(n,30));
  }
  game.hurt(10,1);
  assert.equal(game.hp,90);
  assert.ok(ranks().every(r=>r===1));
  assert.equal(game.casualties,0);
  game.hurt(10,32);
  assert.equal(events.at(-1).demoted,30);
  assert.equal(game.squad,28);
  assert.equal(game.casualties,2);
  assert.ok(ranks().every(r=>r===0));
  assert.equal(rewardFor(game,'squad').type,'squad');
  collect();collect();collect();
  assert.equal(game.promotions,1);
  game.start();
  assert.equal(game.veterans,0);
  assert.equal(game.firepower,1);
});

test('both side lanes still increase volley damage at the limits without adding models or shots',()=>{
  const {game,events}=fresh();
  function volley(){
    game.bullets=[];game.fireTimer=0;game.step(1/60);
    assert.equal(game.bullets.length,BALANCE.maxSquad);
    return game.bullets.reduce((sum,b)=>sum+b.damage,0)*weaponProfile(0).pulses;
  }
  for(let i=1;i<BALANCE.maxSquad;i++)game.grant(game.spawnTarget('squad'));
  for(let i=0;i<11;i++)game.grant(game.spawnTarget('speed'));
  assert.equal(game.fireInterval,BALANCE.minInterval);
  assert.equal(rewardFor(game,'speed').type,'power');
  assert.equal(rewardFor(game,'squad').type,'veteran');
  const before=volley();
  game.grant(game.spawnTarget('squad'));
  assert.equal(events.at(-1).gained,false);
  assert.equal(game.promotions,1);
  assert.equal(game.squad,BALANCE.maxSquad);
  assert.ok(Math.abs(volley()-before-game.damage)<1e-6);
  game.grant(game.spawnTarget('speed'));
  assert.equal(game.fireInterval,BALANCE.minInterval);
  assert.ok(Math.abs(volley()-(before+BALANCE.startDamage)*1.03)<1e-6);
  game.hurt(10,1);
  assert.equal(game.promotions,0);
  assert.equal(game.squad,BALANCE.maxSquad);
  assert.equal(events.at(-1).demoted,1);
  assert.equal(game.hp,90);
  game.hurt(10,2);
  assert.equal(game.squad,BALANCE.maxSquad-2);
  assert.equal(rewardFor(game,'squad').type,'squad');
  game.grant(game.spawnTarget('squad'));
  assert.equal(events.at(-1).gained,true);
  game.start();
  assert.equal(game.damage,BALANCE.startDamage);
  assert.equal(game.promotions,0);
  assert.equal(game.powerBoosts,0);
});

test('rockets exceed plasma in sustained direct fire and reach adjacent horde lanes',()=>{
  function damageOverTime(slot){
    const {game}=fresh();
    game.weaponLevel=3;game.selectWeapon(slot);game.fireTimer=0;
    game.nextBossAt=Infinity;
    const target=game.spawnEnemy(0,-5);
    target.speed=0;target.hp=10000;
    for(let i=0;i<720;i++)game.step(1/60);
    return 10000-target.hp;
  }
  assert.ok(damageOverTime(3)>damageOverTime(2)*1.15);
  const {game}=fresh();
  const line=[-1.9,0,1.9].map(x=>game.spawnEnemy(x,-5));
  game.damageEntity(line[1],{...shot(0,-5,4),...weaponProfile(3)});
  assert.deepEqual(line.map(e=>e.maxHp-e.hp),[1,4,1]);
});

test('a rail shot penetrates three bodies with diminishing damage',()=>{
  const {game}=fresh();
  const row=[0,-1.7,-3.4,-5.1].map(z=>game.spawnEnemy(0,z));
  for(const enemy of row)enemy.speed=0;
  game.bullets=[{...shot(0,1,4,3),...weaponProfile(4)}];
  for(let i=0;i<4;i++)game.step(.05);
  const [a,b,c,d]=row.map(e=>e.maxHp-e.hp);
  assert.ok(a>b&&b>c&&c>0&&d===0);
});

test('Tesla arcs from one enemy to the next without revisiting bodies or hitting upgrades',()=>{
  const {game,events}=fresh();
  const line=[0,-3,-6,-9].map(z=>game.spawnEnemy(0,z));
  const pad=game.spawnTarget('speed',0);
  game.damageEntity(line[0],{...shot(0,0,4),...weaponProfile(5)});
  assert.equal(events.filter(e=>e.type==='arc').length,2);
  assert.equal(line[0].hp,2);
  assert.ok(line[1].hp<line[2].hp&&line[2].hp<line[3].hp);
  assert.equal(line[3].hp,line[3].maxHp);
  assert.equal(pad.hp,pad.maxHp);
});

test('Nova reaches a wider formation and never chains blasts or damages the next wave',()=>{
  const {game,events}=fresh(),center=game.spawnEnemy(0,0);
  const crowd=Array.from({length:7},(_,i)=>game.spawnEnemy(i%3-1,-2.6-i*.08));
  const future=game.spawnEnemy(0,-3,'normal',2);
  game.damageEntity(center,{...shot(0,0,4),...weaponProfile(6)});
  assert.equal(crowd.filter(e=>e.hp<e.maxHp).length,5);
  assert.equal(future.hp,future.maxHp);
  assert.equal(events.filter(e=>e.type==='blast').length,1);
});

test('weapon milestones are earned in order, never bought ahead by farming the right lane',()=>{
  const {game}=fresh();
  assert.deepEqual(WEAPONS.map(w=>w.wave),[1,2,3,5,8,11,14]);
  for(let wave=1;wave<=14;wave++){
    game.wave=wave;
    const available=WEAPONS.filter(w=>w.wave<=wave).length-1;
    for(let i=0;i<4;i++){
      const before=game.damage;
      game.grant(game.spawnTarget('weapon'));
      assert.ok(game.damage>before);
      assert.equal(game.weaponLevel,available);
      assert.equal(game.selectWeapon(available+1),false);
    }
    assert.equal(rewardFor(game,'weapon').bonus,wave===14?12:2);
  }
  game.start();
  assert.equal(game.weaponLevel,0);
  assert.equal(game.arsenalBoosts,0);
  assert.equal(game.lastWeaponWave,0);
});

test('missing upgrades allows one catch-up unlock per wave, even with multiple drops in flight',()=>{
  const {game,events}=fresh();
  game.wave=10;
  for(let i=0;i<3;i++){
    const t=game.spawnTarget('weapon',0);
    game.damageEntity(t,shot(t.x,t.z,1000));
  }
  assert.deepEqual(game.weaponDrops.map(d=>d.reward),['machine','arsenal','arsenal']);
  assert.equal(events.filter(e=>e.type==='targetBroken').length,3);
  assert.equal(game.weaponLevel,0);
  game.advanceDrops(1.2);
  assert.equal(game.weaponLevel,1);
  game.grant(game.spawnTarget('weapon'));
  assert.equal(game.weaponLevel,1);
  game.nextWave();
  assert.equal(rewardFor(game,'weapon').type,'plasma');
  game.grant(game.spawnTarget('weapon'));
  assert.equal(game.weaponLevel,2);
});

test('a damage pickup keeps its preview across the wave boundary without consuming a new weapon',()=>{
  const {game}=fresh();
  game.wave=4;game.weaponLevel=2;
  const pad=game.spawnTarget('weapon',0);
  game.damageEntity(pad,shot(pad.x,pad.z,1000));
  game.nextWave();
  game.advanceDrops(1.2);
  assert.equal(game.weaponLevel,2);
  assert.equal(game.damage,BALANCE.startDamage*1.02);
  assert.equal(rewardFor(game,'weapon').type,'rocket');
});

test('later waves close ranks and counterattack without increasing the mobile actor limit',()=>{
  assert.equal(TRACK.maxEnemies,360);
  assert.equal(waveConfig(3).spacing,1);
  assert.ok(waveConfig(8).spacing<.75);
  const {game}=fresh();
  game.wave=8;game.waveTime=12;
  const left=game.spawnEnemy(-1.9,-17),right=game.spawnEnemy(1.9,-17);
  game.holdHorde(.05);
  assert.ok(right.motionSpeed>left.motionSpeed);
  assert.ok(right.motionSpeed>right.speed);
  const boss=game.makeBoss(8,-22);
  game.spawnBoss(boss);game.holdHorde(.05);
  assert.ok(Math.abs(right.motionSpeed-right.speed)<1e-8);
});

test('collecting aggressively still faces a dense midgame at 30 and 60 Hz and can earn Nova',()=>{
  const runs=[30,60].map(hz=>collectorRun({seed:2,hz}));
  for(const run of runs){
    assert.ok(run.wave>=11&&run.wave<21,JSON.stringify(run));
    assert.ok(run.peak<=TRACK.maxEnemies);
    assert.ok(run.kills>=290&&run.denseSeconds>=100,JSON.stringify(run));
    assert.ok(run.unlocks.every((wave,i)=>wave>=WEAPONS[i+1].wave));
  }
  assert.ok(runs.some(r=>r.unlocks.length===LAST_WEAPON));
});

test('the entire road between consecutive bosses stays filled in all five worlds',()=>{
  const game=new Game({random:seeded(3)});
  game.start();
  game.squad=30;
  game.fireTimer=Infinity;
  for(let wave=1;wave<=15;wave++){
    while(game.journey)game.step(.05);
    const last=Math.ceil(wave/3)*3;
    game.hp=100;game.squad=30;game.hurtGrace=30;
    for(let frame=0;frame<370;frame++){
      game.step(.05);
      if(wave%3!==1&&frame<100){
        // Heavy enemies and runners must stay in the same moving formation.
        const speeds=game.enemies.filter(e=>e.wave===wave).map(e=>e.motionSpeed);
        assert.ok(speeds.length>=30);
        assert.ok(Math.max(...speeds)-Math.min(...speeds)<1e-6);
        if(frame===0)assert.ok(Math.abs(speeds[0]-waveConfig(wave-1).bossSpeed)<.01);
      }
      if(frame%10)continue;
      const convoy=(game.boss?[game.boss,...game.bossQueue]:game.bossQueue).filter(b=>b.wave<=last);
      assert.equal(convoy.length,last-wave+1);
      assert.ok(game.enemies.length<=TRACK.maxEnemies);
      for(let i=1;i<convoy.length;i++){
        const ahead=convoy[i-1],rear=convoy[i];
        const pack=game.enemies.filter(e=>e.wave===rear.wave);
        for(const lane of [-1,0,1]){
          const column=pack.filter(e=>Math.sign(e.x)===lane).sort((a,b)=>b.z-a.z);
          const line=[ahead,...column,rear];
          for(let j=1;j<line.length;j++){
            const gap=line[j-1].z-line[j].z;
            assert.ok(gap>=1.34&&gap<3.35,JSON.stringify({wave,lane,frame,gap}));
          }
        }
      }
    }
    const before=new Map(game.enemies.filter(e=>e.wave===wave+1).map(e=>[e,e.z]));
    game.damageEntity(game.boss,shot(0,game.boss.z,1e9));
    assert.equal(!!game.journey,wave%3===0);
    for(const [enemy,z] of before)assert.ok(game.enemies.includes(enemy)&&enemy.z===z);
  }
});

test('a piercing shot cannot cut holes in a queued formation through a live boss',()=>{
  const game=new Game();
  game.start();
  game.spawnBoss(game.bossQueue[0]);
  const next=game.enemies.filter(e=>e.wave===2).sort((a,b)=>b.z-a.z)[0];
  game.fireTimer=Infinity;
  game.bullets=[{...shot(next.x,next.z+1,500,3),speed:40}];
  game.step(.05);
  assert.equal(next.hp,next.maxHp);
});

test('the first twelve waves keep a hostile target in range without counting pickups or world crossings',()=>{
  for(const hz of [30,60]){
    const game=new Game({random:seeded(1)}),choose=createTacticalController();
    game.start();
    let at=0,streak=0,longest=0,empty=0,frames=0;
    while(game.mode==='playing'&&game.wave<=12&&game.time<420){
      if(game.time>=at){game.targetX=choose(game);at=game.time+.3;}
      if(!game.journey){
        assert.ok(game.enemies.every(e=>Math.abs(e.x)<=2.05),'both supply lanes stay clear');
        const edge=6-weaponProfile(game.equippedLevel()).range;
        const boss=game.boss||game.bossQueue[0];
        const available=boss.z+1.8>=edge||game.enemies.some(e=>e.z+e.radius>=edge);
        if(available)streak=0;
        else{empty++;longest=Math.max(longest,++streak);}
        frames++;
      }else streak=0;
      game.step(1/hz);
    }
    assert.ok(game.wave>=12);
    assert.ok(longest/hz<3.5,JSON.stringify({hz,longest}));
    assert.ok(empty/frames<.075,JSON.stringify({hz,empty,frames}));
  }
});
