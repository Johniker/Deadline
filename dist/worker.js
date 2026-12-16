import {rigHands,flexHands} from './worker-hands.js?v=0.35';
import * as T from './vendor/three.module.js';
import {surface,sin,cos,pow} from './worker-surface.js?v=0.35';
import {sculptFace} from './worker-face.js?v=0.35';
import {sculptBody,sculptOutfit} from './worker-body.js?v=0.35';
import {makeSkeleton,makeClips} from './creature-motion.js?v=0.33';

// Tileable flecks of road dirt, with smaller, brighter chips along the edges.
// Bind-space UVs keep the paint attached during deformation.
let paint;
function workwear(){
  if(paint)return paint;
  const n=512,data=new Uint8Array(n*n*4);
  let seed=505;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Periodic value noise at broad, chisel and stipple scales. The slight
  // diagonal shear gives the patina a broken brush edge rather than a grid.
  function field(side){
    const values=Float32Array.from({length:side*side},rand);
    const get=(x,y)=>values[(x&(side-1))+(y&(side-1))*side];
    return (u,v)=>{
      const x=u*side,y=v*side,i=Math.floor(x),j=Math.floor(y);
      const f=x-i,t=y-j;
      return (get(i,j)*(1-f)+get(i+1,j)*f)*(1-t)+(get(i,j+1)*(1-f)+get(i+1,j+1)*f)*t;
    };
  }
  const patch=field(8),chips=field(32),grain=field(128);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,p=patch(u,v),b=chips(u+v,v),h=grain(u,v-u),dust=rand();
    const stone=.28*p+.39*b+.23*h+.1*dust;
    const fleck=stone>.79?.74:stone>.73?.58:stone>.685?.36:stone>.654?.11:0;
    const light=219+21*dust+31*(b-.5)+18*(p-.5)+9*(h-.5);
    const i=4*(y*n+x);
    data[i]=Math.min(255,light*(1-.46*fleck));
    data[i+1]=Math.min(255,light*(1-.91*fleck));
    data[i+2]=Math.min(255,light*(1-.85*fleck));
    data[i+3]=255;
  }
  paint=new T.DataTexture(data,n,n);
  paint.wrapS=paint.wrapT=T.RepeatWrapping;
  paint.minFilter=T.LinearMipmapLinearFilter;paint.magFilter=T.LinearFilter;
  paint.generateMipmaps=true;paint.needsUpdate=true;
  return paint;
}

function shamble({angles:a,position},mode,u){
  const phase=u*2*Math.PI,reach=mode==='Attack'?pow(sin(Math.PI*u),4):0;
  const stride=mode==='Run'?1.1:mode==='Walk'?.76:0;
  const step=sin(phase)*stride,roll=cos(phase);
  a.Spine[1]=.22-.17*step;
  a.Spine[2]=-.143+.04*roll;
  a.Spine[0]+=.024+.14*reach;
  a.Head=[.011+.024*roll-.15*reach,-.178+.041*sin(phase),-.135+.034*roll];
  a.Jaw[0]=.009+.014*roll+.135*reach;
  // The heavy arm is held out, the free arm drags behind the body.
  a.RightArm=[-.789-.125*step-.36*reach,-.445-.04*step,-.412+.03*roll];
  a.RightElbow=[-.546-.055*roll+.14*reach,-.016,.138];
  a.RightHand=[.19+.047*roll-.07*reach,-.707,.001];
  a.LeftArm=[.12+.54*step-.72*reach,.06,.22-.04*roll];
  a.LeftElbow=[-.18-.08*roll-.27*reach,.08,-.08];
  a.LeftHand=[-.19+.052*roll,-.052,-.19];
  a.RightThigh[2]-=.088;
  a.LeftThigh[2]+=.068;
  a.LeftFoot[1]+=.22;
  if(mode==='Idle'){
    // Weight on the leading heel, trailing leg turned out, shoulder forward.
    a.RightThigh=[-.38,-.179,-.21];a.RightKnee[0]=.24;
    a.LeftThigh=[.254,.38,.143];a.LeftKnee[0]=.234;
    a.RightFoot=[.19,-.09,.075];a.LeftFoot=[-.32,.25,-.11];
    a.Hips[1]=.117;
    a.Spine[1]=.114;
    a.RightArm[0]-=.03;
    a.LeftArm[0]+=.29;
    a.LeftElbow[0]-=.18;
    position[1]-=5.35+.68*sin(phase);
  }
  flexHands(a,phase,reach,mode==='Death'?u:0);
  position[0]+=2.5*roll*stride;
}

