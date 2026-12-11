import * as T from './vendor/three.module.js';
import {geometry as G,material as mat,unlit,addMesh as mesh,instances,transform as set,finishInstances,radialTexture} from './render-utils.js?v=0.8';

const skinColors=[0x9ca279,0x829575,0xa0aa83,0x8e9c85,0xb0a38b].map(c=>new T.Color(c));
const clothColors=[0x505c60,0x645f4d,0x394b59,0x66504e,0x3e6061,0x626768].map(c=>new T.Color(c));
const blood=new T.Color(0x743c41),hitColor=new T.Color(0xffedc4),bruteSkin=new T.Color(0x9c7d83),runnerSkin=new T.Color(0xb6a27c);
const skull=G.sphere.clone();
{const p=skull.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),x=p.getX(i),z=p.getZ(i);p.setX(i,x*(y<-.15?.82+.12*(y+1):.97));if(z>0)p.setZ(i,z*(y<-.4?.92:1)-Math.exp(-((y-.22)**2)*13)*Math.exp(-((Math.abs(x)-.42)**2)*20)*.09);}skull.computeVertexNormals();}
const hairCap=new T.SphereGeometry(1,18,10,0,Math.PI*2,0,Math.PI*.48);
let surfaces;
function surfaceMaps(){
  if(surfaces)return surfaces;const skin=document.createElement('canvas'),cloth=document.createElement('canvas');skin.width=skin.height=cloth.width=cloth.height=128;
  for(const [canvas,type] of [[skin,'skin'],[cloth,'cloth']]){const ctx=canvas.getContext('2d'),image=ctx.createImageData(128,128);for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4,n=Math.sin(i*12.3)*43758.5,r=n-Math.floor(n),v=type==='skin'?210+r*35:180+r*35+((x%3===0||y%3===0)?-25:12);image.data.set([v,v,v,255],i);}ctx.putImageData(image,0,0);if(type==='skin'){ctx.strokeStyle='#7c817d44';ctx.lineWidth=.6;for(let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(i*17,0);ctx.bezierCurveTo(i*16+8,35,i*18-12,80,i*17+10,128);ctx.stroke();}}}
  const skinMap=new T.CanvasTexture(skin),clothMap=new T.CanvasTexture(cloth);for(const t of [skinMap,clothMap]){t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;}
  surfaces={skin:skinMap,cloth:clothMap};return surfaces;
}
export function createCrowd(player,parent,max){
  const surfaces=surfaceMaps(),metal=mat(player?0xa2b9c9:0xffffff,{map:player?null:surfaces.cloth,metalness:player?.5:.02,roughness:player?.4:.9});
  const skin=mat(0xffffff,{map:surfaces.skin,roughness:.88}),dark=mat(player?0x20323f:0x303a3e,{map:surfaces.cloth,roughness:.85}),boots=mat(0x1b262f,{roughness:.85});
  const glow=unlit(player?0x75eeff:0xffb769,{toneMapped:false});
  const make=(geo,material,mult=1,shadow=true)=>instances(geo,material,max,parent,mult,shadow);
  const pool={
    body:make(G.round,metal),waist:make(G.round,dark),neck:make(G.cylinder,skin),head:make(player?G.sphere:skull,player?mat(0x334955,{metalness:.45,roughness:.4}):skin),
    upperArms:make(G.limb,player?dark:skin,2),forearms:make(G.limb,player?metal:skin,2),hands:make(G.sphere,player?boots:skin,2),
    thighs:make(G.limb,dark,2),shins:make(G.limb,player?metal:dark,2),boots:make(G.round,boots,2),
    eyes:make(G.sphere,glow,2,false),face:make(G.round,player?mat(0x143348,{metalness:.85,roughness:.15}):mat(0x46443d),1,false),
    detail:make(G.round,player?dark:mat(0xffffff,{map:surfaces.cloth,roughness:.9}),2,false),shoulders:make(player?G.round:G.sphere,player?metal:skin,2),
    shadow:make(new T.PlaneGeometry(1,1),unlit(0x030b12,{map:radialTexture(),transparent:true,opacity:.55,depthWrite:false}),1,false)
  };
  if(player){
    pool.backpack=make(G.round,mat(0x263e49,{roughness:.6}));pool.rifle=make(G.round,mat(0x182b38,{metalness:.75,roughness:.28}));
    pool.barrel=make(G.cylinder,mat(0x5b727d,{metalness:.85,roughness:.25}));pool.trim=make(G.round,glow,2,false);
    pool.pouches=make(G.round,dark,3,false);pool.knees=make(G.round,metal,2);
    pool.straps=make(G.round,dark,2,false);pool.magazine=make(G.round,dark);pool.scope=make(G.cylinder,mat(0x263b47,{metalness:.8,roughness:.22}),1,false);pool.helmetRim=make(new T.TorusGeometry(1,.055,6,24),mat(0x718a98,{metalness:.6,roughness:.4}),1,false);
  }else{
    pool.ears=make(G.sphere,skin,2,false);pool.wounds=make(G.sphere,mat(0xffffff,{roughness:.9}),2,false);pool.nose=make(G.sphere,skin,1,false);pool.jaw=make(G.sphere,skin);
    pool.sockets=make(G.sphere,mat(0x333735,{roughness:1}),2,false);pool.brows=make(G.round,skin,2,false);pool.teeth=make(G.box,mat(0xc3b89c,{roughness:.9}),5,false);pool.hair=make(hairCap,mat(0x343936,{roughness:1}),1,false);
  }
  return pool;
}

