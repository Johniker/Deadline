import {makeJourney,JOURNEY,remainingRun,marchPace,travelDistanceAt} from './journey.js?v=0.44';
import {bossForWave} from './bosses.js?v=0.39';
import {TRACK,marchSpeed,worldGap,bossGap} from './track.js?v=0.29';
// At arrival the squad stands at z=7, with twenty metres of clear road ahead.
const hordeLimit=distance=>7-distance-20;
export const LANES={squad:-4.2,horde:0,weapon:4.2};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function formation(n){const cols=Math.min(5,Math.ceil(Math.sqrt(n*1.5)));return Array.from({length:n},(_,i)=>({x:(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*.62,z:Math.floor(i/cols)*.56}));}
// The same catalogue drives drops, previews, firing and manual selection.
export const WEAPONS=[
  {wave:1,name:'Штурмовые винтовки',label:'ВИНТОВКА',color:0xf9e6ba,
    profile:{kind:'rifle',pulses:2,cadence:1,power:1,speed:28,pierce:0,radius:0,range:24}},
  {wave:2,name:'Пулемёты',label:'ПУЛЕМЁТ',color:0xffcb70,
    profile:{kind:'machine',pulses:3,cadence:.7,power:1.1,speed:43,pierce:0,radius:0,range:30}},
  {wave:3,name:'Плазмомёты',label:'ПЛАЗМА',color:0x72efff,
    profile:{kind:'plasma',groups:3,cadence:.9,power:1.2,speed:32,bossFactor:1.16,pierce:1,radius:.12,range:25}},
  {wave:5,name:'Ракетницы',label:'РАКЕТЫ',color:0xff925c,
    profile:{kind:'rocket',groups:5,cadence:1.5,power:2.55,speed:32,pierce:0,radius:.12,range:28,
      splash:2.45,splashFactor:.25,splashTargets:3,bossFactor:1.2}},
  {wave:8,name:'Рельсотроны',label:'РЕЛЬСОТРОН',color:0x6dffc0,
    profile:{kind:'rail',groups:3,cadence:.98,power:1.74,speed:62,pierce:2,falloff:.62,radius:.13,range:32,bossFactor:1.12}},
  {wave:11,name:'Тесла',label:'ТЕСЛА',color:0xd9a0ff,
    profile:{kind:'tesla',groups:3,cadence:.88,power:1.66,speed:44,pierce:0,radius:.15,range:30,
      chain:2,chainRange:3.85,falloff:.56,bossFactor:1.3}},
  {wave:14,name:'Нова',label:'НОВА',color:0xffe969,
    profile:{kind:'nova',groups:4,cadence:1.28,power:2.65,speed:39,pierce:0,radius:.19,range:31,
      splash:3.4,splashFactor:.21,splashTargets:5,bossFactor:1.08}}
];
export const LAST_WEAPON=WEAPONS.length-1;
export const weaponName=level=>WEAPONS[Math.min(level,LAST_WEAPON)].name;
export const weaponProfile=level=>WEAPONS[Math.min(level,LAST_WEAPON)].profile;
// Pulses divide each gunner’s damage. Groups divide the formation instead,
// keeping the full cycle as the basis for attack power and upgrade pricing.
export const pulseInterval=(interval,profile)=>interval*profile.cadence/(profile.groups||profile.pulses||1);
export const DROP_TIME=.72;
const PACK_GAP=6,PACK_PERIOD=63;
const CROWD_INTERVAL=.72;
// The normal road between two bosses is filled end to end. Only every
// third pair reserves extra ground for the squad's crossing.
const BOSS_CLEARANCE=3.1,FRONT_OFFSET=TRACK.bossGap-BOSS_CLEARANCE;
const columnOf=x=>x<-.5?0:x>.5?2:1;
export const BALANCE={startDamage:3,startInterval:.8,minInterval:.36,bulletSpeed:28,maxSquad:30,firstBossDelay:18.5,bossDelay:16};
const impactColors={machine:'#ffba28',plasma:'#20e5ff',rocket:'#ff733c',rail:'#58ffac',tesla:'#cb8aff',nova:'#ffea57'};

// Promote the closest row first, from its centre outwards. A second pass
// gives each soldier another stripe. Losing ranks reverses the same order.
const promotionOrder=Array.from({length:BALANCE.maxSquad},(_,n)=>
  BALANCE.maxSquad-5-5*Math.floor(n/5)+[2,1,3,0,4][n%5]);
const promotionPosition=promotionOrder.map((_,slot)=>promotionOrder.indexOf(slot));
export function veteranRank(slot,promotions){
  if(!promotions||slot<0||slot>=BALANCE.maxSquad)return 0;
  return Math.floor(promotions/BALANCE.maxSquad)+Number(promotionPosition[slot]<promotions%BALANCE.maxSquad);
}

// Rewards are determined at collection, so losing a soldier immediately restores recruitment.
export function rewardFor(game,kind){
  if(kind==='squad')return game.squad>=BALANCE.maxSquad
    ?{type:'veteran',label:'ВЕТЕРАН',value:'+1'}:{type:'squad',label:'БОЕЦ',value:'+1'};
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
  // Ease the speed ramp as the convoy approaches its maximum density.
  // Boss health and approach speed still increase on every wave.
  const late=Math.max(0,wave-10),ramp=clamp((wave-3)/5,0,1);
  const bossHp=(140+170*n+n*(20*n+25*Math.min(6,n)))*(1+.04*late);
  return{
    hp:6*(wave===1?1:.86)*1.4**Math.min(n,3)*1.22**Math.max(0,n-3)*(1+.1*late)*(1+.12*ramp+.19*clamp((wave-7)/4,0,1)),
    interval:n===0?2.6:3/rate,batch:n===0?1:3,spacing:1-.32*ramp,
    speed:n===0?1.52:(1.48+n*.27)*(1+.065*ramp),
    bossHp,bossSpeed:.99+n*.125-.06*clamp(n-8,0,4),rushCount:Math.min(7,3+n)
  };
}

export class Game{
  constructor({random=Math.random,onEvent=()=>{},enemyStyle="classic"}={}){this.enemyStyle=enemyStyle;this.random=random;this.onEvent=onEvent;this.id=0;this.mode='menu';this.reset();}
  reset(){Object.assign(this,{x:0,targetX:0,hp:100,squad:1,promotions:0,baseDamage:BALANCE.startDamage,powerBoosts:0,fireInterval:BALANCE.startInterval,time:0,travelTime:0,journey:null,marchDistance:0,marchSpeed:0,worldOffset:0,walkDistance:0,wave:1,waveTime:0,spawnTimer:3,rushTimer:8,fireTimer:.22,fireGroup:0,leftTimer:8,rightTimer:10,lastWeaponWave:0,arsenalBoosts:0,nextBossAt:BALANCE.firstBossDelay,lastBossAt:0,bosses:0,bossNumber:0,kills:0,score:0,shots:0,damageTaken:0,targetsBroken:0,targetsMissed:0,recruits:0,casualties:0,hurtGrace:0,speedBoosts:0,weaponLevel:0,equippedWeapon:0,hitFlash:0,enemies:[],bullets:[],targets:[],hazards:[],weaponDrops:[],bossQueue:[],boss:null});}
  get veterans(){return Math.min(this.promotions,BALANCE.maxSquad);}
  get firepower(){return this.squad+this.promotions;}
  emit(type,data={}){this.onEvent({type,...data});}
  start(){
    this.reset();this.mode='playing';
    this.supplySpeed=waveConfig(1).speed;
    this.lastRecruit=-Infinity;this.recruitChain=0;
    this.bossQueue=[];for(let i=0;i<TRACK.bossCount;i++){const last=this.bossQueue.at(-1);this.bossQueue.push(this.makeBoss(i+1,last?last.z-bossGap(last.wave):TRACK.initialBossZ));}
    // The opening narrows to a single file near the player.
    const opening=[0,0,0,-1.6,0,0,0,.98,0,0,0,0];
    opening.forEach((x,i)=>{
      const enemy=this.spawnEnemy(x,-12.5-i*3.74,'normal',1);
      enemy.entryZ=TRACK.initialBossZ;
    });
    const pairs=[[1.75,-29],[-1.75,-41],[1.8,-20.05],[-1.8,-25],[1.8,-31],[-1.8,-37],[1.8,-43]];
    for(const [x,z] of pairs)this.spawnEnemy(x,z).entryZ=TRACK.initialBossZ;
    for(let i=1;i<this.bossQueue.length;i++)this.formRanks(this.bossQueue[i]);
    // Three separate recruits, then a breather. Leave room to learn the first lane.
    for(const z of [-3,-9,-15])this.spawnTarget('squad',z);
    for(let z=-48;z>=TRACK.spawnZ;z-=PACK_PERIOD)this.recruitPack(z);
    this.rightSequence=0;
    for(let z=-4,index=0;z>=TRACK.spawnZ;index++){this.spawnTarget(this.nextRightKind(),z);z-=index===0?20:index===2?23:14+index*2;}
    this.emit('start');
  }
  pause(){if(this.mode==='playing'){this.mode='paused';this.emit('pause');}}
  resume(){if(this.mode==='paused'){this.mode='playing';this.emit('resume');}}
  equippedLevel(){return this.equippedWeapon;}
  selectWeapon(slot){if(!Number.isInteger(slot)||slot<0||slot>Math.min(LAST_WEAPON,this.weaponLevel))return false;if(slot!==this.equippedWeapon){this.equippedWeapon=slot;this.fireGroup=0;this.fireTimer=Math.max(this.fireTimer,.12);this.emit('weaponChanged',{text:weaponName(this.equippedLevel())});}return true;}
  cycleWeapon(){this.selectWeapon((this.equippedWeapon+1)%(Math.min(LAST_WEAPON,this.weaponLevel)+1));}
  spawnEnemy(x,z=TRACK.spawnZ,kind='normal',wave=this.wave){
    const config=waveConfig(wave),hp=config.hp*(kind==='brute'?2.8:kind==='runner'?.75:1);
    const e={id:++this.id,x:clamp(x,-2.05,2.05),z,hp,maxHp:hp,kind,wave,flowInterval:config.interval*config.spacing*(wave===1?1:wave<=4?.48:CROWD_INTERVAL),radius:kind==='brute'?.62:.44,speed:config.speed*(kind==='runner'?1.7:kind==='brute'?.75:1),phase:this.random()*6.28,hit:0};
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
  recruitPack(z){
    for(let i=0;i<3;i++)this.spawnTarget('squad',z-i*PACK_GAP);
  }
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
  formRanks(boss){
    const wave=boss.wave,rows=Math.min(25,10+wave+Math.floor(wave/4)+(wave>=4?1:0));
    // Each living row belongs to the boss immediately behind it. The
    // distance is measured from that boss, even while queued or travelling.
    boss.ranked=true;
    for(let row=0;row<rows;row++){
      const offset=FRONT_OFFSET-row*(FRONT_OFFSET-BOSS_CLEARANCE)/(rows-1);
      for(let lane=-1;lane<=1&&this.enemies.length<TRACK.maxEnemies;lane++){
        const heavy=wave>=3&&(wave<=4?row%9===0:this.random()<.12);
        const kind=heavy?'brute':wave>=5&&this.random()<.18?'runner':'normal';
        const e=this.spawnEnemy(lane*1.9,boss.z+offset,kind,wave);
        e.rankOffset=offset;
        // Share the damage budget among the denser three-abreast ranks.
        e.maxHp*=wave<4?.84:.82;
        e.hp=e.maxHp;
      }
    }
  }
  fillBossQueue(){
    const needed=TRACK.bossCount-(this.boss?1:0);
    while(this.bossQueue.length<needed){
      const last=this.bossQueue.at(-1),wave=last?last.wave+1:this.wave;
      const rear=this.makeBoss(wave,Math.min(TRACK.spawnZ-TRACK.bossGap,(last?.z??TRACK.spawnZ)-bossGap(wave-1)));
      this.bossQueue.push(rear);
      if(last?.ranked)this.formRanks(rear);
    }
  }
  advanceBossQueue(dt){
    let leader=this.boss;
    const nextWorld=Math.ceil(this.wave/3)*3+1;
    const waitingLine=hordeLimit(remainingRun(this.marchDistance))-FRONT_OFFSET;
    for(const b of this.bossQueue){
      b.phase+=dt;
      let line=leader?leader.z-bossGap(leader.wave):TRACK.bossEntryZ;
      if(b.wave===nextWorld)line=Math.min(line,waitingLine);
      // A new group closes up beyond the horizon, then matches its leader.
      let speed;
      if(leader)speed=Math.min(36,6+(line-b.z)*.95);
      else {
        const approach=(line-b.z)/Math.max(dt,this.nextBossAt-this.time);
        // Hand off the previous boss's pace to the whole formation over two seconds.
        if(this.wave%3!==1&&b.ranked&&this.waveTime<2){
          const u=this.waveTime/2,prior=waveConfig(this.wave-1).bossSpeed;
          speed=prior+(approach-prior)*u*u*(3-2*u);
        }else speed=Math.max(.05,approach);
      }
      b.z=Math.max(b.z,Math.min(line,b.z+speed*dt));leader=b;
    }
  }
  spawnBoss(approaching=null){
    this.bossNumber=this.wave;
    const variant=bossForWave(this.wave,this.enemyStyle);
    this.boss=approaching||this.makeBoss(this.wave,TRACK.bossEntryZ);this.bossQueue=this.bossQueue.filter(b=>b.id!==this.boss.id&&b.wave>this.wave);this.lastBossAt=this.time;
    // Keep monsters already in front on the road; only the rear horde queues.
    for(const e of this.enemies){
      e.aheadOfBoss=e.z>this.boss.z;
    }
    this.holdHorde(0);this.emit('boss',{number:this.wave,name:variant.name,voice:variant.voice});
  }
  holdHorde(dt){
    const bosses=[...(this.boss?[this.boss]:[]),...this.bossQueue];
    if(this.crowdSource!==this.enemies||this.crowdCount!==this.enemies.length){
      this.crowdSource=this.enemies;this.crowdCount=this.enemies.length;
      this.crowdLanes=[[],[],[]];
      for(const e of this.enemies)this.crowdLanes[columnOf(e.x)].push(e);
      for(const lane of this.crowdLanes)lane.sort((a,b)=>b.z-a.z);
    }
    // Reserve the entire remaining sprint and a combat buffer, even for an early finish.
    // The following wave waits in its own world, without being moved backwards on boss death.
    const finalWave=Math.ceil(this.wave/3)*3, arrivalLine=hordeLimit(remainingRun(this.marchDistance));
    // Stagger loose enemies in the center columns. Ranked groups below
    // use their boss as the reference instead of independent movement.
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
        const anchor=bosses[e.wave-this.wave];
        if(e.rankOffset&&anchor){
          if(!dt){line=e.z-1.35;continue;}
          const before=e.z;
          const target=anchor.z+e.rankOffset;
          e.z=Math.max(before,e.wave>finalWave?Math.min(target,arrivalLine):target);
          e.motionSpeed=(e.z-before)/dt;
          e.walkTime=(e.walkTime??e.phase*.18)+Math.min(e.z-before,dt*3.6)*1.1;
          e.blocked=e.motionSpeed<=.01;
          line=e.z-1.35;
          continue;
        }
        while(barrierIndex+1<bosses.length&&bosses[barrierIndex+1].z>=e.z)barrierIndex++;
        const barrier=bosses[barrierIndex];
        const bossLine=barrier?barrier.z-BOSS_CLEARANCE-(e.wave>barrier.wave?worldGap(barrier.wave):0):Infinity;
        const limit=Math.min(line,bossLine,e.wave>finalWave?arrivalLine:Infinity);
        // Ease in after the distant approach and back out before contact.
        // The extra speed never overrides the leader / boss spacing above.
        const surge=!e.rankOffset&&!e.entryZ&&push&&e.z>-33&&e.z<1
          ?push*clamp((1-e.z)/6,0,1)*clamp((e.z+33)/7,0,1):0;
        const before=e.z;
        const speed=e.rankOffset?(e.releasedSpeed??e.speed):marchSpeed(e.z,e.speed+surgeSpeed*surge,e.entryZ??-33);
        const intended=e.entryZ&&bosses[0]&&this.wave===1?Math.max(bosses[0].z+2.9,e.z+dt*speed):e.z+dt*speed;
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
    const demoted=Math.min(this.promotions,losses),lost=Math.min(this.squad,losses-demoted);
    this.promotions-=demoted;this.squad-=lost;this.casualties+=lost;
    this.emit('hurt',{amount:n,lost,demoted,veterans:this.veterans});
    if(this.hp<=0||this.squad<=0)this.finish();
  }
  finish(){if(this.mode!=='playing')return;this.mode='lost';this.bullets=[];this.emit('finish');}
  grant(t){
    if(t.dead)return;
    const reward=t.reward?t:rewardFor(this,t.kind);
    t.dead=true;this.targetsBroken++;this.score+=t.kind==='weapon'?250:35;
    let text,gained=false,promotion=null;
    if(t.kind==='squad'){
      this.recruits++;
      this.recruitChain=this.time-this.lastRecruit<2.6?Math.min(5,this.recruitChain+1):1;
      this.lastRecruit=this.time;
      if(reward.type==='veteran'){
        const slot=promotionOrder[this.promotions%BALANCE.maxSquad];
        this.promotions++;
        const rank=veteranRank(slot,this.promotions);
        promotion={slot,rank};
        text=rank===1?`Ветеран · ${this.veterans}/${BALANCE.maxSquad}`:`Ветеран · ранг ${rank}`;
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
        this.equippedWeapon=this.weaponLevel;this.fireGroup=0;this.fireTimer=Math.min(this.fireTimer,.12);
        text=weaponName(this.weaponLevel)+' · оружие получено';
      }
    }
    this.emit('pickup',{text,x:t.x,z:t.z,kind:t.kind,squad:this.squad,gained,promotion,chain:t.kind==='squad'?this.recruitChain:0,unlocked:t.kind==='weapon'&&!reward.bonus});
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
    target.hp-=damage;target.hit=isTarget?.18:.12;bullet.hitIds?.add(target.id);bullet.remaining--;
    const color=impactColors[bullet.kind]||(target===this.boss?'#f9a2c6':target.kind==='weapon'?'#ffcf78':target.kind==='speed'?'#d5fa58':target.kind==='squad'?'#9aece1':'#a2ed66');
    this.emit('impact',{x:bullet.x,z:target.z,color,size:.5,damage,supply:isTarget,boss:!!target.bossLike,finisher:target.hp<=0});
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
        // Any survivors in front keep walking at their old formation speed.
        const pace=waveConfig(this.wave).bossSpeed;
        for(const e of this.enemies)if(e.wave===this.wave&&e.rankOffset)e.releasedSpeed=pace;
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
  nextWave(){
    this.wave++;this.waveTime=0;this.rushTimer=5;this.spawnTimer=Math.min(this.spawnTimer,.6);
    // Shorten the approach gradually in the late game, at most two seconds.
    this.nextBossAt=this.time+BALANCE.bossDelay-clamp((this.wave-7)*.35,0,2);
  }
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
      if(drop.age>=DROP_TIME)this.grant(drop);
    }
    this.weaponDrops=this.weaponDrops.filter(d=>!d.dead);
  }
  advanceMarch(dt){const target=marchPace(this.wave)*Math.min(1,Math.max(0,(JOURNEY.marchLimit-this.marchDistance)/12));this.marchSpeed+=clamp(target-this.marchSpeed,-dt*.5,dt*.5);const distance=Math.min(this.marchSpeed*dt,JOURNEY.marchLimit-this.marchDistance);this.marchDistance+=distance;this.walkDistance+=distance;}
  arrive(){const completed=this.journey;for(const list of [this.enemies,this.targets,this.bossQueue,this.weaponDrops])for(const entity of list)entity.z+=completed.distance;const total=completed.fromDistance+completed.distance;completed.rebase=Math.floor((total+1e-8)/7)*7;this.worldOffset=total-completed.rebase;this.marchDistance=0;this.marchSpeed=completed.fromSpeed;this.journey=null;this.emit('journeyEnd',{wave:this.wave,id:completed.id,distance:completed.distance,rebase:completed.rebase});}
  // Standalone encounters without the boss convoy use horizon spawns.
  advanceLooseHorde(dt){
    if(this.wave>=2&&!this.boss){this.rushTimer-=dt;if(this.rushTimer<=0){const config=waveConfig(this.wave),side=this.random()<.5?-1:1,wave=this.wave;this.rushTimer=Math.max(6.5,11-this.wave*.5);for(let i=0;i<config.rushCount&&this.enemies.length<TRACK.maxEnemies;i++){const e=this.spawnEnemy(i<2?side*1.98:(i%3-1)*1.85,TRACK.spawnZ-Math.floor(i/3)*1.5,i===0&&this.wave>=3?'runner':'normal',wave);e.speed*=1.15;}this.emit('rush');}}
    this.spawnTimer-=dt;
    if(this.spawnTimer<=0){
      const wave=this.wave,config=waveConfig(wave);this.spawnTimer=config.interval*CROWD_INTERVAL*(1-Math.min(.2,this.waveTime/220))*(this.boss?1.15:1);
      const count=config.batch;
      if(this.enemies.filter(e=>e.wave===wave).length<Math.min(84,3+wave*8))for(let i=0;i<count&&this.enemies.length<TRACK.maxEnemies;i++){
        const x=wave===1?0:(count===1?0:(i/(count-1)-.5)*3.9)+(this.random()-.5)*.2;
        const kind=wave>=2&&this.random()<.12?'brute':wave>=3&&this.random()<.18?'runner':'normal';
        this.spawnEnemy(x,TRACK.spawnZ-this.random()*3,kind,wave);
      }
    }
  }
  step(dt){
    if(this.mode!=='playing')return;
    dt=clamp(dt,0,.05);if(this.journey){const step=Math.min(dt,this.journey.duration-this.journey.elapsed);const before=travelDistanceAt(this.journey,this.journey.elapsed);this.journey.elapsed+=step;this.walkDistance+=travelDistanceAt(this.journey,this.journey.elapsed)-before;this.travelTime+=step;this.advanceDrops(step);const crossing=7-JOURNEY.boundary-this.journey.march;if(!this.journey.crossed&&travelDistanceAt(this.journey,this.journey.elapsed)>=crossing){this.journey.crossed=true;this.emit('journeyCross',{wave:this.wave,x:0,z:7-travelDistanceAt(this.journey,this.journey.elapsed)});}if(this.journey.elapsed>=this.journey.duration-1e-8){this.arrive();}return;}this.advanceMarch(dt);this.time+=dt;this.waveTime+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt*3);this.hurtGrace=Math.max(0,this.hurtGrace-dt);
    this.x=clamp(this.targetX,-4.8,4.8);
    if(!this.bossQueue.length)this.advanceLooseHorde(dt);
    this.leftTimer-=dt;this.rightTimer-=dt;
    const tailZ=kind=>Math.min(Infinity,...this.targets.filter(t=>kind==='squad'?t.kind==='squad':t.kind!=='squad').map(t=>t.z));
    if(this.leftTimer<=0&&tailZ('squad')>=TRACK.spawnZ+PACK_PERIOD-2*PACK_GAP){
      this.leftTimer=8;this.recruitPack(TRACK.spawnZ);
    }
    if(this.rightTimer<=0&&tailZ('right')>=TRACK.spawnZ+26){
      this.rightTimer=10;this.spawnTarget(this.nextRightKind());
    }
    this.advanceBossQueue(dt);
    if(!this.boss&&this.time>=this.nextBossAt)this.spawnBoss(this.bossQueue[0]);
    this.fireTimer-=dt;
    if(this.fireTimer<=0){
      const profile=weaponProfile(this.equippedLevel());
      // Carry fractional frames so a lower frame rate doesn't slow down the squad.
      this.fireTimer+=pulseInterval(this.fireInterval,profile);
      // Each stripe contributes one soldier's fire to the shared volley.
      // Splitting it evenly preserves the damage of each lane and section.
      const spots=formation(this.squad);
      // Heavy weapons fire by section. Every soldier shoots once per cycle,
      // with the same damage and splash budget as a simultaneous volley.
      const groups=profile.groups||1,group=this.fireGroup++%groups;
      const start=Math.floor(group*spots.length/groups);
      const end=Math.max(start+1,Math.floor((group+1)*spots.length/groups));
      const damage=this.damage*profile.power*this.firepower/Math.max(spots.length,groups)/(profile.pulses||1);
      for(let i=start;i<end;i++){
        const p=spots[i];
        this.bullets.push({id:++this.id,x:this.x+p.x,z:6+p.z,travel:0,damage,remaining:1+profile.pierce,hitIds:profile.pierce||profile.chain||profile.splash?new Set():null,...profile});
        this.shots++;
      }
      this.emit('shoot',{kind:profile.kind,start,end});
    }
    if(this.boss){const b=this.boss;b.phase+=dt;b.z+=dt*waveConfig(this.wave).bossSpeed;b.x=Math.sin(b.phase*.55)*.2;b.hit=Math.max(0,(b.hit||0)-dt);b.attack-=dt;
      if(b.z>5.5){this.hurt(100,this.firepower);return;}
      if(b.attack<=0){b.attack=this.wave===1?4.6:Math.max(2.2,3.8-this.wave*.2);const delay=this.wave===1?1.6:Math.max(1.05,1.55-this.wave*.07);this.hazards.push({id:++this.id,x:this.x,sourceX:b.x,sourceY:bossForWave(this.wave).height*.58,sourceZ:b.z,bossId:b.id,age:0,fired:false,delay});this.emit('warning',{voice:b.voice,delay});}
    }
    this.holdHorde(dt);
    for(const e of this.enemies){
      if(!e.blocked)e.phase+=dt*e.speed*5;e.hit=Math.max(0,e.hit-dt);
      if(e.z>7.5&&!e.dead){e.dead=true;if(this.hurtGrace<=0){this.hurt(e.kind==='brute'?20:e.kind==='runner'?14:10,e.kind==='brute'?2:1);this.hurtGrace=.95;}this.emit('impact',{x:e.x,z:e.z,color:'#ff5e4d',size:1});}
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
        if(o.z+2<bullet.z)break;
        // Piercing fire must not hollow out the next formation before
        // its leading boss falls. Already released survivors remain valid.
        if(o.wave>this.wave||o.z-2>oldZ||o.dead||bullet.hitIds?.has(o.id)||Math.abs(bullet.x-o.x)>o.radius+(bullet.radius||0))continue;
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