// Bake nearby occluders into the vertex colours once, in bind space. A
// coarse surface grid keeps this independent of the number of on-screen mobs.
function shadeCreases(g){
  const {position:p,normal,color}=g.attributes;
  const cells=new Uint8Array(96*96*96);
  const cell=(x,y,z)=>Math.floor((x+120)/2.5)+96*(Math.floor((y+8)/2.5)+96*Math.floor((z+120)/2.5));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<g.index.count;i+=3){
    a.fromBufferAttribute(p,g.index.getX(i));
    b.fromBufferAttribute(p,g.index.getX(i+1));
    c.fromBufferAttribute(p,g.index.getX(i+2));
    const steps=Math.ceil(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))/1.85)||1;
    b.sub(a).divideScalar(steps);c.sub(a).divideScalar(steps);
    for(let j=0;j<=steps;j++){
      v.copy(a).addScaledVector(b,j);
      for(let k=0;k<=steps-j;k++){cells[cell(v.x,v.y,v.z)]=1;v.add(c);}
    }
  }
  const rays=Array.from({length:32},(_,i)=>{
    const y=1-2*(i+.5)/32,r=Math.sqrt(1-y*y);
    return new T.Vector3(r*cos(i*2.4),y,r*sin(i*2.4));
  });
  const distances=[3.6,5.6,8,11,15,20];
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i);n.fromBufferAttribute(normal,i);
    let shadow=0,total=0;
    for(const dir of rays){
      const weight=n.dot(dir);
      if(weight<.23)continue;
      total+=weight;
      for(const d of distances){
        v.copy(a).addScaledVector(dir,d);
        if(cells[cell(v.x,v.y,v.z)]){shadow+=weight*(1-d/26);break;}
      }
    }
    const occ=shadow/(total||1);
    color.setXYZ(i,color.getX(i)*(1-.83*occ),color.getY(i)*(1-.91*occ),color.getZ(i)*(1-.71*occ));
  }
}

export function makeWorker(small=false){
  const {bones,joints}=makeSkeleton();
  for(const name of ['Left','Right']){
    bones[joints[name+'Knee']].position.y-=4;
    bones[joints[name+'Foot']].position.y-=4;
  }
  bones[joints.Jaw].position.set(0,6,13);
  rigHands(bones,joints);
  const art=surface(joints,small);
  sculptBody(art);
  sculptOutfit(art);
  art.space((x,y,z)=>[x*.825,156.3+(y-158)*.827,11+(z-12)*.935]);
  sculptFace(art);
  const geometry=art.finish();
  const points=geometry.attributes.position;
  for(let i=0;i<points.count;i++){
    const y=points.getY(i);
    if(y<84)points.setY(i,y-(84-y)*8/84);
  }
  geometry.computeVertexNormals();
  shadeCreases(geometry);
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.012,map:small?null:workwear()});
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name='RoadWorker05';
  mesh.add(bones[0]);mesh.bind(new T.Skeleton(bones));
  mesh.castShadow=true;mesh.frustumCulled=false;
  const scene=new T.Group();
  scene.userData.creature=true;scene.add(mesh);
  return {scene,animations:makeClips({biome:'city'},shamble),creature:true};
}
