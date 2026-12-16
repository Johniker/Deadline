import {sculptArm} from './worker-hands.js?v=0.35';
import {sin,cos,bell,abs,pow,PI,spline,tint,smooth,clamp,shape,mix} from './worker-surface.js?v=0.35';

const skin=0xbcb069,linen=0xefe1c9,orange=0xf87921,rust=0xad3613,reflector=0xe0d5c6;

// Unequal scars and oxidised patches, placed in the rest pose so they move
// with the skin. Larger colour changes survive the lower sampling of the horde.
function flesh(x,y,z){
  const marks=sin(x*.38+y*.31)+cos(y*.74-z*.4)+sin(.69*x+z*.45)+.62*sin(y*1.52-x*.49);
  const patches=smooth((marks-1.6)/1.07)*(.36+.6*bell((y-102)/24));
  return tint(skin,0x964e38,patches);
}
const build=[
  [17,17,5],[34,30,7],[41,35,10],[42,35,11],[40,33,10],[38,28,7],
  [42,26,4],[46,25,2],[35.3,20,3],[15.42,14.6,12.4],[8.04,8.6,21.9]
];
const posture=y=>y>153?['Chest','Head',smooth((y-153)/15)]:y>124?['Chest']:y>99?['Spine','Chest',smooth((y-99)/25)]:['Hips','Spine',smooth((y-83)/16)];
function bodyPoint(a,y,offset=0){
  const s=sin(a),c=cos(a),[w,d,z]=spline(build,(y-78)/90);
  const x=w*s,r=abs(x),front=smooth(c*1.8);
  const belly=bell((y-102)/3.3)*bell(x/4);
  const pec=bell((y-139)/10)*bell((r-18)/13);
  const collar=bell((y-148-.19*r)/1.6)*bell((r-20)/11);
  const tendon=bell((r-9-.48*(y-135))/2.3)*bell((y-149)/12);
  const scapula=bell((r-19)/10)*bell((y-141)/10);
  const h=front*(4*pec+2*collar+1.9*tendon-3*belly+.82*bell((y-98+.003*x*x)/1.7));
  const back=smooth(-c*1.6)*(1.55*scapula-1.11*bell(x/3.2)*bell((y-141)/13));
  const top=smooth((y-143)/13);
  return [x+s*offset,y-1.67*top*bell((y-152)/4)-2.5*top*smooth(-c),z+c*(d+offset)+h-back];
}

function trunk({bind,stroke,rings,small,size}){
  rings(size(88,12),size(56,12),(a,t)=>{
    const h=78+90*t,[x,y,z]=bodyPoint(a,h);
    const navel=bell(x/4.5)*bell((y-102)/2.8)*smooth(cos(a));
    const shade=1.09-.36*bell((y-87)/5)-.37*bell((y-122)/9)-.65*navel+.07*sin(a*5+y*.3);
    return [x,y,z,tint(flesh(x,y,z),0x6a362d,navel),shade,0,posture(y)];
  });
  if(!small){
    bind('Spine');
    stroke(0x65392c,[[-3,101.4,46,.14],[0,101.8,45.3,.73],[2.5,102,46,.13]],7);
  }
}

