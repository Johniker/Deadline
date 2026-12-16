import * as T from './vendor/three.module.js';
import {refine} from './subdivision.js?v=0.35';
import {sin,cos,bell,abs,clamp,smooth,mix,tint,PI} from './worker-surface.js?v=0.35';

const names=['Index','Middle','Ring','Little','Thumb'];
const parts=['Base','Middle','Tip'];
const joint=(hand,digit,i)=>hand+names[digit]+parts[i];
const fingers=[
  // Proximal joint, middle joint, distal joint and fingertip in the
  // plane of the hand. The index leads, with the other fingers curling in.
  [[-9.2,17.2,3.8],[-12.6,26,5.9],[-14.15,31.9,5],[-14.4,36.3,2.81]],
  [[-2.7,18.3,4.2],[-3.9,28.6,5.65],[-4.6,34.22,2.71],[-4.43,38.3,-1.69]],
  [[3.8,17.7,3.9],[5.6,27.1,4.5],[6.5,31.9,.65],[6.05,34.7,-4.05]],
  [[9.75,16,3.25],[13.17,23,2.46],[14.9,27.45,-1.7],[14.12,28.96,-6.12]],
  [[-10.2,6.8,-1.75],[-17.42,10.6,-5.1],[-22.86,15.87,-8.12],[-24.01,21.46,-12.1]]
];
const radii=[3.17,3.32,2.98,2.53,3.94];

function chain(s,digit){
  // The relaxed hand folds in on itself. The leading hand is reaching.
  return fingers[digit].map(([x,y,z],i)=>{
    if(s<0&&digit===4){
      // Oppose the leading thumb to the index instead of pointing outwards.
      return new T.Vector3(x+[0,2.4,5.7,7.88][i],y,z-[0,1.04,2.88,3.54][i]);
    }
    if(s<0)return new T.Vector3(x,y,z);
    if(digit===4)return new T.Vector3(x+1.48*i,y+1.2*i,z-.152*i);
    return new T.Vector3(x*.92,y-[0,.21,1.85,4.42][i],z-[0,.77,2.87,3.92][i]);
  });
}
function toBind(p,s){
  const k=s<0?1.19:.76;
  return new T.Vector3(s*(60+p.x*k),76-p.y*k,23+p.z*k);
}

export function rigHands(bones,joints){
  for(const s of [-1,1]){
    const hand=s<0?'RightHand':'LeftHand';
    for(let d=0;d<5;d++){
      const path=chain(s,d);
      let parent=bones[joints[hand]],origin=new T.Vector3(60*s,76,23);
      for(let j=0;j<3;j++){
        const point=toBind(path[j],s),bone=new T.Bone();
        bone.name=joint(hand,d,j);
        bone.position.copy(point).sub(origin);
        parent.add(bone);joints[bone.name]=bones.length;bones.push(bone);
        origin=point;parent=bone;
      }
    }
  }
}

export function flexHands(angles,phase,reach,fall){
  for(const s of [-1,1]){
    const hand=s<0?'RightHand':'LeftHand';
    for(let d=0;d<5;d++){
      const wave=sin(phase-.54*d);
      const grip=.045*wave+(s<0?-.19:-.076)*reach+.17*fall;
      const bend=grip+(s<0?.016:.06)*cos(phase+d*.72);
      angles[joint(hand,d,0)]=d===4?[.03*wave,s*grip*.5,s*grip]:[bend,0,s*(d-1.35)*(.008*wave+.022*reach)];
      angles[joint(hand,d,1)]=d===4?[0,s*grip,s*grip*.65]:[grip*1.25,0,0];
      angles[joint(hand,d,2)]=d===4?[0,s*grip*.57,0]:[grip*.7,0,0];
    }
  }
}

