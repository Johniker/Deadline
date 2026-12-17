import * as T from './vendor/three.module.js';
import {sculpt} from './creature-sculpt.js?v=0.32';
import {makeSkeleton,makeClips} from './creature-motion.js?v=0.39';
import {foundry,jackal,glacier,grove} from './creature-masks.js?v=0.39';

const families={
  city:   {skin:0x69535a,base:0x27323e,trim:0xc2bbb0,deep:0x131a26,eyes:[0xff531e,0xffdb64,0x3cffff],paint:foundry},
  desert: {skin:0x393046,base:0x192844,trim:0xffbc48,deep:0x110e21,eyes:[0x54ffec,0xff6742,0xffff8c],paint:jackal},
  snow:   {skin:0x446a91,base:0x354971,trim:0xffeed1,deep:0x141939,eyes:[0x2dffff,0xe779ff,0x84faff],paint:glacier},
  jungle: {skin:0x845033,base:0x256353,trim:0xf2bc59,deep:0x182334,eyes:[0xbfff18,0xff7399,0xffcf19],paint:grove},
  forest: {night:true,skin:0x493450,base:0x133858,trim:0xc2cfe7,deep:0x0b102b,eyes:[0x67fff6,0xff8ad9,0xffda73],paint:grove}
};
function anatomy(art,p){
  const {bind,shell,sweep,plate,gem,small}=art;
  const {skin,base,trim,deep,accent,eyes,tier,city,snow,desert}=p;
  const width=[.97,1.04,1.1][tier]*(desert?.93:1);
  bind('Hips');
  shell(base,0,[[70,19,14,0,0,.4],[77,27,19],[91,28,18],[101,21,15]],14,.8);
  shell(skin,0,[[89,24,16],[101,23,17,0,0,.65,['Spine','Hips',.25]],[116,30,19,1,0,.87,['Spine','Chest',.6]],[134,42*width,24,2,0,1.04,['Chest']],[147,44*width,22,1],[158,32,18,3],[166,16,14,6]],18,.84);
  shell(skin,0,[[148,19,16,6],[162,16,15,9],[178,14,13,13]],10);
  // Overlapping abdominal scales compress as the ribcage moves.
  bind('Spine');
  for(let i=0;i<(small?1:3);i++){
    const y=95+i*7,w=22+i*2;
    shell(i===0?deep:base,0,[[y,w-2,17,0,0,.42],[y+5,w+1,19+i,0,0,1.1],[y+9,w,18+i]],12,.65);
  }
  bind('Hips');
  shell(deep,0,[[81,28,19,0,0,.5],[85,30,21],[95,28,20,0,0,1.2]],14,.6);
  plate(trim,[[-11,92],[-8,81],[0,78],[8,81],[11,92],[0,96]],22,2);
  gem(accent,0,87,7,6,25,2,.22);
  if(!city){
    plate(base,[[-13,85],[13,85],[10,56,4],[0,45,7],[-10,56,4]],20,2);
    plate(accent,[[-7,81],[7,81],[5,58,4],[0,51,6],[-5,58,4]],23,2);
    if(!small)gem(trim,0,66,4,10,29);
  }
  for(const s of [-1,1]){
    const f=s===1?'Left':'Right',x=v=>s*v;
    bind(f+'Thigh');
    shell(skin,x(17),[[42,10,9,6,x(3),.45],[54,14,14,3,x(2)],[71,16,17,1],[83,14,14,0,-s,1,['Hips',f+'Thigh',.8]]],12);
    bind(f+'Knee');
    shell(base,x(21),[[10,11,10],[22,12,12,1],[34,15,15,1],[43,11,10,4],[50,10,10,5,-s,.52,[f+'Knee',f+'Thigh',.4]]],12,.82);
    const knee=[[x(8),49],[x(11),37],[x(21),29],[x(32),43],[x(31),55],[x(16),58]];
    plate(deep,knee,15,3);
    plate(city?accent:trim,knee.map(([x,y])=>[.8*x+s*4,y*.82+8]),19,3);
    if(!small){
      plate(base,[[x(10),34],[x(15),13],[x(27),12],[x(32),36],[x(20),29]],14,2);
      gem(accent,x(21),45,5,7,23);
      shell(trim,x(22),[[15,12,12],[18,13,13],[20,12,12]],10,.72);
    }
    bind(f+'Foot');
    shell(deep,x(23),[[0,14,21,8,0,.4],[5,15,22,9],[12,14,21,8],[18,10,12,0]],12,.68);
    if(!small)for(let k=-1;k<=1;k++){
      const tx=x(23+8*k);
      sweep(city?base:trim,[[tx,9,21,5],[tx,7,28,4],[tx,3,33-Math.abs(k)*2,.35]],6);
    }
    bind(f+'Arm');
    shell(skin,x(50),[[102,11,12,5,x(6),.54],[118,16,17,5,x(3)],[133,17,16,3],[148,18,17,2,x(-6)],[158,12,13,2,x(-8),1,['Chest',f+'Arm',.65]]],14);
    bind(f+'Elbow');
    const sw=city?1.12:1;
    shell(skin,x(58),[[72,10,10,23,x(2),.6],[80,11,13,21,x(2)],[98,16,16,10],[109,13,13,6,x(-2),.92,[f+'Arm',f+'Elbow',.62]]],12);
    bind(f+'Elbow');
    shell(base,x(59),[[76,12,13,21,s,.6],[83,15*sw,16,19],[99,18*sw,18,11],[104,17,16,10,0,1.22]],12,.65);
    plate(accent,[[x(43),103],[x(71),106],[x(75),92,4],[x(61),76,9],[x(50),83,7]],25,4,.2);
    if(!small){
      shell(trim,x(60),[[76,13,14,22],[80,15,16,21],[83,14,15,20]],12,.68);
      gem(deep,x(60),94,9,10,34);
      gem(eyes,x(60),94,4,6,37,1,.6);
      if(!city)for(let j=0;j<2;j++)sweep(snow?accent:trim,[[x(70),88+j*8,18,6,.45],[x(78),92+j*10,14,4],[x(82+j*3),99+j*11,9,.2,1.5]],6);
    }
    bind(f+'Hand');
    shell(city?deep:skin,x(60),[[55,10,9,28,-s,.54],[63,14,13,27],[73,12,11,24],[79,9,10,21]],10,.8);
    if(!small){
      for(let j=0;j<4;j++){
        const xx=x(51+j*6),y=55+Math.abs(j-1)*1.8,z=33-Math.abs(j-1)*1.4;
        sweep(city?base:skin,[[xx,66,z,4.7],[xx,y+4,z+1,4],[xx-s,y,z-1,3.8],[xx-s*3,y-3,z-5,3]],7);
        if(!city)sweep(trim,[[xx-s*2,y-2,z-3,3],[xx-s*4,y-6,z-8,1.8],[xx-s*6,y-5,z-12,.3]],6);
      }
      sweep(skin,[[x(52),70,25,6],[x(46),64,33,5],[x(46),60,36,3.4]],8);
    }
    // Clavicles, fitted cuirass and a broad shoulder silhouette.
    bind('Chest');
    const w=width*39;
    plate(base,[[0,151],[x(w),151,-9],[x(w-2),129,-6],[x(22),117],[0,112]],22,5,.24);
    if(!small)plate(deep,[[x(4),130],[x(26),135,-2],[x(31),130,-4],[x(20),122],[x(6),119]],27,2);
    bind(f+'Arm','Chest',.68);
    shell(base,x(47),[[132,17,18,2,0,.42],[141,25,23,2],[155,24,23,1,x(-1)],[165,17,16,0,x(-2),1.2],[167,10,9]],14,.8);
  }
  bind('Head');
  shell(deep,0,[[151,12,11,17,0,.38],[164,21,18,19],[182,24,20,19],[195,19,17,17],[200,10,12,17]],16,.84);
}