export function drawCrowd(pool,entities,player,time,recoil=0,weapon='rifle'){
  let i=0;for(const e of entities){
    const s=e.kind==='brute'?1.42:e.kind==='runner'?.94:1,x=e.x,z=e.z,p=e.phase??time*10,walking=player?(e.moving||false):!e.blocked;
    const stride=walking?Math.sin(p)*(player?.28:e.kind==='runner'?.65:.42):0,bob=walking?Math.abs(Math.sin(p))*.045:Math.sin(time*2.7+i)*.008;
    const f=player?-1:1,lean=player?.03:e.kind==='runner'?.35:.16,headZ=z+f*.08;
    set(pool.body,i,x,(1.05+bob)*s,z,.58*s,.66*s,.38*s,lean);
    set(pool.waist,i,x,.72*s,z,.48*s,.23*s,.32*s);
    set(pool.neck,i,x,(1.42+bob)*s,headZ,.105*s,.15*s,.105*s);
    set(pool.head,i,x,(1.65+bob)*s,headZ,(player?.26:.235)*s,.29*s,(player?.25:.22)*s,-.07,0,Math.sin(p*.43)*.025);
    set(pool.face,i,x,((player?1.62:1.505)+bob)*s,headZ+f*.218*s,(player?.42:.21)*s,(player?.115:.065)*s,.047*s,player?-.12:.05);
    for(let sideIndex=0;sideIndex<2;sideIndex++){
      const side=sideIndex===0?-1:1,j=i*2+sideIndex,swing=stride*side;
      set(pool.thighs,j,x+side*.155*s,.48*s,z+Math.sin(swing)*.11,.20*s,.19*s,.20*s,swing);
      set(pool.shins,j,x+side*.155*s,.245*s,z+Math.sin(swing)*.23,.16*s,.16*s,.17*s,-swing*.45);
      set(pool.boots,j,x+side*.155*s,.095*s,z+f*.07+Math.sin(swing)*.24,.23*s,.18*s,.39*s);
      set(pool.shoulders,j,x+side*.32*s,(1.23+bob)*s,z,(player?.36:.145)*s,(player?.29:.16)*s,(player?.36:.155)*s,0,0,side*.12);
      const reach=player?.16:.22+swing*.1;
      set(pool.upperArms,j,x+side*.36*s,(1.07+bob)*s,z+f*.05,.19*s,.17*s,.19*s,player?-f*.75:-f*.65+swing*.3,0,-side*.1);
      set(pool.forearms,j,x+side*(player?.30:.39)*s,(.94+bob)*s,z+f*reach,.17*s,.16*s,.17*s,player?-f*1.35:-f*1.05+swing*.25);
      set(pool.hands,j,x+side*(player?.18:.4)*s,(.99+bob)*s,z+f*(player?.36:.43),.085*s,.105*s,.12*s);
      set(pool.eyes,j,x+side*.092*s,((player?1.68:1.72)+bob)*s,headZ+f*(player?.245:.226)*s,(player?.035:.018)*s,(player?.022:.016)*s,.022*s);
      set(pool.detail,j,x+side*.15*s,(1.11+bob)*s,z+f*.206,.16*s,.17*s,.055*s,lean);
      if(player){set(pool.trim,j,x+side*.325*s,(1.28+bob)*s,z+f*.19,.13*s,.034*s,.035*s);set(pool.knees,j,x+side*.155*s,.38*s,z+f*.12+Math.sin(swing)*.12,.17*s,.17*s,.12*s);set(pool.straps,j,x+side*.21*s,(1.09+bob)*s,z+.18,.065*s,.56*s,.075*s);}
      else{
        set(pool.ears,j,x+side*.232*s,(1.65+bob)*s,headZ,.046*s,.08*s,.048*s);
        set(pool.sockets,j,x+side*.092*s,(1.72+bob)*s,headZ+.213*s,.05*s,.038*s,.034*s);
        set(pool.brows,j,x+side*.095*s,(1.775+bob)*s,headZ+.205*s,.11*s,.028*s,.055*s,0,0,side*-.16);
        set(pool.wounds,j,x+side*.18*s,(1.14+bob)*s,z+.203*s,.075*s,.13*s,.024*s,lean,0,side*.4);
        pool.wounds.setColorAt(j,blood);
      }
    }
    if(player){
      set(pool.backpack,i,x,(1.08+bob)*s,z+.245,.41*s,.48*s,.22*s);
      set(pool.rifle,i,x+.075,(1+bob)*s,z-.45+recoil*.045,.13*s,.16*s,(weapon==='rocket'?.73:.58)*s,-.03);
      set(pool.barrel,i,x+.075,(1.025+bob)*s,z-.85+recoil*.05,(weapon==='rocket'?.085:.038)*s,.37*s,(weapon==='rocket'?.085:.038)*s,Math.PI/2);
      set(pool.magazine,i,x+.075,(.88+bob)*s,z-.43,.105*s,.23*s,.13*s,-.2);set(pool.scope,i,x+.075,(1.14+bob)*s,z-.49,.045*s,.22*s,.045*s,Math.PI/2);
      set(pool.helmetRim,i,x,(1.65+bob)*s,headZ,.254*s,.254*s,.254*s,Math.PI/2);
      for(let j=0;j<3;j++)set(pool.pouches,i*3+j,x+(j-1)*.15,.77*s,z-.19,.13*s,.15*s,.12*s);
    }else{
      const skin=e.hit>0?hitColor:e.kind==='brute'?bruteSkin:e.kind==='runner'?runnerSkin:skinColors[(e.id||i)%skinColors.length];
      for(const key of ['head','neck','upperArms','forearms','hands','shoulders','ears','nose','jaw','brows']){
        const m=pool[key],multi=m.userData.perEntity;for(let j=0;j<multi;j++)m.setColorAt(i*multi+j,skin);
      }
      pool.body.setColorAt(i,e.hit>0?hitColor:clothColors[(e.id||i)%clothColors.length]);
      for(let j=0;j<2;j++)pool.detail.setColorAt(i*2+j,e.kind==='brute'?bruteSkin:clothColors[((e.id||i)+2)%clothColors.length]);
      set(pool.nose,i,x,(1.655+bob)*s,headZ+.235*s,.045*s,.075*s,.075*s);
      set(pool.jaw,i,x,(1.47+bob)*s,headZ+.055*s,.17*s,.11*s,.17*s);
      for(let j=0;j<5;j++)set(pool.teeth,i*5+j,x+(j-2)*.032*s,(1.525+bob)*s,headZ+.255*s,.024*s,.028*s,.024*s);
      const hair=(e.id||i)%3!==0&&e.kind!=='brute'?1:0;set(pool.hair,i,x,(1.76+bob)*s,headZ,.24*s*hair,.18*s*hair,.225*s*hair,-.08);
    }
    set(pool.shadow,i,x,.032,z,1.3*s,1.25*s,1,-Math.PI/2);
    i++;
  }
  finishInstances(pool,i);
}

