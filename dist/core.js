import {makeJourney,JOURNEY,remainingRun,marchPace,travelDistanceAt} from './journey.js?v=0.36';
import {bossForWave} from './bosses.js?v=0.32';
import {TRACK,marchSpeed,worldGap,bossGap} from './track.js?v=0.29';
// At arrival the squad stands at z=7, with twenty metres of clear road ahead.
const hordeLimit=distance=>7-distance-20;
export const LANES={squad:-4.2,horde:0,weapon:4.2};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function formation(n){const cols=Math.min(5,Math.ceil(Math.sqrt(n*1.5)));return Array.from({length:n},(_,i)=>({x:(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*.62,z:Math.floor(i/cols)*.56}));}
// The same catalogue drives drops, previews, firing and manual selection.
export const WEAPONS=[
  {wave:1,name:'Штурмовые винтовки',label:'ВИНТОВКА',color:0xf9e6ba,
    profile:{kind:'rifle',cadence:1,power:1,speed:28,pierce:0,radius:0,range:24}},
  {wave:2,name:'Пулемёты',label:'ПУЛЕМЁТ',color:0xffcb70,
    profile:{kind:'machine',cadence:.7,power:1.1,speed:43,pierce:0,radius:0,range:30}},
  {wave:3,name:'Плазмомёты',label:'ПЛАЗМА',color:0x72efff,
    profile:{kind:'plasma',cadence:.9,power:1.2,speed:32,bossFactor:1.16,pierce:1,radius:.12,range:25}},
  {wave:5,name:'Ракетницы',label:'РАКЕТЫ',color:0xff925c,
    profile:{kind:'rocket',cadence:1.5,power:2.55,speed:32,pierce:0,radius:.12,range:28,
      splash:2.45,splashFactor:.25,splashTargets:3,bossFactor:1.2}},
  {wave:8,name:'Рельсотроны',label:'РЕЛЬСОТРОН',color:0x6dffc0,
    profile:{kind:'rail',cadence:.98,power:1.74,speed:62,pierce:2,falloff:.62,radius:.13,range:32,bossFactor:1.12}},
  {wave:11,name:'Тесла',label:'ТЕСЛА',color:0xd9a0ff,
    profile:{kind:'tesla',cadence:.88,power:1.66,speed:44,pierce:0,radius:.15,range:30,
      chain:2,chainRange:3.85,falloff:.56,bossFactor:1.1}},
  {wave:14,name:'Нова',label:'НОВА',color:0xffe969,
    profile:{kind:'nova',cadence:1.28,power:2.65,speed:39,pierce:0,radius:.19,range:31,
      splash:3.4,splashFactor:.21,splashTargets:5,bossFactor:1.08}}
];
export const LAST_WEAPON=WEAPONS.length-1;
export const weaponName=level=>WEAPONS[Math.min(level,LAST_WEAPON)].name;
export const weaponProfile=level=>WEAPONS[Math.min(level,LAST_WEAPON)].profile;
export const BALANCE={startDamage:3,startInterval:.8,minInterval:.36,bulletSpeed:28,maxSquad:30,firstBossDelay:18.5,bossDelay:16};
const impactColors={machine:'#ffba28',plasma:'#20e5ff',rocket:'#ff733c',rail:'#58ffac',tesla:'#cb8aff',nova:'#ffea57'};

// Rewards are determined at collection, so losing a soldier immediately restores recruitment.
export function rewardFor(game,kind){
  if(kind==='squad')return game.squad>=BALANCE.maxSquad
    ?{type:'reserve',label:'РЕЗЕРВ',value:'+1'}:{type:'squad',label:'БОЕЦ',value:'+1'};
  if(kind==='speed'){
    if(game.fireInterval<=BALANCE.minInterval)return {type:'power',label:'УРОН',value:'+3%'};
    const interval=Math.max(BALANCE.minInterval,game.fireInterval/1.08);
    return {type:'speed',label:'СКОРОСТЬ',value:'+'+Math.round((game.fireInterval/interval-1)*100)+'%',interval};
  }
  // Reserve the unlock on break, not when the model finishes its flight.
  const next=WEAPONS[game.weaponLevel+1];
  const waiting=game.lastWeaponWave===game.wave||game.weaponDrops.some(d=>d.reward&&d.reward!=='arsenal');
  if(next&&!waiting&&game.wave>=next.wave)return {type:next.profile.kind,label:next.label};
  const bonus=next?2:12;
  return {type:'arsenal',label:'УРОН +'+bonus+'%',bonus};
}
export function waveConfig(wave){
  const n=Math.max(0,wave-1),rate=1.05+Math.max(0,n-1)*.47;
  // Tighten the convoy from wave four without raising the live actor limit.
  const late=Math.max(0,wave-10),ramp=clamp((wave-3)/5,0,1);
  const bossHp=(140+170*n+n*(20*n+25*Math.min(6,n)))*(1+.06*late);
  return{
    hp:6*1.4**Math.min(n,3)*1.22**Math.max(0,n-3)*(1+.1*late)*(1+.12*ramp+.19*clamp((wave-7)/4,0,1)),
    interval:n===0?2.6:3/rate,batch:n===0?1:3,spacing:1-.32*ramp,
    speed:n===0?1.52:(1.48+n*.27)*(1+.065*ramp),
    bossHp,bossSpeed:.99+n*.125,rushCount:Math.min(7,3+n)
  };
}

export class Game{
  constructor({random=Math.random,onEvent=()=>{},enemyStyle="classic"}={}){this.enemyStyle=enemyStyle;this.random=random;this.onEvent=onEvent;this.id=0;this.mode='menu';this.reset();}
  reset(){Object.assign(this,{x:0,targetX:0,hp:100,squad:1,reserve:0,baseDamage:BALANCE.startDamage,powerBoosts:0,fireInterval:BALANCE.startInterval,time:0,travelTime:0,journey:null,marchDistance:0,marchSpeed:0,worldOffset:0,walkDistance:0,wave:1,waveTime:0,spawnTimer:3,rushTimer:8,fireTimer:.22,leftTimer:8,rightTimer:10,lastWeaponWave:0,arsenalBoosts:0,nextBossAt:BALANCE.firstBossDelay,lastBossAt:0,bosses:0,bossNumber:0,kills:0,score:0,shots:0,damageTaken:0,targetsBroken:0,targetsMissed:0,recruits:0,casualties:0,hurtGrace:0,speedBoosts:0,weaponLevel:0,equippedWeapon:0,hitFlash:0,enemies:[],bullets:[],targets:[],hazards:[],weaponDrops:[],bossQueue:[],boss:null});}
  emit(type,data={}){this.onEvent({type,...data});}
  start(){
    this.reset();this.mode='playing';
    this.supplySpeed=waveConfig(1).speed;
    this.bossQueue=[];for(let i=0;i<TRACK.bossCount;i++){const last=this.bossQueue.at(-1);this.bossQueue.push(this.makeBoss(i+1,last?last.z-bossGap(last.wave):TRACK.initialBossZ));}
    // Begin with three targets straight ahead, then draw the squad to each flank.
    const opening=[0,0,0,-1.6,0,0,1.6,0,0];
    opening.forEach((x,i)=>{
      const enemy=this.spawnEnemy(x,-12.5-i*4.9,'normal',1);
      enemy.entryZ=TRACK.initialBossZ;
    });
    for(let group=1;group<this.bossQueue.length;group++){
      const ahead=this.bossQueue[group-1],behind=this.bossQueue[group],c=waveConfig(behind.wave),rows=Math.min(18,1+Math.floor((TRACK.bossGap-9)/(c.speed*c.interval*.9)));
      for(let row=0;row<rows;row++)for(let lane=-1;lane<=1;lane++)this.spawnEnemy(lane*1.9,ahead.z-worldGap(ahead.wave)-4-row*(TRACK.bossGap-9)/(rows-1),group>=2&&row%9===0?'brute':'normal',behind.wave);
    }
    for(let z=-3,index=0;z>=TRACK.spawnZ;index++){this.spawnTarget('squad',z);z-=index===0?17:12+index*2;}
    this.rightSequence=0;
    for(let z=-4,index=0;z>=TRACK.spawnZ;index++){this.spawnTarget(this.nextRightKind(),z);z-=index===0?20:index===2?22:14+index*2;}
    this.emit('start');
  }
  pause(){if(this.mode==='playing'){this.mode='paused';this.emit('pause');}}
  resume(){if(this.mode==='paused'){this.mode='playing';this.emit('resume');}}
  equippedLevel(){return this.equippedWeapon;}
  selectWeapon(slot){if(!Number.isInteger(slot)||slot<0||slot>Math.min(LAST_WEAPON,this.weaponLevel))return false;if(slot!==this.equippedWeapon){this.equippedWeapon=slot;this.fireTimer=Math.max(this.fireTimer,.12);this.emit('weaponChanged',{text:weaponName(this.equippedLevel())});}return true;}
  cycleWeapon(){this.selectWeapon((this.equippedWeapon+1)%(Math.min(LAST_WEAPON,this.weaponLevel)+1));}
  spawnEnemy(x,z=TRACK.spawnZ,kind='normal',wave=this.wave){
    const config=waveConfig(wave),hp=config.hp*(kind==='brute'?2.8:kind==='runner'?.75:1);
    const e={id:++this.id,x:clamp(x,-2.05,2.05),z,hp,maxHp:hp,kind,wave,flowInterval:config.interval*config.spacing,radius:kind==='brute'?.62:.44,speed:config.speed*(kind==='runner'?1.7:kind==='brute'?.75:1),phase:this.random()*6.28,hit:0};
    this.enemies.push(e);return e;
  }
  targetHealth(kind){
    if(kind==='weapon'){
      if(this.weaponLevel===0)return 150;
      if(this.weaponLevel===1)return 400;
      return 425+200*(this.weaponLevel-2+this.arsenalBoosts);
    }
    // A developed squad has to commit several volleys. Missed upgrades do not raise this cost.
    if(kind==='squad')return 9+this.recruits*2+Math.floor(this.recruits**1.5)*.8
      +(this.wave-1)*10+Math.max(0,this.recruits-11)**2*1.7;
    return 12+this.speedBoosts*4+this.speedBoosts**1.5
      +(this.wave-1)*8+Math.max(0,this.speedBoosts-5)**2*9;
  }
  nextRightKind(){const index=this.rightSequence++;return index===3||index===6||index>=10&&index%2===0?'weapon':'speed';}
  spawnTarget(kind,z=TRACK.spawnZ){
    const hp=this.targetHealth(kind);
    const t={id:++this.id,kind,x:kind==='squad'?LANES.squad:LANES.weapon,z,hp,maxHp:hp,radius:1.28,hit:0,costLocked:z>=-34};this.targets.push(t);return t;
  }
  setEnemyStyle(style){
    this.enemyStyle=style;
    for(const boss of [...this.bossQueue,this.boss]){
      if(!boss)continue;
      const def=bossForWave(boss.wave,style);
      Object.assign(boss,{variant:def.id,name:def.name,voice:def.voice});
    }
  }
  makeBoss(wave,z){const variant=bossForWave(wave,this.enemyStyle),hp=waveConfig(wave).bossHp;return{id:++this.id,x:0,z,hp,maxHp:hp,wave,phase:this.random()*6.28,attack:2.7,radius:1.7,bossLike:true,variant:variant.id,name:variant.name,voice:variant.voice};}
  fillBossQueue(){const needed=TRACK.bossCount-(this.boss?1:0);while(this.bossQueue.length<needed){const last=this.bossQueue.at(-1),wave=last?last.wave+1:this.wave;this.bossQueue.push(this.makeBoss(wave,Math.min(TRACK.spawnZ-20,(last?.z??TRACK.spawnZ)-bossGap(last?.wave??this.wave-1))));}}
  advanceBossQueue(dt){
    let leader=this.boss;
    for(const b of this.bossQueue){b.phase+=dt;const line=leader?leader.z-bossGap(leader.wave):TRACK.bossEntryZ;
      const speed=leader?marchSpeed(b.z,waveConfig(b.wave).bossSpeed,line):Math.max(.05,(TRACK.bossEntryZ-b.z)/Math.max(dt,this.nextBossAt-this.time));
      b.z=Math.max(b.z,Math.min(line,b.z+speed*dt));leader=b;
    }
  }
  spawnWaveAtHorizon(){const behind=[...this.bossQueue,...(this.boss?[this.boss]:[])].filter(b=>b.z<=TRACK.spawnZ).sort((a,b)=>b.z-a.z)[0];return behind?.wave||this.bossQueue.at(-1)?.wave+1||this.wave;}
  spawnBoss(approaching=null){
    this.bossNumber=this.wave;
    const variant=bossForWave(this.wave,this.enemyStyle);
    this.boss=approaching||this.makeBoss(this.wave,TRACK.bossEntryZ);this.bossQueue=this.bossQueue.filter(b=>b.id!==this.boss.id&&b.wave>this.wave);this.lastBossAt=this.time;
    // Keep monsters already in front on the road; only the rear horde queues.
    for(const e of this.enemies)e.aheadOfBoss=e.z>this.boss.z;
    this.holdHorde(0);this.emit('boss',{number:this.wave,name:variant.name,voice:variant.voice});
  }
  holdHorde(dt){
    const bosses=[...(this.boss?[this.boss]:[]),...this.bossQueue];
    if(this.crowdSource!==this.enemies||this.crowdCount!==this.enemies.length){this.crowdSource=this.enemies;this.crowdCount=this.enemies.length;this.crowdLanes=[[],[],[]];for(const e of this.enemies)this.crowdLanes[e.x<-.5?0:e.x>.5?2:1].push(e);for(const lane of this.crowdLanes)lane.sort((a,b)=>b.z-a.z);}
    // Reserve the entire remaining sprint and a combat buffer, even for an early finish.
    // The following wave waits in its own world, without being moved backwards on boss death.
    const finalWave=Math.ceil(this.wave/3)*3, arrivalLine=hordeLimit(remainingRun(this.marchDistance));
    // Stagger the initial charge. Lead with the opposite flank on every wave.
    const lead=this.wave%2?0:2;
    const flank=clamp((this.wave-5)/4,0,1),surgeSpeed=2.25+4.4*flank;
    for(let i=0;i<this.crowdLanes.length;i++){
      const lane=this.crowdLanes[i];
      const peak=3+Math.abs(i-lead)*1.6;
      // A second rush rolls back from the opposite flank before the boss arrives.
      const first=1-Math.abs(this.waveTime-peak)/3;
      const second=1-Math.abs(this.waveTime-(15-peak))/3;
      const push=this.wave>=3&&!this.boss?Math.max(0,first,flank*second):0;
      let line=Infinity,barrierIndex=-1;
      for(const e of lane){
        while(barrierIndex+1<bosses.length&&bosses[barrierIndex+1].z>=e.z)barrierIndex++;
        const barrier=bosses[barrierIndex];
        const bossLine=barrier?barrier.z-3.1-(e.wave>barrier.wave?worldGap(barrier.wave):0):Infinity;
        const limit=Math.min(line,bossLine,e.wave>finalWave?arrivalLine:Infinity);
        // Ease in after the distant approach and back out before contact.
        // The extra speed never overrides the leader / boss spacing above.
        const surge=push&&e.z>-33&&e.z<1
          ?push*clamp((1-e.z)/6,0,1)*clamp((e.z+33)/7,0,1):0;
        const before=e.z,intended=e.z+dt*marchSpeed(e.z,e.speed+surgeSpeed*surge,e.entryZ??-33);
        e.z=Math.max(before,Math.min(intended,limit));
        e.motionSpeed=dt>0?(e.z-before)/dt:0;
        e.walkTime=(e.walkTime??e.phase*.18)+Math.min(e.z-before,dt*(2.7+.9*surge))*1.1;
        e.blocked=e.z<intended-.001;
        line=e.z-Math.max(e.kind==='brute'?1.9:1.35,e.speed*e.flowInterval*.9);
      }
    }
  }
  hurt(n,losses=0){
    if(this.mode!=='playing')return;
    this.hp=Math.max(0,this.hp-n);this.damageTaken+=n;this.hitFlash=1;
    const replaced=Math.min(this.reserve,losses),lost=Math.min(this.squad,losses-replaced);
    this.reserve-=replaced;this.squad-=lost;this.casualties+=lost+replaced;
    this.emit('hurt',{amount:n,lost,replaced,reserve:this.reserve});
    if(this.hp<=0||this.squad<=0)this.finish();
  }
  finish(){if(this.mode!=='playing')return;this.mode='lost';this.bullets=[];this.emit('finish');}
  grant(t){
    if(t.dead)return;
    const reward=t.reward?t:rewardFor(this,t.kind);
    t.dead=true;this.targetsBroken++;this.score+=t.kind==='weapon'?250:35;
    let text,gained=false;
    if(t.kind==='squad'){
      this.recruits++;
      if(reward.type==='reserve'){
        this.reserve++;
        text=`+1 в резерв · в залпе ${this.squad+this.reserve}`;
      }else{
        this.squad++;gained=true;text='+1 боец';
      }
    }else if(t.kind==='speed'){
      this.speedBoosts++;
      if(reward.type==='power'){
        this.powerBoosts++;
        text=`+3% к базовому урону · всего +${this.powerBoosts*3}%`;
      }else{
        this.fireInterval=reward.interval;
        text=reward.value+' скорострельности';
      }
    }else{
      if(reward.bonus){
        const {bonus}=reward;
        this.baseDamage*=1+bonus/100;
        text='+'+bonus+'% урона всему арсеналу';
        if(bonus===12)this.arsenalBoosts++;
        else{
          const next=WEAPONS[this.weaponLevel+1];
          if(next&&(next.wave>this.wave||this.lastWeaponWave===this.wave))text='+'+bonus+'% урона · '+next.label+' с волны '+Math.max(this.wave+1,next.wave);
        }
      }else{
        this.weaponLevel++;
        this.lastWeaponWave=this.wave;
        this.baseDamage*=this.weaponLevel===1?1.15:this.weaponLevel<=3?1.12:1.05;
        this.equippedWeapon=this.weaponLevel;
        text=weaponName(this.weaponLevel)+' · оружие получено';
      }
    }
    this.emit('pickup',{text,x:t.x,z:t.z,kind:t.kind,squad:this.squad,gained});
  }
  get damage(){return this.baseDamage*(1+this.powerBoosts*.03);}
  // Secondary hits affect living enemies only. They cannot trigger another chain or blast.
  spreadHit(target,bullet){
    const chain=bullet.chain||0,radius=chain?bullet.chainRange:bullet.splash;
    if(!radius)return;
    const excluded=bullet.hitIds;
    if(!chain)this.emit('blast',{x:target.x,z:target.z,radius,kind:bullet.kind});
    let source=target;
    const limit=chain||bullet.splashTargets;
    for(let i=0;i<limit;i++){
      let nearest=null,best=radius*radius;
      for(const enemy of this.enemies){
        const dz=enemy.z-source.z;
        if(Math.abs(dz)>radius||enemy.dead||enemy.wave>this.wave||excluded.has(enemy.id))continue;
        const dx=enemy.x-source.x,dist=dx*dx+dz*dz;
        if(dist<best){nearest=enemy;best=dist;}
      }
      if(!nearest)break;
      if(chain)this.emit('arc',{x:source.x,z:source.z,toX:nearest.x,toZ:nearest.z});
      const factor=chain?bullet.falloff**(i+1):bullet.splashFactor;
      this.damageEntity(nearest,{kind:bullet.kind,damage:bullet.damage*factor,remaining:1,hitIds:excluded,x:nearest.x});
      if(chain)source=nearest;
    }
  }
  damageEntity(target,bullet){
    if(target.dead||this.journey)return;
    let defeatedWave=0;
    const isTarget=['squad','speed','weapon'].includes(target.kind);
    if(isTarget)target.costLocked=true;
    if(target.bossLike&&target!==this.boss&&target.wave===this.wave)this.spawnBoss(target);
    const damage=target.bossLike?bullet.damage*(bullet.bossFactor??1):bullet.damage;
    target.hp-=damage;target.hit=isTarget?.18:.12;bullet.hitIds.add(target.id);bullet.remaining--;
    const color=impactColors[bullet.kind]||(target===this.boss?'#f9a2c6':target.kind==='weapon'?'#ffcf78':target.kind==='speed'?'#d5fa58':target.kind==='squad'?'#9aece1':'#a2ed66');
    this.emit('impact',{x:bullet.x,z:target.z,color,size:.5});
    if(isTarget){
      bullet.remaining=0;
      if(target.hp<=0){
        const reward=rewardFor(this,target.kind);
        this.emit('targetBroken',{id:target.id,x:target.x,z:target.z,kind:target.kind,hp:0,maxHp:target.maxHp,reward});
        if(target.kind==='weapon'){
          target.dead=true;
          const {type,bonus}=reward;
          this.weaponDrops.push({id:++this.id,kind:'weapon',reward:type,bonus,x:target.x,z:target.z,age:0});
          this.emit('weaponDrop',{x:target.x,z:target.z});
        }else this.grant(target);
      }
    }else if(target.hp<=0){
      target.dead=true;this.emit('kill',{id:target.id,x:target.x,z:target.z,kind:target===this.boss?'boss':target.kind,voice:target.voice,wave:target.wave});
      if(target===this.boss){
        defeatedWave=this.wave;
        this.boss=null;
        this.bosses++;
        this.score+=1000;
        this.hp=Math.min(100,this.hp+8);
        this.hazards=[];
      }
      else{this.kills++;this.score+=target.kind==='brute'?70:20;}
    }
    if(!isTarget&&(bullet.splash||bullet.chain))this.spreadHit(target,bullet);
    if(bullet.remaining>0&&bullet.falloff)bullet.damage*=bullet.falloff;
    // Finish this hit (including splash) before handing the frame to the run.
    if(defeatedWave){
      this.nextWave();
      this.fillBossQueue();
      const finalBoss=defeatedWave%3===0;
      this.emit('bossDefeated',{number:defeatedWave,wave:this.wave,finalBoss});
      if(finalBoss)this.startJourney(defeatedWave);
    }
  }
  nextWave(){this.wave++;this.waveTime=0;this.rushTimer=5;this.spawnTimer=Math.min(this.spawnTimer,.6);this.nextBossAt=this.time+BALANCE.bossDelay;}
  startJourney(completed){
    this.journey=makeJourney(completed,this.marchDistance,this.worldOffset,this.marchSpeed);
    const clearUntil=hordeLimit(this.journey.distance);
    // Only the defeated boss's remaining escort falls. No bonus kills or score.
    this.enemies=this.enemies.filter(e=>{
      if(e.dead)return false;
      if(e.z<=clearUntil)return true;
      e.dead=true;
      this.emit('routed',{id:e.id,x:e.x,z:e.z,kind:e.kind,wave:e.wave});
      return false;
    });
    this.targets=this.targets.filter(t=>!t.dead);
    this.bullets=[];
    this.hitFlash=0;
    this.emit('journeyStart',{wave:this.wave});
  }
  advanceDrops(dt){
    if(!this.weaponDrops.length)return;
    for(const drop of this.weaponDrops){
      drop.age+=dt;
      if(drop.age>=1.15)this.grant(drop);
    }
    this.weaponDrops=this.weaponDrops.filter(d=>!d.dead);
  }
  advanceMarch(dt){const target=marchPace(this.wave)*Math.min(1,Math.max(0,(JOURNEY.marchLimit-this.marchDistance)/12));this.marchSpeed+=clamp(target-this.marchSpeed,-dt*.5,dt*.5);const distance=Math.min(this.marchSpeed*dt,JOURNEY.marchLimit-this.marchDistance);this.marchDistance+=distance;this.walkDistance+=distance;}
  arrive(){const completed=this.journey;for(const list of [this.enemies,this.targets,this.bossQueue,this.weaponDrops])for(const entity of list)entity.z+=completed.distance;const total=completed.fromDistance+completed.distance;completed.rebase=Math.floor((total+1e-8)/7)*7;this.worldOffset=total-completed.rebase;this.marchDistance=0;this.marchSpeed=completed.fromSpeed;this.journey=null;this.emit('journeyEnd',{wave:this.wave,id:completed.id,distance:completed.distance,rebase:completed.rebase});}
  step(dt){
    if(this.mode!=='playing')return;
    dt=clamp(dt,0,.05);if(this.journey){const step=Math.min(dt,this.journey.duration-this.journey.elapsed);const before=travelDistanceAt(this.journey,this.journey.elapsed);this.journey.elapsed+=step;this.walkDistance+=travelDistanceAt(this.journey,this.journey.elapsed)-before;this.travelTime+=step;this.advanceDrops(step);const crossing=7-JOURNEY.boundary-this.journey.march;if(!this.journey.crossed&&travelDistanceAt(this.journey,this.journey.elapsed)>=crossing){this.journey.crossed=true;this.emit('journeyCross',{wave:this.wave,x:0,z:7-travelDistanceAt(this.journey,this.journey.elapsed)});}if(this.journey.elapsed>=this.journey.duration-1e-8){this.arrive();}return;}this.advanceMarch(dt);this.time+=dt;this.waveTime+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt*3);this.hurtGrace=Math.max(0,this.hurtGrace-dt);
    this.x=clamp(this.targetX,-4.8,4.8);
    if(this.wave>=2&&!this.boss){this.rushTimer-=dt;if(this.rushTimer<=0){const config=waveConfig(this.wave),side=this.random()<.5?-1:1,wave=this.spawnWaveAtHorizon();this.rushTimer=Math.max(6.5,11-this.wave*.5);for(let i=0;i<config.rushCount&&this.enemies.length<TRACK.maxEnemies;i++){const e=this.spawnEnemy(i<2?side*1.98:(i%3-1)*1.85,TRACK.spawnZ-Math.floor(i/3)*1.5,i===0&&this.wave>=3?'runner':'normal',wave);e.speed*=1.15;}this.emit('rush');}}
    this.spawnTimer-=dt;
    if(this.spawnTimer<=0){
      const wave=this.bossQueue.length?this.spawnWaveAtHorizon():this.wave,config=waveConfig(wave);this.spawnTimer=config.interval*(1-Math.min(.2,this.waveTime/220))*(this.boss?1.15:1);
      const count=config.batch;
      if(this.enemies.filter(e=>e.wave===wave).length<Math.min(72,3+wave*6))for(let i=0;i<count&&this.enemies.length<TRACK.maxEnemies;i++){
        const x=wave===1?0:(count===1?0:(i/(count-1)-.5)*3.9)+(this.random()-.5)*.2;
        const kind=wave>=2&&this.random()<.12?'brute':wave>=3&&this.random()<.18?'runner':'normal';
        this.spawnEnemy(x,TRACK.spawnZ-this.random()*3,kind,wave);
      }
    }
    this.leftTimer-=dt;this.rightTimer-=dt;
    const tailZ=kind=>Math.min(Infinity,...this.targets.filter(t=>kind==='squad'?t.kind==='squad':t.kind!=='squad').map(t=>t.z));
    if(this.leftTimer<=0&&tailZ('squad')>=TRACK.spawnZ+20){this.leftTimer=8;this.spawnTarget('squad');}
    if(this.rightTimer<=0&&tailZ('right')>=TRACK.spawnZ+26){
      this.rightTimer=10;this.spawnTarget(this.nextRightKind());
    }
    this.advanceBossQueue(dt);
    if(!this.boss&&this.time>=this.nextBossAt)this.spawnBoss(this.bossQueue[0]);
    this.fireTimer-=dt;
    if(this.fireTimer<=0){
      const profile=weaponProfile(this.equippedLevel());
      // Carry fractional frames so a lower frame rate doesn't slow down the squad.
      this.fireTimer+=this.fireInterval*profile.cadence;
      // Pool reserve fire into the active volley, keeping the visible formation bounded.
      const spots=formation(this.squad);
      const damage=this.damage*profile.power*(this.squad+this.reserve)/spots.length;
      for(const p of spots){this.bullets.push({id:++this.id,x:this.x+p.x,z:6+p.z,travel:0,damage,remaining:1+profile.pierce,hitIds:new Set(),...profile});this.shots++;}
      this.emit('shoot',{kind:profile.kind});
    }
    if(this.boss){const b=this.boss;b.phase+=dt;b.z+=dt*waveConfig(this.wave).bossSpeed;b.x=Math.sin(b.phase*.55)*.2;b.hit=Math.max(0,(b.hit||0)-dt);b.attack-=dt;
      if(b.z>5.5){this.hurt(100,this.squad+this.reserve);return;}
      if(b.attack<=0){b.attack=this.wave===1?4.6:Math.max(2.2,3.8-this.wave*.2);const delay=this.wave===1?1.6:Math.max(1.05,1.55-this.wave*.07);this.hazards.push({id:++this.id,x:this.x,sourceX:b.x,sourceY:bossForWave(this.wave).height*.58,sourceZ:b.z,bossId:b.id,age:0,fired:false,delay});this.emit('warning',{voice:b.voice,delay});}
    }
    this.holdHorde(dt);
    for(const e of this.enemies){
      if(!e.blocked)e.phase+=dt*e.speed*5;e.hit=Math.max(0,e.hit-dt);
      if(e.z>7.5&&!e.dead){e.dead=true;if(this.hurtGrace<=0){this.hurt(e.kind==='brute'?20:e.kind==='runner'?14:10,e.kind==='brute'?2:1);this.hurtGrace=.85;}this.emit('impact',{x:e.x,z:e.z,color:'#ff5e4d',size:1});}
    }
    const desiredSupplySpeed=Math.min(3.2,waveConfig(this.wave).speed);this.supplySpeed+=clamp(desiredSupplySpeed-this.supplySpeed,-dt*.16,dt*.16);
    for(const t of this.targets){t.z+=dt*this.supplySpeed;if(!t.costLocked&&t.z>=-34){t.hp=t.maxHp=this.targetHealth(t.kind);t.costLocked=true;}t.hit=Math.max(0,t.hit-dt);if(t.z>9){t.dead=true;this.targetsMissed++;}}
    // Front targets absorb shots before anything behind them, including the boss.
    let shotNear=-Infinity,shotFar=Infinity;for(const b of this.bullets){shotNear=Math.max(shotNear,b.z+2);shotFar=Math.min(shotFar,b.z-Math.min(dt*(b.speed||BALANCE.bulletSpeed),Math.max(0,(b.range||Infinity)-(b.travel||0)))-2);}
    const objects=[...this.enemies,...this.targets,...this.bossQueue,...(this.boss?[this.boss]:[])].filter(o=>!o.dead&&o.z>=shotFar&&o.z<=shotNear).sort((a,b)=>b.z-a.z);
    for(const bullet of this.bullets){
      const oldZ=bullet.z,travel=Math.min(dt*(bullet.speed||BALANCE.bulletSpeed),Math.max(0,(bullet.range||Infinity)-(bullet.travel||0)));bullet.z-=travel;bullet.travel=(bullet.travel||0)+travel;
      for(const o of objects){
        if(bullet.remaining<=0)break;
        if(o.dead||bullet.hitIds.has(o.id)||Math.abs(bullet.x-o.x)>o.radius+(bullet.radius||0))continue;
        const depth=o.bossLike?1.8:['squad','speed','weapon'].includes(o.kind)?.8:o.radius;
        if(o.z+depth>=bullet.z&&o.z-depth<=oldZ){
          this.damageEntity(o,bullet);
          if(this.journey)return;
        }
      }
    }
    this.advanceDrops(dt);
    for(const h of this.hazards){h.age+=dt;if(h.age>(h.delay||1.6)&&!h.fired){h.fired=true;this.emit('slam',{x:h.x,z:7});if(Math.abs(this.x-h.x)<1.8)this.hurt(20,Math.max(1,Math.ceil(this.squad*.18)));}}
    if(this.enemies.some(e=>e.dead))this.enemies=this.enemies.filter(e=>!e.dead);this.targets=this.targets.filter(t=>!t.dead);this.hazards=this.hazards.filter(h=>h.age<(h.delay||1.6)+.4);this.bullets=this.bullets.filter(b=>b.remaining>0&&b.z>-56&&b.travel<(b.range||Infinity));
  }
}