// A small repeating patina in bind space. Surface details remain glued to the skin.
let patina;
function paintedMap(){
  if(patina)return patina;
  const side=128,bytes=new Uint8Array(side*side*4);
  let seed=3814;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const scratch=Math.sin((x*3+y*2)*Math.PI/64)*3+Math.sin((x-y*2)*Math.PI/64)*6;
    const value=220+scratch+rnd()*24-(rnd()<.09?rnd()*65:0);
    bytes.set([value,value,value,255],(y*side+x)*4);
  }
  patina=new T.DataTexture(bytes,side,side);
  patina.wrapS=patina.wrapT=T.RepeatWrapping;
  patina.minFilter=T.LinearMipmapLinearFilter;patina.magFilter=T.LinearFilter;
  patina.generateMipmaps=true;patina.needsUpdate=true;
  return patina;
}

export function makeCreature(variant,small=false){
  const {bones,joints}=makeSkeleton();
  const family=families[variant.biome],tier=variant.tier;
  const p={...family,accent:variant.color,eyes:family.eyes[tier],tier,city:variant.biome==='city',desert:variant.biome==='desert',snow:variant.biome==='snow'};
  const art=sculpt(joints,small);
  anatomy(art,p);
  family.paint(art,p);
  const geometry=art.finish();
  const material=new T.MeshStandardMaterial({roughness:p.snow?.42:.58,metalness:p.city?.25:.09,vertexColors:true,map:small?null:paintedMap()});
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name=variant.id;mesh.add(bones[0]);mesh.bind(new T.Skeleton(bones));
  mesh.castShadow=true;mesh.receiveShadow=false;mesh.frustumCulled=false;
  const scene=new T.Group();
  scene.userData.creature=true;
  scene.add(mesh);
  return {scene,animations:makeClips(variant),creature:true};
}