// The cloth and skin use the same section at each height and the same bones.
// Fold lines lean towards the pulled knot. Missing triangles expose the body.
function vest({bind,rings,patch,size,small}){
  const edge=a=>1.73*sin(6*a)+.84*sin(17*a)+.71*sin(31*a);
  const rag=a=>edge(a)-3.1*pow(Math.max(0,cos(13*a+.2)),16)-2.5*pow(Math.max(0,sin(49*a)),11);
  const hole=(a,v)=>Math.min(
    ((a-.135-.018*sin(8*v))/.163)**2+((v-.319+.022*sin(17*a))/.132)**2,
    ((a+.49)/.068)**2+((v-.68)/.157)**2,((a-.59)/.093)**2+((v-.56)/.066)**2,
    ((a+2.55)/.18)**2+((v-.4)/.15)**2);
  const upper=a=>130+(cos(a)<0?13:0)*cos(a)**2+12*bell((abs(a)-.78)/.34)+6*bell((abs(a)-2.36)/.47)-7*sin(a)**6;
  function cloth(a,t){
    const c=cos(a),f=sin(a);
    const y=mix(111+5*sin(2*a+.94)+rag(a),upper(a),t);
    const q=.59*y+3.1*cos(2*a+.3)+1.6*f;
    const folds=sin(q)*.42+sin(2.1*q+.76)*.19+.23*sin(13*a+t*7);
    const border=bell((t-.97)/.035)+bell((t-.03)/.035);
    const p=bodyPoint(a,y,2.04+folds+.44*border);
    const marks=sin(y*.88-5*a)+sin(43*a+2*t)+sin(57*a-21*t);
    const stain=smooth((marks-1.32)*1.3)+.49*bell((hole(a,t)-1)/.85);
    return [...p,tint(linen,0x864532,stain*.84),.91+.14*folds+.12*border+.06*c,0,posture(y)];
  }
  rings(size(160,16),size(30,5),cloth,{cap:false,cut:(u,v)=>!small&&hole((u-.5)*2*PI,v)<1});
  for(const s of [-1,1]){
    bind('Chest');
    // Shoulder straps are broad fabric strips with two raised rolled hems.
    patch(size(16,3),size(28,9),(u,v)=>{
      const x=u*2-1;
      const [cx,cy,cz,nz,ny]=spline([[24,127,28,1,0],[26,140,24,1,0],
        [28,147,19,.89,.45],[29,152,12,.6,.8],[30,154.6,1,0,1],[30,151,-9,-.65,.74],
        [29,147,-15,-.94,.37],[27,141,-19,-1,0],[24,132,-16,-1,0]],v);
      const w=3.71+6.4*pow(abs(2*v-1),3);
      const pleat=.48*cos(3.2*x+.6*sin(12*v))+.5*bell((abs(x)-.85)/.1);
      const drape=pleat-.3*x-1.17*x*x;
      // Sink each end under the actual wavy neckline. In a lunge the
      // chest moves several centimetres relative to the belly.
      const f=Math.min(v,1-v),blend=smooth(f/.286);
      const a=s*(v<.5?.744+x*.195:2.39-x*.195);
      const [px,py,pz]=cloth(a,.78+Math.min(.22,f*3));
      const lift=(f<.04?-.72:1.04)+pleat;
      return [mix(px+sin(a)*lift,s*(cx+x*w),blend),mix(py+f*39,cy+ny*drape,blend),
        mix(pz+cos(a)*lift,cz+nz*(drape-2.84*x),blend),linen,.88+.2*pleat+.11*cos(x*8)];
    },{reverse:s<0});
  }
}

