export const LANES={squad:-4.2,horde:0,weapon:4.2};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function formation(n){const cols=Math.min(5,Math.ceil(Math.sqrt(n*1.5)));return Array.from({length:n},(_,i)=>({x:(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*.62,z:Math.floor(i/cols)*.56}));}
export const weaponName=level=>level===0?'Штурмовые винтовки':level===1?'Пулемёты':level===2?'Плазмомёты':`Ракетницы Mk ${level-2}`;
export function weaponProfile(level){return level===0?{kind:'rifle',cadence:1,power:1,speed:28,pierce:0,radius:0}:level===1?{kind:'machine',cadence:.68,power:1.05,speed:43,pierce:0,radius:0}:level===2?{kind:'plasma',cadence:.85,power:1.45,speed:32,pierce:2,radius:.12}:{kind:'rocket',cadence:1.6,power:3,speed:24,pierce:0,radius:.1,splash:1.9};}
export const BALANCE={startDamage:3,startInterval:1.05,bulletSpeed:28,maxSquad:30,firstBossDelay:45,bossDelay:34};
export function waveConfig(wave){const n=Math.max(0,wave-1);return{hp:6*1.55**n,interval:Math.max(.55,3/1.3**n),batch:Math.min(5,1+Math.floor(wave/2)),speed:.9+Math.min(1.5,n*.17),bossHp:200*1.95**n*(1+Math.max(0,wave-6)*.12)};}

export class Game{
  constructor({random=Math.random,onEvent=()=>{}}={}){this.random=random;this.onEvent=onEvent;this.id=0;this.mode='menu';this.reset();}
  reset(){Object.assign(this,{x:0,targetX:0,hp:100,squad:1,damage:BALANCE.startDamage,fireInterval:BALANCE.startInterval,pierce:0,time:0,wave:1,waveTime:0,spawnTimer:3,fireTimer:.45,leftTimer:8,rightTimer:10,nextWeaponAt:24,nextBossAt:BALANCE.firstBossDelay,lastBossAt:0,bosses:0,bossNumber:0,kills:0,score:0,shots:0,damageTaken:0,targetsBroken:0,recruits:0,casualties:0,hurtGrace:0,speedBoosts:0,weaponLevel:0,hitFlash:0,enemies:[],bullets:[],targets:[],hazards:[],boss:null});}
  emit(type,data={}){this.onEvent({type,...data});}
  start(){
    this.reset();this.mode='playing';
    for(let i=0;i<4;i++)this.spawnEnemy(0,-16-i*8);
    this.spawnTarget('squad',-3);this.spawnTarget('squad',-20);
    this.spawnTarget('speed',-4);this.spawnTarget('speed',-24);
    this.emit('start');
  }
  pause(){if(this.mode==='playing'){this.mode='paused';this.emit('pause');}}
  resume(){if(this.mode==='paused'){this.mode='playing';this.emit('resume');}}
  spawnEnemy(x,z=-39,kind='normal'){
    const config=waveConfig(this.wave),hp=config.hp*(kind==='brute'?2.8:kind==='runner'?.75:1);
    const e={id:++this.id,x:clamp(x,-1.65,1.65),z,hp,maxHp:hp,kind,radius:kind==='brute'?.62:.44,speed:config.speed*(kind==='runner'?1.7:kind==='brute'?.75:1),phase:this.random()*6.28,hit:0};
    this.enemies.push(e);return e;
  }
  spawnTarget(kind,z=-43){
    const hp=kind==='weapon'?(this.weaponLevel===0?450:500+Math.max(0,this.weaponLevel-1)*150):kind==='squad'?9+this.recruits*1.5+(this.wave-1)*7:12+this.speedBoosts*3+(this.wave-1)*6;
    const t={id:++this.id,kind,x:kind==='squad'?LANES.squad:LANES.weapon,z,hp,maxHp:hp,radius:1.28,hit:0};this.targets.push(t);return t;
  }
  spawnBoss(){
    this.bossNumber=this.wave;const hp=waveConfig(this.wave).bossHp;
    this.boss={id:++this.id,x:0,z:-24,hp,maxHp:hp,phase:0,attack:2.7,radius:1.7};this.lastBossAt=this.time;this.holdHorde(0);this.emit('boss',{number:this.wave});
  }
  holdHorde(dt){
    const queues=[[],[],[]];for(const e of this.enemies)queues[e.x<-.5?0:e.x>.5?2:1].push(e);
    for(const lane of queues){lane.sort((a,b)=>b.z-a.z);let line=this.boss.z-3.1;for(const e of lane){const intended=e.z+dt*e.speed;e.z=Math.min(intended,line);e.blocked=e.z<intended-.001;line=e.z-(e.kind==='brute'?1.9:1.35);}}
  }
  hurt(n,losses=0){if(this.mode!=='playing')return;this.hp=Math.max(0,this.hp-n);this.damageTaken+=n;this.hitFlash=1;const lost=Math.min(this.squad,losses);this.squad-=lost;this.casualties+=lost;this.emit('hurt',{amount:n,lost});if(this.hp<=0||this.squad<=0)this.finish();}
  finish(){if(this.mode!=='playing')return;this.mode='lost';this.bullets=[];this.emit('finish');}
  grant(t){
    if(t.dead)return;t.dead=true;this.targetsBroken++;this.score+=t.kind==='weapon'?250:35;
    let text;
    if(t.kind==='squad'){this.squad=Math.min(BALANCE.maxSquad,this.squad+1);this.recruits++;text='+1 боец';}
    else if(t.kind==='speed'){this.fireInterval=Math.max(.32,this.fireInterval/1.1);this.speedBoosts++;text='+10% скорострельности';}
    else{this.weaponLevel++;this.damage*=this.weaponLevel===1?1.15:this.weaponLevel<=3?1.18:1.2;this.pierce=weaponProfile(this.weaponLevel).pierce;this.nextWeaponAt=this.time+30;text=`${weaponName(this.weaponLevel)} · оружие получено`;}
    this.emit('pickup',{text,x:t.x,z:t.z,kind:t.kind});
  }
  damageEntity(target,bullet){
    target.hp-=bullet.damage;target.hit=.12;bullet.hitIds.add(target.id);bullet.remaining--;
    const color=bullet.kind==='rocket'?'#ff733c':bullet.kind==='plasma'?'#20e5ff':bullet.kind==='machine'?'#ffba28':target===this.boss?'#f9a2c6':target.kind==='weapon'?'#ffcf78':target.kind==='speed'?'#d5fa58':target.kind==='squad'?'#9aece1':'#a2ed66';
    this.emit('impact',{x:bullet.x,z:target.z,color,size:.5});
    if(['squad','speed','weapon'].includes(target.kind)){
      bullet.remaining=0;if(target.hp<=0)this.grant(target);
    }else if(target.hp<=0){
      target.dead=true;this.emit('kill',{x:target.x,z:target.z,kind:target===this.boss?'boss':target.kind});
      if(target===this.boss){this.boss=null;this.bosses++;this.wave++;this.waveTime=0;this.spawnTimer=Math.min(this.spawnTimer,.6);this.score+=1000;this.hp=Math.min(100,this.hp+8);this.nextBossAt=this.time+BALANCE.bossDelay;this.hazards=[];this.emit('bossDefeated',{number:this.bossNumber,wave:this.wave});}
      else{this.kills++;this.score+=target.kind==='brute'?70:20;}
    }
    if(bullet.kind==='rocket'&&!bullet.noSplash){
      const radius=bullet.splash||1.9;this.emit('blast',{x:target.x,z:target.z,radius});
      for(const e of this.enemies)if(e!==target&&!e.dead&&Math.hypot(e.x-target.x,e.z-target.z)<radius)this.damageEntity(e,{damage:bullet.damage*.6,remaining:1,hitIds:new Set(),kind:'rocket',noSplash:true});
    }
  }
  step(dt){
    if(this.mode!=='playing')return;
    dt=clamp(dt,0,.05);this.time+=dt;this.waveTime+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt*3);this.hurtGrace=Math.max(0,this.hurtGrace-dt);
    this.x+=(clamp(this.targetX,-4.8,4.8)-this.x)*Math.min(1,dt*14);
    this.spawnTimer-=dt;
    if(this.spawnTimer<=0){
      const config=waveConfig(this.wave);this.spawnTimer=config.interval*(1-Math.min(.2,this.waveTime/220))*(this.boss?1.15:1);
      const count=config.batch;
      if(this.enemies.length<210)for(let i=0;i<count;i++){
        const x=this.wave===1?0:(i-(count-1)/2)*.78+(this.random()-.5)*.3;
        const kind=this.wave>=2&&this.random()<.12?'brute':this.wave>=3&&this.random()<.14?'runner':'normal';
        this.spawnEnemy(x,-33-this.random()*3,kind);
      }
    }
    this.leftTimer-=dt;this.rightTimer-=dt;
    if(this.leftTimer<=0){this.leftTimer=8;if(this.targets.filter(t=>t.kind==='squad').length<5)this.spawnTarget('squad');}
    if(this.rightTimer<=0){
      this.rightTimer=10;const right=this.targets.filter(t=>t.kind!=='squad');
      if(right.length<5)this.spawnTarget(!right.some(t=>t.kind==='weapon')&&this.time>=this.nextWeaponAt?'weapon':'speed');
    }
    if(!this.boss&&this.time>=this.nextBossAt)this.spawnBoss();
    this.fireTimer-=dt;
    if(this.fireTimer<=0){
      const profile=weaponProfile(this.weaponLevel);this.fireTimer=this.fireInterval*profile.cadence;const spots=formation(Math.min(this.squad,30));
      for(const p of spots){this.bullets.push({id:++this.id,x:this.x+p.x,z:6+p.z,damage:this.damage*profile.power*this.squad/spots.length,remaining:1+profile.pierce,hitIds:new Set(),...profile});this.shots++;}
      this.emit('shoot',{kind:profile.kind});
    }
    if(this.boss){const b=this.boss;b.phase+=dt;b.z+=dt*(.24+Math.min(.2,this.wave*.02));b.x=Math.sin(b.phase*.55)*.2;b.hit=Math.max(0,(b.hit||0)-dt);b.attack-=dt;
      if(b.z>5.5){this.hurt(100,this.squad);return;}
      if(b.attack<=0){b.attack=Math.max(2.8,5.2-this.wave*.2)*(b.hp<b.maxHp*.5?.85:1);this.hazards.push({id:++this.id,x:this.x,age:0,fired:false});this.emit('warning');}
      this.holdHorde(dt);
    }
    for(const e of this.enemies){
      if(!this.boss){e.z+=dt*e.speed;e.blocked=false;}if(!e.blocked)e.phase+=dt*e.speed*5;e.hit=Math.max(0,e.hit-dt);
      if(e.z>7.5&&!e.dead){e.dead=true;if(this.hurtGrace<=0){this.hurt(e.kind==='brute'?20:e.kind==='runner'?14:10,e.kind==='brute'?2:1);this.hurtGrace=.85;}this.emit('impact',{x:e.x,z:e.z,color:'#ff5e4d',size:1});}
    }
    for(const t of this.targets){t.z+=dt*.95;t.hit=Math.max(0,t.hit-dt);if(t.z>9)t.dead=true;}
    // Front targets absorb shots before anything behind them, including the boss.
    const objects=[...this.enemies,...this.targets,...(this.boss?[this.boss]:[])].filter(o=>!o.dead).sort((a,b)=>b.z-a.z);
    for(const bullet of this.bullets){
      const oldZ=bullet.z;bullet.z-=dt*(bullet.speed||BALANCE.bulletSpeed);
      for(const o of objects){
        if(bullet.remaining<=0)break;
        if(o.dead||bullet.hitIds.has(o.id)||Math.abs(bullet.x-o.x)>o.radius+(bullet.radius||0))continue;
        const depth=o===this.boss?1.8:['squad','speed','weapon'].includes(o.kind)?.8:o.radius;
        if(o.z+depth>=bullet.z&&o.z-depth<=oldZ)this.damageEntity(o,bullet);
      }
    }
    for(const h of this.hazards){h.age+=dt;if(h.age>1.6&&!h.fired){h.fired=true;this.emit('slam',{x:h.x,z:7});if(Math.abs(this.x-h.x)<1.65)this.hurt(20,Math.max(1,Math.ceil(this.squad*.18)));}}
    this.enemies=this.enemies.filter(e=>!e.dead);this.targets=this.targets.filter(t=>!t.dead);this.hazards=this.hazards.filter(h=>h.age<2);this.bullets=this.bullets.filter(b=>b.remaining>0&&b.z>-56);
  }
}
