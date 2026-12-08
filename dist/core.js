export const UPGRADES = [
  {id:'damage',icon:'power',tag:'ОГНЕВАЯ МОЩЬ',title:'Бронебойные',text:'Урон каждого попадания +45%.',value:'+45%',apply:g=>{g.damage*=1.45;}},
  {id:'squad',icon:'squad',tag:'ПОДКРЕПЛЕНИЕ',title:'Еще четверо',text:'Четыре бойца присоединятся к отряду.',value:'+4',apply:g=>{g.squad=Math.min(24,g.squad+4);}},
  {id:'speed',icon:'bolt',tag:'СКОРОСТРЕЛЬНОСТЬ',title:'Быстрый затвор',text:'Отряд стреляет на 30% чаще.',value:'+30%',apply:g=>{g.fireInterval*=.77;}},
  {id:'pierce',icon:'crosshair',tag:'ТЕХНОЛОГИЯ',title:'Плазменный след',text:'Пули пробивают еще одного врага.',value:'ПРОБОЙ',apply:g=>{g.pierce++;g.damage*=1.12;}},
  {id:'heal',icon:'heart',tag:'ВЫЖИВАНИЕ',title:'Полевая помощь',text:'Восстановить 40 здоровья. Урон +15%.',value:'+40 HP',apply:g=>{g.hp=Math.min(100,g.hp+40);g.damage*=1.15;}}
];
export const WAVE_NAMES=['Первый контакт','Они идут на звук','Красная зона','Носитель'];
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function formation(n){const cols=Math.min(5,Math.ceil(Math.sqrt(n*1.5)));return Array.from({length:n},(_,i)=>({x:(i%cols-(Math.min(cols,n-Math.floor(i/cols)*cols)-1)/2)*.7,z:Math.floor(i/cols)*.64}));}
export class Game {
  constructor({random=Math.random,onEvent=()=>{}}={}){this.random=random;this.onEvent=onEvent;this.id=0;this.mode='menu';this.reset();}
  reset(){Object.assign(this,{x:0,targetX:0,hp:100,squad:6,damage:1.6,fireInterval:.34,pierce:0,time:0,wave:0,waveTime:0,spawnTimer:.3,fireTimer:0,kills:0,score:0,shots:0,damageTaken:0,cratesBroken:0,enemies:[],bullets:[],crates:[],gates:[],hazards:[],boss:null,gateSpawned:false,crateSpawned:false,choice:[],level:1,hitFlash:0});}
  emit(type,data={}){this.onEvent({type,...data});}
  start(){this.reset();this.mode='playing';this.emit('start');this.emit('wave',{wave:0});}
  pause(){if(this.mode==='playing'){this.mode='paused';this.emit('pause');}}
  resume(){if(this.mode==='paused'){this.mode='playing';this.emit('resume');}}
  chooseUpgrade(id){if(this.mode!=='upgrade'||!this.choice.some(x=>x.id===id))return false;const u=UPGRADES.find(x=>x.id===id);u.apply(this);this.level++;this.mode='playing';this.wave++;this.waveTime=0;this.spawnTimer=.4;this.gateSpawned=false;this.crateSpawned=false;this.bullets=[];this.gates=[];this.crates=[];this.emit('upgradePicked',{title:u.title});this.emit('wave',{wave:this.wave});if(this.wave===3){this.boss={id:++this.id,x:0,z:-36,hp:2800,maxHp:2800,phase:0,attack:2.5};this.emit('boss');}return true;}
  offerUpgrade(){this.mode='upgrade';this.bullets=[];const a=UPGRADES.slice(0,3);if(this.wave===1)a[2]=UPGRADES[3];if(this.hp<65)a[0]=UPGRADES[4];this.choice=a;this.emit('upgrade',{choices:a});}
  spawnEnemy(x,z=-36,kind='normal'){const w=this.wave;const hp=kind==='brute'?16+w*4:kind==='runner'?3+w*1.2:3+w*1.8;const e={id:++this.id,x,z,hp,maxHp:hp,kind,radius:kind==='brute'?.72:.46,speed:(kind==='runner'?7.8:kind==='brute'?3.6:4.7)+w*.3,phase:this.random()*6.28,hit:0};this.enemies.push(e);return e;}
  hurt(n){this.hp=Math.max(0,this.hp-n);this.damageTaken+=n;this.hitFlash=1;this.emit('hurt',{amount:n});if(this.hp<=0)this.finish(false);}
  finish(won){if(this.mode!=='playing')return;this.mode=won?'won':'lost';this.score+=won?1500:0;this.bullets=[];this.emit('finish',{won});}
  hitEnemy(e,b){e.hp-=b.damage;e.hit=.12;b.hitIds.add(e.id);b.remaining--;this.emit('impact',{x:b.x,z:e.z,color:e.kind==='runner'?'#ff784f':'#a2ed66',size:.6});if(e.hp<=0){e.dead=true;this.kills++;this.score+=e.kind==='brute'?80:25;this.emit('kill',{x:e.x,z:e.z,kind:e.kind});}}
  step(dt){
    if(this.mode!=='playing')return;
    dt=Math.min(.05,Math.max(0,dt));this.time+=dt;this.waveTime+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt*3);
    this.x+=(clamp(this.targetX,-4.9,4.9)-this.x)*Math.min(1,dt*13);
    this.fireTimer-=dt;
    if(this.fireTimer<=0){this.fireTimer=this.fireInterval;const spots=formation(this.squad);for(const p of spots){this.bullets.push({id:++this.id,x:this.x+p.x,z:6+p.z,damage:this.damage,remaining:1+this.pierce,hitIds:new Set()});this.shots++;}this.emit('shoot');}
    if(this.wave<3){
      this.spawnTimer-=dt;
      if(this.spawnTimer<=0&&this.waveTime<15){this.spawnTimer=[.95,.8,.67][this.wave];const count=2+this.wave;const anchor=(this.random()-.5)*8.8;for(let i=0;i<count;i++){const kind=this.wave>0&&this.random()<.14?'brute':this.wave>1&&this.random()<.24?'runner':'normal';this.spawnEnemy(clamp(anchor+(i-(count-1)/2)*.82,-5.7,5.7),-32-this.random()*6,kind);}}
      if(!this.gateSpawned&&this.waveTime>3){this.gateSpawned=true;this.gates=[{id:++this.id,x:-3,z:-27,kind:'squad',label:'+3',subtitle:'БОЙЦА'},{id:++this.id,x:3,z:-27,kind:'power',label:'+30%',subtitle:'УРОН'}];}
      if(!this.crateSpawned&&this.waveTime>7){this.crateSpawned=true;this.crates.push({id:++this.id,x:this.random()>.5?-2.8:2.8,z:-30,hp:22+this.wave*8,maxHp:22+this.wave*8});}
    }else if(this.boss){
      const b=this.boss;b.phase+=dt;b.z=Math.min(-15,b.z+dt*2.7);b.x=Math.sin(b.phase*.65)*3.3;b.attack-=dt;
      if(b.attack<=0){b.attack=b.hp<b.maxHp*.5?2.8:3.7;this.hazards.push({id:++this.id,x:this.x,age:0,fired:false});this.emit('warning');if(this.enemies.length<6)for(let i=0;i<2;i++)this.spawnEnemy((this.random()-.5)*10,-29,'runner');}
    }
    for(const e of this.enemies){e.z+=dt*e.speed;e.phase+=dt*9;e.hit=Math.max(0,e.hit-dt);if(e.z>7.5&&!e.dead){e.dead=true;this.hurt(Math.abs(e.x-this.x)<1.9?(e.kind==='brute'?15:9):4);this.emit('impact',{x:e.x,z:e.z,color:'#ff5e4d',size:1});}}
    for(const c of this.crates)c.z+=dt*4.8;
    for(const gate of this.gates){gate.z+=dt*6;if(gate.z>=6.8&&!gate.used){gate.used=true;const touched=this.gates.find(g=>Math.abs(g.x-this.x)<2.4&&!g.taken);if(touched){touched.taken=true;if(touched.kind==='squad')this.squad=Math.min(24,this.squad+3);else this.damage*=1.3;this.emit('pickup',{text:touched.kind==='squad'?'+3 бойца':'+30% к урону',x:touched.x,z:7});}for(const g of this.gates)g.used=true;}}
    for(const b of this.bullets){
      const oldZ=b.z;b.z-=dt*48;
      const hits=this.enemies.filter(e=>!e.dead&&!b.hitIds.has(e.id)&&Math.abs(b.x-e.x)<e.radius&&e.z+e.radius>=b.z&&e.z-e.radius<=oldZ).sort((a,c)=>c.z-a.z);
      for(const e of hits){if(b.remaining<=0)break;this.hitEnemy(e,b);}
      if(b.remaining>0)for(const c of this.crates){if(!c.dead&&Math.abs(b.x-c.x)<.95&&c.z+.9>=b.z&&c.z-.9<=oldZ){c.hp-=b.damage;b.remaining--;if(c.hp<=0){c.dead=true;this.cratesBroken++;this.score+=150;this.squad=Math.min(24,this.squad+2);this.emit('pickup',{text:'+2 бойца · ящик вскрыт',x:c.x,z:c.z});}break;}}
      const boss=this.boss;if(b.remaining>0&&boss&&Math.abs(b.x-boss.x)<1.8&&boss.z+1.3>=b.z&&boss.z-1.3<=oldZ){boss.hp-=b.damage;b.remaining--;this.emit('impact',{x:b.x,z:boss.z,color:'#f9a2c6',size:.5});if(boss.hp<=0){this.emit('kill',{x:boss.x,z:boss.z,kind:'boss'});this.boss=null;this.finish(true);}}
    }
    for(const c of this.crates)if(c.z>8&&!c.dead){c.dead=true;if(Math.abs(c.x-this.x)<2)this.hurt(10);}
    for(const h of this.hazards){h.age+=dt;if(h.age>1.3&&!h.fired){h.fired=true;this.emit('slam',{x:h.x,z:7});if(Math.abs(this.x-h.x)<1.6)this.hurt(18);}}
    this.bullets=this.bullets.filter(b=>b.remaining>0&&b.z>-65);this.enemies=this.enemies.filter(e=>!e.dead);this.crates=this.crates.filter(c=>!c.dead);this.gates=this.gates.filter(g=>g.z<11);this.hazards=this.hazards.filter(h=>h.age<2);
    if(this.mode==='playing'&&this.wave<3&&this.waveTime>16&&this.enemies.length===0)this.offerUpgrade();
  }
}