function waist({bind,stroke,rings,size}){
  bind(['Hips','Spine',.25]);
  // The unfastened top of the coveralls flares out beneath the knot.
  rings(size(80,16),size(21,4),(a,v)=>{
    const s=sin(a),c=cos(a),f=abs(s);
    const hem=78-8*f-6*sin(3*a)+1.15*sin(a*9)+.85*sin(27*a);
    const y=mix(hem,91-5*pow(Math.max(0,c),9),v);
    const folds=1.63*sin(13*a+v*3)+.79*sin(27*a-v*3)+.56*sin(8*a+v*6);
    const r=folds*pow(1-v,.55);
    return [s*(40+9*(1-v)+r),y,6+c*(31+6.6*(1-v)+r),tint(orange,rust,v*.69),.71+v*.28+.12*r];
  },{cap:false,cut:(u,t)=>abs(u-.5)<.087*(1-t)});
  for(const s of [-1,1]){
    const path=[[s*3,84,38.7,6.1],[s*17,87,36.71,9.12],[s*32,87,25,8.8],[s*37,87,3,7.4],
      [s*33,87,-10,7.8],[s*17,85,-23,7],[0,86,-25,7]];
    stroke(orange,path,24,28,.95,(t,a)=>{
      const rib=sin(5*a+11*t)+.47*sin(11*a-16*t);
      return [tint(orange,rust,.47-.42*rib),.96+.16*rib,1+.24*rib];
    });
    const tail=s>0?51:62;
    rings(size(26,6),size(20,5),(a,t,i,j)=>{
      const wr=sin(5*a+t*3)+.51*sin(9*a-5*t);
      const w=mix(7.7,3.8,t);
      const y=mix(tail+1.8*sin(a*3)+sin(7*a),85,t);
      return [s*(6+7*(1-t))+sin(a)*(w+wr),y,37+3*t+(w*.49+.75*wr)*cos(a),
        j>=size(4,1)&&j<=size(7,2)?reflector:orange,.89+.18*wr+.1*cos(a)];
    });
  }
  stroke(rust,[[-10,83,38,4],[-5,85,40,7.3],[1,84,40,7.2],[9,84,38,5]],30,30,1.24,
    (t,a)=>{
      const pleat=sin(t*16+2*a)+.45*sin(t*25-3*a);
      return [tint(orange,rust,.26-.25*pleat),.95+.19*pleat,1+.12*pleat];
    });
}

export function sculptBody(art){
  trunk(art);vest(art);waist(art);
}

function cone({rings,bind,size}){
  bind(['RightArm','Chest',.85]);
  // Creased flange, rolled edge and a jagged hollow spout. The torn corner
  // hangs over the enlarged shoulder, away from the head during the swing.
  const profile=[[-8,16,.47],[-3,23,.52],[-2.2,23.4,.95],[.6,23.6,1],[1.35,22.95,1.24],
    [1.01,21.5,1.04],[1.4,18.6,.79],[2,17,.66],[3,16.6,.85],[4.3,16.2,1.05],
    [11.8,13,1.05],[12,12.96,1],[12.35,12.82,1],[21,9.2,1],[21.4,9,1],[21.61,8.9,1],
    [27,6.8,1],[32,5.45,1.04],[32,4.81,.94],[31.7,4.4,.49],[17,8,.21],[12,9,.1]];
  const rows=size(profile,profile.filter((_,i)=>[0,2,4,7,10,11,14,15,17,19].includes(i)));
  rings(size(72,10),rows.length-1,(a,v,i,j)=>{
    const [height,radius,b]=rows[j],base=height<3;
    const dent=.43*sin(a*3)+.22*sin(a*5)-1.68*bell((a-.34)/.21);
    const tip=height>29,split=tip?(1*sin(4*a)+.47*sin(a*8)-2.66*bell((a-.5)/.14)):0;
    const fold=base?1.1*sin(a*5)+.5*sin(a*12)+2.4*bell((a-.95)/.33)-3.4*bell((a+.84)/.13)+2.5*bell(a/.64):0;
    const r=radius+dent*(base?1.6:tip?.38:.77);
    const x=r*shape(sin(a),base?.52:1),z=r*shape(cos(a),base?.52:1),y=height+fold+split;
    const scuff=sin(a*39+height*.81)*sin(a*22+height*.39);
    const clr=height>=12&&height<=21.4?0xeee9e7:height>28&&v>.89?rust:0xf46317;
    return [-50+.89*x-.456*y,161.5+.456*x+.89*y,10+z,tint(clr,0x632213,smooth((scuff-.69)*3)),
      b*(.94+.1*cos(a)+.033*sin(a*17))];
  });
}