export function buildBoss(parent){
  const group=new T.Group();parent.add(group);
  const skin=mat(0x9a8b8b,{roughness:.62}),armor=mat(0x374b60,{metalness:.72,roughness:.3}),edge=mat(0x92a6b0,{metalness:.8,roughness:.26}),dark=mat(0x202c3b,{metalness:.5}),core=mat(0xff8664,{emissive:0xff3d38,emissiveIntensity:2,roughness:.2}),glow=unlit(0xffa786,{toneMapped:false});
  mesh(G.sphere,skin,group,0,2.7,0,1.35,1.58,.95);
  mesh(G.round,armor,group,0,2.96,-.3,2.38,1.36,1.4);
  for(const side of [-1,1]){
    const plate=mesh(G.round,edge,group,side*.7,3.38,.67,.95,.6,.35);plate.rotation.z=side*-.22;
    for(let j=0;j<3;j++)mesh(G.round,dark,group,side*.66,2.72-j*.25,.78,.85,.17,.22).rotation.z=side*.16;
    const hip=mesh(G.sphere,skin,group,side*.64,1.45,0,.68,.85,.66);
    mesh(G.round,armor,group,side*.66,.9,.03,.77,1.15,.77);
    mesh(G.round,edge,group,side*.66,1.25,.48,.62,.48,.22);
    mesh(G.round,dark,group,side*.66,.23,.26,.95,.45,1.38);
    const tube=new T.CatmullRomCurve3([new T.Vector3(side*.48,3.87,-.2),new T.Vector3(side*1.1,3.65,-.7),new T.Vector3(side*.8,1.6,-.62)]);
    mesh(new T.TubeGeometry(tube,20,.075,8,false),core,group);
  }
  mesh(G.cylinder,dark,group,0,3.88,0,.5,.5,.5);
  mesh(G.sphere,skin,group,0,4.35,.04,.65,.76,.62);
  mesh(G.round,armor,group,0,4.7,-.13,1.12,.45,.9);
  for(const side of [-1,1]){
    const brow=mesh(G.round,armor,group,side*.25,4.45,.54,.52,.17,.17);brow.rotation.z=side*.17;
    mesh(G.sphere,glow,group,side*.23,4.38,.585,.13,.06,.045);
    mesh(G.sphere,skin,group,side*.62,4.3,.03,.14,.23,.16);
  }
  mesh(G.sphere,skin,group,0,4.25,.6,.15,.22,.15);
  mesh(G.round,dark,group,0,4.05,.55,.64,.2,.17);
  for(let j=0;j<6;j++)mesh(G.cone,mat(0xdac6a0),group,(j-2.5)*.084,4.09,.655,.038,.14,.037).rotation.z=Math.PI;
  const reactor=mesh(new T.TorusGeometry(.44,.12,12,32),edge,group,0,3.03,.96);mesh(G.sphere,core,group,0,3.03,.97,.34,.34,.16);
  for(let j=0;j<8;j++){const a=j*Math.PI/4;mesh(G.sphere,dark,group,Math.cos(a)*.47,3.03+Math.sin(a)*.47,1.06,.04,.04,.04);}
  const halo=new T.Sprite(new T.SpriteMaterial({map:radialTexture(),color:0xff6a4e,transparent:true,opacity:.36,blending:T.AdditiveBlending,depthWrite:false}));halo.position.set(0,3.03,1.05);halo.scale.set(1.7,1.7,1);group.add(halo);
  const arms=[];
  for(const side of [-1,1]){
    const arm=new T.Group();arm.position.set(side*1.56,3.27,0);group.add(arm);arms.push(arm);
    mesh(G.sphere,armor,arm,side*.08,0,0,.77,.65,.78);
    mesh(G.round,edge,arm,side*.08,.16,.03,1.1,.37,1.05);
    mesh(G.limb,skin,arm,side*.23,-.76,.08,.56,.67,.56,-side*.12);
    mesh(G.sphere,dark,arm,side*.28,-1.23,.12,.43,.43,.44);
    mesh(G.round,armor,arm,side*.3,-1.65,.18,.84,.83,.88);
    for(let j=0;j<3;j++)mesh(G.round,edge,arm,side*.3,-1.38-j*.21,.65,.65,.09,.1);
    mesh(G.sphere,skin,arm,side*.28,-2.16,.27,.54,.44,.51);
    for(let j=0;j<4;j++)mesh(G.limb,skin,arm,side*.28+(j-1.5)*.21,-2.47,.47,.105,.25,.13,-.25);
    for(let j=0;j<3;j++){const spike=mesh(G.cone,edge,arm,side*(.04+j*.34),.6-j*.06,-.12,.18,.78,.18);spike.rotation.z=-side*(.18+j*.18);}
    for(let j=0;j<2;j++){const piston=mesh(G.cylinder,edge,arm,side*(.52+j*.12),-.8,-.25,.06,.85,.06);piston.rotation.z=side*.1;}
  }
  mesh(new T.PlaneGeometry(1,1),unlit(0x020914,{map:radialTexture(),transparent:true,opacity:.75,depthWrite:false}),group,0,.04,0,6,5,1).rotation.x=-Math.PI/2;
  return{group,arms,reactor,halo};
}
