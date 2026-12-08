export const LANES={squad:-4.2,horde:0,weapon:4.2};
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function formation(n){const cols=Math.min(5,Math.ceil(Math.sqrt(n*1.5)));return Array.from({length:n},(_,i)=>({x:(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*.62,z:Math.floor(i/cols)*.56}));}
export const weaponName=level=>level===0?'Штурмовые винтовки':level===1?'Пулемёты':`Плазма Mk ${level-1}`;

export class Game{
  constructor({random=Math.random,onEvent=()=>{}}={}){this.random=random;this.onEvent=onEvent;this.id=0;this.mode='menu';this.reset();}
  reset(){Object.assign(this,{x:0,targetX:0,hp:100,squad:6,damage:2.2,fireInterval:.3,pierce:0,time:0,wave:0,spawnTimer:.65,fireTimer:0,leftTimer:4,rightTimer:5,nextWeaponAt:28,nextBossAt:35,lastBossAt:0,bosses:0,bossNumber:0,kills:0,score:0,shots:0,damageTaken:0,targetsBroken:0,recruits:0,speedBoosts:0,weaponLevel:0,hitFlash:0,enemies:[],bullets:[],targets:[],hazards:[],boss:null});}
  emit(type,data={}){this.onEvent({type,...data});}
  start(){
    this.reset();this.mode='playing';
    for(let i=0;i<18;i++)this.spawnEnemy((i%3-1)*.84,-17-Math.floor(i/3)*2.8);
    for(let i=0;i<4;i++)this.spawnTarget('squad',-4-i*10);
    this.spawnTarget('speed',-5);this.spawnTarget('speed',-17);this.spawnTarget('weapon',-34);
    this.emit('start');
  }
  pause(){if(this.mode==='playing'){this.mode='paused';this.emit('pause');}}
  resume(){if(this.mode==='paused'){this.mode='playing';this.emit('resume');}}
  spawnEnemy(x,z=-39,kind='normal'){
    const threat=1+this.time/100;
    const hp=(kind==='brute'?22:kind==='runner'?5:5.5)*threat;
    const e={id:++this.id,x:clamp(x,-1.45,1.45),z,hp,maxHp:hp,kind,radius:kind==='brute'?.62:.4,speed:(kind==='runner'?3.9:kind==='brute'?1.6:2.05)+Math.min(1.7,this.time/150),phase:this.random()*6.28,hit:0};
    this.enemies.push(e);return e;
  }
  spawnTarget(kind,z=-43){
    const hp=kind==='weapon'?(this.weaponLevel===0?450:500+Math.max(0,this.weaponLevel-1)*100):kind==='squad'?22+Math.floor(this.time/40)*5:34+Math.floor(this.time/40)*6;
    const t={id:++this.id,kind,x:kind==='squad'?LANES.squad:LANES.weapon,z,hp,maxHp:hp,radius:1.28,hit:0};this.targets.push(t);return t;
  }
  spawnBoss(){
    this.bossNumber++;const hp=1300+Math.max(0,this.bossNumber-1)*950;
    this.boss={id:++this.id,x:0,z:-32,hp,maxHp:hp,phase:0,attack:3.6,radius:1.7};this.lastBossAt=this.time;this.emit('boss',{number:this.bossNumber});
  }
  hurt(n){if(this.mode!=='playing')return;this.hp=Math.max(0,this.hp-n);this.damageTaken+=n;this.hitFlash=1;this.emit('hurt',{amount:n});if(this.hp<=0)this.finish();}
  finish(){if(this.mode!=='playing')return;this.mode='lost';this.bullets=[];this.emit('finish');}
  grant(t){
    if(t.dead)return;t.dead=true;this.targetsBroken++;this.score+=t.kind==='weapon'?250:35;
    let text;
    if(t.kind==='squad'){this.squad=Math.min(99,this.squad+1);this.recruits++;text='+1 боец';}
    else if(t.kind==='speed'){this.fireInterval=Math.max(.105,this.fireInterval/1.08);this.speedBoosts++;text='+8% скорострельности';}
    else{this.weaponLevel++;this.damage*=this.weaponLevel===1?1.5:this.weaponLevel===2?1.25:1.12;if(this.weaponLevel<=2)this.fireInterval=Math.max(.105,this.fireInterval*.9);if(this.weaponLevel>=2)this.pierce=Math.min(2,this.weaponLevel-1);this.nextWeaponAt=this.time+24;text=`${weaponName(this.weaponLevel)} · оружие получено`;}
    this.emit('pickup',{text,x:t.x,z:t.z,kind:t.kind});
  }
  damageEntity(target,bullet){
    target.hp-=bullet.damage;target.hit=.12;bullet.hitIds.add(target.id);bullet.remaining--;
    const color=target===this.boss?'#f9a2c6':target.kind==='weapon'?'#ffcf78':target.kind==='speed'?'#d5fa58':target.kind==='squad'?'#9aece1':'#a2ed66';
    this.emit('impact',{x:bullet.x,z:target.z,color,size:.5});
    if(['squad','speed','weapon'].includes(target.kind)){
      bullet.remaining=0;if(target.hp<=0)this.grant(target);
    }else if(target.hp<=0){
      target.dead=true;this.emit('kill',{x:target.x,z:target.z,kind:target===this.boss?'boss':target.kind});
      if(target===this.boss){this.boss=null;this.bosses++;this.score+=1000;this.hp=Math.min(100,this.hp+22);this.nextBossAt=this.time+35;this.hazards=[];this.emit('bossDefeated',{number:this.bossNumber});}
      else{this.kills++;this.score+=target.kind==='brute'?70:20;}
    }
  }
  step(dt){
    if(this.mode!=='playing')return;
    dt=clamp(dt,0,.05);this.time+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt*3);
    this.x+=(clamp(this.targetX,-4.8,4.8)-this.x)*Math.min(1,dt*14);
    const phase=Math.floor(this.time/30);if(phase!==this.wave){this.wave=phase;this.emit('surge',{wave:phase});}
    this.spawnTimer-=dt;
    if(this.spawnTimer<=0){
      this.spawnTimer=Math.max(.42,.7-this.time*.0015)*(this.boss?1.45:1);
      const count=3+(this.wave>2?1:0);
      if(this.enemies.length<210)for(let i=0;i<count;i++){
        const x=(i-(count-1)/2)*.76+(this.random()-.5)*.24;
        const kind=this.time>45&&this.random()<.1?'brute':this.time>60&&this.random()<.13?'runner':'normal';
        this.spawnEnemy(x,-38-this.random()*3,kind);
      }
    }
    this.leftTimer-=dt;this.rightTimer-=dt;
    if(this.leftTimer<=0){this.leftTimer=4;if(this.targets.filter(t=>t.kind==='squad').length<6)this.spawnTarget('squad');}
    if(this.rightTimer<=0){
      this.rightTimer=5;const right=this.targets.filter(t=>t.kind!=='squad');
      if(right.length<6)this.spawnTarget(!right.some(t=>t.kind==='weapon')&&this.time>=this.nextWeaponAt?'weapon':'speed');
    }
    if(!this.boss&&this.time>=this.nextBossAt)this.spawnBoss();
    this.fireTimer-=dt;
    if(this.fireTimer<=0){
      this.fireTimer=this.fireInterval;const spots=formation(Math.min(this.squad,30));
      for(const p of spots){this.bullets.push({id:++this.id,x:this.x+p.x,z:6+p.z,damage:this.damage*this.squad/spots.length,remaining:1+this.pierce,hitIds:new Set()});this.shots++;}
      this.emit('shoot');
    }
    for(const e of this.enemies){
      e.z+=dt*e.speed;e.phase+=dt*8;e.hit=Math.max(0,e.hit-dt);
      if(e.z>7.5&&!e.dead){e.dead=true;this.hurt(e.kind==='brute'?8:e.kind==='runner'?5:3);this.emit('impact',{x:e.x,z:e.z,color:'#ff5e4d',size:1});}
    }
    for(const t of this.targets){t.z+=dt*2;t.hit=Math.max(0,t.hit-dt);if(t.z>9)t.dead=true;}
    if(this.boss){
      const b=this.boss;b.phase+=dt;b.z=Math.min(-15,b.z+dt*1.9);b.x=Math.sin(b.phase*.55)*.2;b.hit=Math.max(0,(b.hit||0)-dt);b.attack-=dt;
      if(b.attack<=0){b.attack=b.hp<b.maxHp*.5?3:4.5;this.hazards.push({id:++this.id,x:this.x,age:0,fired:false});this.emit('warning');}
    }
    // Front targets absorb shots before anything behind them, including the boss.
    const objects=[...this.enemies,...this.targets,...(this.boss?[this.boss]:[])].filter(o=>!o.dead).sort((a,b)=>b.z-a.z);
    for(const bullet of this.bullets){
      const oldZ=bullet.z;bullet.z-=dt*48;
      for(const o of objects){
        if(bullet.remaining<=0)break;
        if(o.dead||bullet.hitIds.has(o.id)||Math.abs(bullet.x-o.x)>o.radius)continue;
        const depth=o===this.boss?1.8:['squad','speed','weapon'].includes(o.kind)?.8:o.radius;
        if(o.z+depth>=bullet.z&&o.z-depth<=oldZ)this.damageEntity(o,bullet);
      }
    }
    for(const h of this.hazards){h.age+=dt;if(h.age>1.3&&!h.fired){h.fired=true;this.emit('slam',{x:h.x,z:7});if(Math.abs(this.x-h.x)<1.65)this.hurt(18);}}
    this.enemies=this.enemies.filter(e=>!e.dead);this.targets=this.targets.filter(t=>!t.dead);this.hazards=this.hazards.filter(h=>h.age<2);this.bullets=this.bullets.filter(b=>b.remaining>0&&b.z>-56);
  }
}