function legs({small,bind,stroke,rings,size},s){
  const name=s<0?'Right':'Left',thigh=name+'Thigh',knee=name+'Knee',foot=name+'Foot';
  const pivot=y=>y>69?[thigh,'Hips',smooth((y-69)/18)]:[knee,thigh,smooth((y-39)/17)];
  const side=s*21;
  const panels=[[24,13.2,2],[27,17,2],[31,17.2,1.8],[34,14.9,1.7],[37,15.4,1.7],[41,17,3],
    [47,18,4],[53,18.3,4],[57,17.9,3.8],[60,19.5,2.1],[63,20.2,1.8],[67,20.4,1],[72,21.3,1],[81,21,0],[86,18,0]];
  const tear=(a,y)=>((a+.15*s+(y-47)*.034)/(s===1?.36:.49))**2+((y-47+3*s*sin(a*4))/(s===1?4.3:6.4))**2;
  const h=size(58,12);
  rings(size(66,8),h,(a,t,i,j)=>{
    const [e,r,d]=spline(panels,t);
    const y=e+sin(a*2*s+e*.064)*2.55+sin(a*7+s*.5)*.43;
    const wave=sin(a*6+y*.114)+.41*sin(a*9+y*.247);
    const fold=sin(.4*y+2.6*cos(a*s+.2))+.25*sin(y*.85+sin(a)*2.1);
    // A continuous inset under the torn cuff keeps the knee opaque even
    // at a grazing angle or a deep bend. The outer frayed lip curls out.
    const dist=tear(a,y)+.13*sin(45*a+y);
    const hem=bell((dist-1.23)/.33);
    const ridge=.62*wave+.86*fold+hem*1.65;
    const hole=small?0:1-smooth((dist-.82)/.32);
    const w=mix(r+ridge,r-2.9+.9*bell(dist/.5),hole);
    const stripe=j>=size(34,8)&&j<=size(39,9);
    const col=stripe?reflector:tint(orange,rust,clamp(.21-.18*wave-.32*fold+.27*hem));
    const pigment=tint(col,tint(0x84472d,skin,.93*bell(dist/.88)),hole);
    return [s*(22-t*4.86)+w*sin(a),y,d+w*cos(a),pigment,.91+.11*wave+.15*fold-.18*hem,0,pivot(y)];
  });
  bind(foot);
  const sol=[[0,12,20,7],[1,12.6,21,7.1],[4,12.7,21.5,7.1],[5,12.7,21.4,7],[6,12.13,21,7],[7,12.3,21.2,7],
    [10,12,20.8,7],[12.5,11.4,19.2,6],[14,10.6,17,5],[16,10.3,14,2],[18,10,12,1],
    [22,10.72,10.7,.63],[29,12,11,0],[32,11,10,0]];
  const profile=small?sol.filter((_,i)=>[0,2,4,6,8,10,13].includes(i)):sol;
  rings(size(34,8),profile.length-1,(a,v,i,j)=>{
    const [y,w,d,z]=profile[j],footZ=z+d*shape(cos(a),.78);
    const tread=.84*bell((footZ-3)/5)*smooth((6-y)/4);
    const seam=bell((footZ-15)/1.21);
    const col=y<5?0x2b2430:y<7?0x716356:footZ>16?0x52444a:0x3c3238;
    return [s*22+w*shape(sin(a),.72),y+tread,footZ,col,.94+.15*sin(y)-.36*seam,0,[foot,knee,smooth((y-14)/15)]];
  });
  if(!small){
    for(let i=0;i<5;i++){
      const dz=i*8-9;
      rings(12,2,(a,t)=>[s*22+(i===4?8:i===0?8.6:11.2)*shape(sin(a),.48),-.34+2.35*t,dz+2.27*shape(cos(a),.46),0x241e29]);
    }
    for(let i=0;i<3;i++){
      const y=14.1+2.65*i,z=18.6-2.95*i;
      for(const q of [-1,1])stroke(0x887058,[[side+q*7,y-1,z,.66],[side,y+1,z+2,.84],[side-q*7,y+2,z-2,.68]],7);
    }
  }
}

export function sculptOutfit(art){
  for(const s of [-1,1]){legs(art,s);sculptArm(art,s,flesh);}
  cone(art);
}