export function sculptArm(art,s,flesh){
  const {small}=art;
  const name=s<0?'Right':'Left',hand=name+'Hand',forearm=name+'Elbow',arm=name+'Arm';
  const unit=small?1:2,span=4*unit,length=span*2+2*unit,k=s<0?1.19:.76;
  let vertices=[],faces=[];
  // The first three fields are position. Others carry paint, flexion per
  // digit and the nail coordinates, all interpolated by the subdivision.
  function point(p,col,value,d=-1,progress=0,lateral=0,dorsal=0){
    const digits=[0,0,0,0,0];
    if(d>=0)digits[d]=progress;
    return vertices.push([p.x,p.y,p.z,col>>16,col>>8&255,col&255,value,...digits,lateral,dorsal])-1;
  }
  function bridge(a,b,skip=0){
    for(let i=0;i<a.length-skip;i++){
      const j=(i+1)%a.length;
      faces.push([a[i],a[j],b[j],b[i]]);
    }
  }
  const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
  // One shell from shoulder to wrist. Section widths are controlled
  // independently on the flexor and extensor sides of the elbow.
  const sections=[[158,41,1,3.4,3.5],[156,42,1,10.8,10.7],[150,44,2,16.9,17.4],
    [143,46,2,18.6,18.6],[138,48,3,18.1,17.4],[132,50,5,16.6,17.6],[125,52,6,16.6,17.9],
    [119,53,6,15.8,17],[113,55,5,13.3,14.7],[108,56,6,14,14.8],[102,58,8,15.65,15.2],
    [97,58,11,15,14.8],[91,59,15,13,13.25],[85,59.7,18.5,10.9,10.2],
    [80,60,21,9.37,8.16],[77,60,22.7,8.94,7.23]];
  let previous;
  for(const [j,[y,cx,cz,w,d]] of sections.entries()){
    if(small&&[3,5,7,10,13].includes(j))continue;
    const ring=seq(length,i=>{
      const a=2*PI*(i-span*.5)/length,sa=sin(a),ca=cos(a);
      const bicep=bell((y-124)/9)*bell((sa+.38)/.62)*smooth(ca*2);
      const delt=bell((y-143)/10)*bell((sa-.41)/.67);
      const ridge=bell((y-94)/12)*(1.05*sin(4*a+y*.11)+.69*sin(7*a+y*.083));
      const crease=bell((y-110-3*sa)/2.75)*smooth(ca*1.6)+.4*bell((y-77+1.6*sa)/2);
      const r=k*(ridge+1.26*delt+3.1*bicep-2.3*crease);
      const p=new T.Vector3(s*(cx+(k*w+r)*sa),y,cz+(k*d+r)*ca);
      return point(p,flesh(p.x,p.y,p.z),(.98+.14*ridge+.1*bicep-.36*crease)*(.89+.11*ca));
    });
    if(previous)bridge(previous,ring);
    else faces.push([...ring].reverse());
    previous=ring;
  }
  // Dorsum and palm meet at the radial and ulnar borders. Keep an actual
  // socket on the radial side for the thumb and a web between each finger.
  const palm=[];
  const bottom=i=>span*2+unit-i;
  for(const [j,[y,half,centre,depth]] of [[.7,8.98,1,6.6],[3.4,10.4,1.35,6.53],[8.2,12.25,2.05,6.87],
    [13.3,12.8,2.91,6],[15.4,12.64,3.22,5.25],[18,12.6,3.87,3.52]].entries()){
    if(small&&[2,4].includes(j))continue;
    const ring=seq(length,i=>{
      if(j===2&&i===length-1)return null; // centre of thumb opening
      const side=i>span&&i<span+unit?1:i>bottom(0)?-1:0;
      const top=i<=span,across=top?i:bottom(0)-i;
      const u=side||2*across/span-1;
      const arch=1-.32*u*u;
      const knuckle=cos((u+1)*4*PI+PI)*smooth((y-5)/10);
      const pad=bell((u+.58)/.44)*bell((y-7.5)/6);
      const z=centre+(side?0:top?depth*arch+.77*knuckle:-depth*arch-1.67*pad);
      const offset=smooth(y/16)*(.31-.7*u-1.73*u*u);
      const p=toBind(new T.Vector3(half*u*(side?1.095:1),y+offset,z),s);
      return point(p,tint(0xb9ae66,0xa98350,top?.17:.54),top?.94+.135*knuckle:.87-.1*pad);
    });
    bridge(previous,ring,j===3||j===2?unit:0);
    if(j>=1&&j<=3)palm.push(ring);
    previous=ring;
  }

  function grow(d,base){
    const path=chain(s,d),thumb=d===4,r=radii[d];
    const axis=new T.Vector3(thumb?.38:1,thumb?.96:0,0);
    const tangent=new T.Vector3(),out=new T.Vector3();
    const stations=small?[[.18,1.01],[1,1],[2,.89],[2.78,.76],[3,.41]]:
      [[.11,1.04],[.27,1.03],[.52,.949],[.8,.91],[.95,.993],[1.08,1.006],
       [1.23,.934],[1.6,.865],[1.89,.83],[2.03,.86],[2.24,.816],[2.65,.798],
       [2.81,.764],[2.926,.657],[2.986,.463],[3,.246]];
    let last=base;
    for(const [t,radius] of stations){
      const j=Math.min(2,Math.floor(t)),p=path[j].clone().lerp(path[j+1],t-j);
      const dir=j=>path[j+1].clone().sub(path[j]).normalize();
      tangent.copy(dir(j));
      if(j<2)tangent.lerp(dir(j+1),.5*smooth((t-j-.72)/.28));
      if(j>0)tangent.lerp(dir(j-1),.5*smooth((j+.25-t)/.25));
      tangent.normalize();
      out.crossVectors(axis,tangent).normalize();
      axis.crossVectors(tangent,out).normalize();
      const ring=seq(4*unit,i=>{
        const a=2*PI*(i-unit*.5)/(4*unit),u=sin(a),v=cos(a);
        const pointRadius=r*radius*(small?1.25:1.04);
        const pt=p.clone().addScaledVector(axis,pointRadius*u)
          .addScaledVector(out,pointRadius*v*(v>0?.96:1.12));
        const warm=smooth((t-.6)/2.2);
        const skin=tint(0xb4a665,0x966041,warm*.76+(1-v)*.08);
        return point(toBind(pt,s),skin,.91+.08*v,d,t+.51,u,v);
      });
      bridge(last,ring);last=ring;
    }
    faces.push(last);
  }
  const between=seq(5,i=>{
    if(small)return null;
    if(i===0)return previous[length-1];
    if(i===4)return previous[span+1];
    const a=vertices[previous[i*unit]],b=vertices[previous[bottom(i*unit)]];
    const p=new T.Vector3().fromArray(a).lerp(new T.Vector3().fromArray(b),.5);
    p.y-=2*k;
    return point(p,0x8c653d,.62);
  });
  for(let d=0;d<4;d++){
    const start=d*unit;
    const loop=seq(unit+1,i=>previous[start+i]);
    if(!small)loop.push(between[d+1]);
    loop.push(...seq(unit+1,i=>previous[bottom(start+unit-i)]));
    if(!small)loop.push(between[d]);
    grow(d,loop);
  }
  const thenar=palm.map(row=>row[0]);
  if(!small)thenar.push(palm.at(-1)[length-1]);
  thenar.push(...palm.map(row=>row[bottom(0)]).reverse());
  if(!small)thenar.push(palm[0][length-1]);
  grow(4,thenar);

  if(!small){
    for(let i=0;i<2;i++)({vertices,faces}=refine(vertices,faces));
  }
  const painted=vertices.map(([x,y,z,r,g,b,value,...attrs])=>{
    let bone=y<97?[hand,forearm,smooth((y-70)/12)]:y<135?[forearm,arm,smooth((y-100)/16)]:
      [arm,'Chest',(s<0?.69:.58*smooth(.98-(s*x-46)/20))*smooth((y-134)/21)];
    let col=(Math.round(r)<<16)|(Math.round(g)<<8)|Math.round(b);
    const q=Math.max(...attrs.slice(0,5));
    if(q>0){
      const d=attrs.indexOf(q),u=attrs[5],v=attrs[6],t=q-.51;
      const j=Math.min(2,Math.floor(q));
      bone=[j===0?hand:joint(hand,d,j-1),joint(hand,d,j),smooth((q-j-.23)/.54)];
      const line=bell((t-.81)/.04)+bell((t-1.14)/.05)+bell((t-1.89)/.04);
      value*=1+.16*bell((t-1)/.14)+.13*bell((t-2)/.115)-.18*line;
      if(!small&&v>.35&&t>2){
        // Paint the fitted nail and cuticle directly on the distal segment.
        const edge=Math.pow(Math.pow(abs(u)/.52,3.3)+Math.pow(abs(t-2.598)/.314,3.3),1/3.3)-1;
        col=tint(col,0x552c22,bell(edge/.184));
        col=tint(col,tint(0xb47b59,0xffddb4,smooth((t-2.47)*2.1)),smooth((.08-edge)*5.5));
      }
    }
    return [x,y,z,col,value,0,bone];
  });
  art.polygons(painted,faces,s>0);
}
