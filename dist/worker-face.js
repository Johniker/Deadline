import {sin,cos,abs,bell,exp,mix,pow,shape,sqrt,smooth,clamp,tint,PI,spline} from './worker-surface.js?v=0.35';

const pale=0xc6b874,skin=0xb3a660,bruise=0x875340;
// All distances below are in cm. Parameter q runs from one mouth corner to
// the other. The teeth, gums, lips and mandibular skin share this profile.
const half=.776,cheek=14.45;
function grin(q){
  const upper=161.5+.72*q*q-.88*q+.38*exp(-q*q*26);
  const gap=(10.35-.46*q)*(1-smooth(abs(q)**1.55));
  const z=29+18.9*cos(q*half);
  return [cheek*sin(q*half),upper,upper-gap,z];
}

// Use the very same sphere to form the lid and the globe. This keeps the
// corners of the visible iris inside the eyelids, including in profile.
const eyeRadius=4.34;
function globe(dx,dy){
  return 40.55+sqrt(Math.max(0,eyeRadius**2-dx**2-dy**2));
}

function eyes({patch,size,small}){
  for(const s of [-1,1]){
    const radius=small?[.05,.48,.89,1.54,2.82,4.28]:[.022,.33,.495,.56,.63,.94,1.19,1.45,1.54,1.63,1.95,2.31,2.81,3.32,3.75,4.1,4.325];
    patch(size(64,9),radius.length-1,(u,v,i,j)=>{
      const h=u*2*PI,r=radius[j],cx=sin(h),cy=cos(h);
      const aim=smooth(1-r/eyeRadius);
      // One shared line of sight, subtly converging towards the player.
      const dx=cx*r-(.5+s*.12)*aim,dy=cy*r+.19*aim;
      const glint=bell((dx+.94)/.28)*bell((dy-.82)/.32);
      const fibres=sin(31*h+.8*r)+.5*sin(46*h-2*r);
      const lit=small?smooth((r-.45)/.4)*(1-smooth((r-1.57)/.79)):smooth((r-.485)/.19)*(1-smooth((r-1.18)/.42));
      const sclera=tint(0x9d6133,0x2d1e1a,smooth((r-1.52)/1.69));
      const iris=tint(0xff840a,0xffec59,clamp(1.6-r*.93+.27*fibres-.35*cy));
      const base=r<.61?0x2a1812:tint(sclera,iris,lit);
      return [s*6.79+dx,169.28+dy+s*.14,globe(dx,dy),
        tint(base,0xfffce5,glint),1-.26*v,1.24*lit+2*glint];
    },{loop:true});
  }
}

function skull({bind,rings,size,small}){
  bind('Head');
  const chinSteps=size(17,3),cavitySteps=size(14,5),browSteps=size(78,11);
  const last=chinSteps+cavitySteps;
  rings(size(196,30),last+browSteps,(a,v,i,j)=>{
    // Concentrate the crowd mesh around the brow, lids and lip line.
    if(small)a-=.38*sin(a);
    const s=sin(a),c=cos(a),front=smooth((c-.2)/.5);
    const q=Math.max(-1,Math.min(1,a/half)),[,top,bottom]=grin(q);
    const edge=smooth((half-abs(a))/.32);
    let y,z,x,m=1,col=skin,jaw=0;
    if(j<=chinSteps){
      const f=j/chinSteps;
      y=mix(143,bottom,f);
      const [rx,rz,cz]=spline([[3,5,34],[8.6,10.6,33.8],[11.3,14,32.4],[13.2,15.9,30.2],[cheek,18.9,29]],f);
      x=rx*s;
      const cleft=bell(x/1.35)*bell((f-.44)/.28);
      z=cz+rz*c+front*(1.9*bell((f-.47)/.22)-.9*cleft+1.28*bell((f-.93)/.09));
      m=.65+.35*f+.23*bell((f-.49)/.19)-.3*cleft-.3*bell((f-.76)/.065);
      col=tint(skin,bruise,.83*edge*smooth((f-.86)/.13));
      jaw=smooth((c+.48)/.88)*(1-smooth((f-.72)/.28)*(1-edge));
    }else if(j<=last){
      const t=(j-chinSteps)/cavitySteps;
      y=mix(bottom,top,t);
      const mask=smooth((half-abs(a))/.12);
      x=cheek*s;
      const gum=bell((t-.155)/.105)+bell((t-.845)/.105);
      z=29+18.9*c-mask*(3.35*pow(sin(PI*t),.61)+2.55*sin(PI*t)**2-.86*gum);
      col=tint(skin,tint(0x210e12,0x8e4732,clamp(gum+.37*bell((t-.27)/.12))),mask);
      m=1-mask*(.64-.38*gum);
      jaw=edge*(1-smooth((t-.18)/.57));
    }else{
      const t=(j-last)/browSteps;
      y=mix(top,187,t);
      const [rx,rz,cz]=spline([[cheek,18.9,29],[15.4,18.6,28.6],[15.9,18.9,27.7],[15.5,18.5,27.9],[14.5,17.4,27.8],[11,14,28],[3,4,28]],t);
      x=rx*s;
      const r=abs(x),side=Math.sign(x),eyeLine=169.28+.278*(r-6.79)+side*.14;
      const socket=bell((r-6.8)/4.7)*bell((y-eyeLine)/3.12);
      const arch=bell((r-6.45)/5.4)*bell((y-eyeLine-2.95-.17*(r-6.45))/2.17);
      const ridge=bell((r-10.4)/3.4)*bell((y-166)/2.3);
      const sneer=bell((r-5.7-(165-y)*1.15)/.64)*bell((y-163)/3.2);
      const cheekFold=bell((r-7.15-(165-y)*1.1)/1.16)*bell((y-163)/3.14);
      const fold=bell((r-1.18-.6*(y-172))/.52)*bell((y-174)/3.1);
      const rows=sin(y*3.1-.085*x*x+sin(x*1.63)*.21)*bell((y-176.7)/3.21)*bell(x/9.3);
      const lip=bell((t-.032)/.033)*edge;
      const start=smooth(t*12);
      z=cz+rz*c+front*(lip+start*(5.24*arch-4.1*socket+2.81*ridge-1.11*sneer+.98*cheekFold-.96*fold+.31*rows));
      m=.96+front*(.14*arch-.56*socket+.16*ridge-.58*sneer+.16*cheekFold-.32*fold+.22*rows);
      col=tint(skin,pale,front*(arch+.62*ridge));
      col=tint(col,0x402420,socket*front*1.6);
      col=tint(col,bruise,front*(lip*.86+.82*sneer+.77*bell((r-12)/2.5)*bell((y-166)/1.1)));

      // One sculpt from the inner tear duct to the temple. The lower lid
      // rolls outward. A deeper brow overhangs the upper part of the iris.
      const dx=r-6.79,dy=y-eyeLine;
      const orbit=Math.hypot(dx/(small?3.92:3.34),dy/(dy>0?(small?2.1:1.38):(small?2.34:1.83)));
      const influence=(1-smooth((orbit-1.05)/.69))*front;
      const rim=bell((orbit-1.21)/.18);
      const socketZ=globe(dx,y-169.28-side*.14);
      const eyelid=socketZ+1.65*(smooth((orbit-.78)/.42)-.5)+.57*rim;
      z=mix(z,eyelid,influence);
      col=tint(col,tint(0x3e231d,0xb0834d,.62*rim),influence);
      m+=front*(.29*rim-.16*bell((orbit-1.56)/.09));
      const wrinkle=bell((r-11.4)/2)*bell((y-169.21-.1*r)/2.1);
      const crow=sin(4.6*y-.74*r+.26*sin(x*3))*wrinkle*front;
      z+=.13*crow;m+=.13*crow;
      // Stubble follows the skull. The sideburn and nape are part of the skin.
      const hairline=165+11.7*c+8*abs(s)+.45*sin(a*8);
      const fade=smooth((y-hairline)/8.5);
      col=tint(col,0x413029,fade*(.87+.09*sin(109*a)));
      m+=fade*(.058*cos(132*a+2*y));
    }
    const age=.08*sin(1.7*x-.9*y)*sin(2.4*y+.8*z)+.053*sin(x*2.7+y+z);
    return [x,y,z,tint(col,0x744436,clamp(age*2)),m*(.84+.16*c+age),0,['Head','Jaw',jaw]];
  });
}

function bite({bind,rings,small,size}){
  // Rounded enamel crowns taper back into the gums, inside the lip envelope.
  // Lower teeth follow exactly the same hinge as the lower edge of the opening.
  for(const lower of [false,true]){
    bind(lower?'Jaw':'Head');
    const count=size(9,6);
    for(let i=0;i<count;i++){
      const n=(i+.5)/count*2-1;
      const centre=.89*n+(lower?.012:-.008);
      const baseHeight=(lower?2.96:3.4)+.61*sin(i*7.7)+(i===2||i===6?.47:0);
      const width=(lower?.81:.85)/count;
      const section=small?[[.68,0],[1,.59],[.64,1]]:[[.55,0],[.9,.25],[1,.54],[.95,.84],[.75,.97],[.48,1]];
      rings(size(12,4),section.length-1,(a,v,k,j)=>{
        const [r,t]=section[j];
        const q=centre+width*(shape(sin(a),.73)*r+.16*sin(i*2.3)*t);
        const [x,up,lo,z]=grin(q);
        const h=Math.min((up-lo)*.43,baseHeight*(1-.38*n*n));
        const y=(lower?lo:up)+(lower?1:-1)*mix(-.5,h,t);
        const depth=z-2.02+.55*sin(PI*t)+.93*shape(cos(a),.78)*r;
        const colour=tint(i%3===0?0xd4a358:0xf3cb85,0x653422,pow(1-t,2));
        return [x,y,depth,colour,.52+.58*sqrt(t)];
      });
    }
  }
}

function features({bind,stroke,rings,size,small}){
  bind('Head');
  for(const s of [-1,1]){
    const path=(c,p,n=10,depth=1)=>stroke(c,p.map(([x,...r])=>[x*s,...r]),n,undefined,depth);
    path(0xa5834d,[[13.2,161,29,.92],[16.4,164,28.7,2.38],[17.7,169,27.2,3.38],[16.7,172,26,2.5],[14.7,173.1,26,.36]],11,.75);
    if(!small){
      path(0x603824,[[16,164.8,30.6,.14],[17.9,168.3,29.3,1.66],[17.9,170.8,28.6,.37]],10,.52);
      path(0xc9a26a,[[15.9,164,30.47,.22],[19.4,167,29,.82],[19.5,171,28,.76],[17.46,172.3,28,.62],[15.8,171.1,28.8,.24]]);
    }
  }
  const nose=[[162.1,.55,.68,48.2],[163.25,2.1,1.81,48.35],[164.75,3.62,2.6,48.05],[166.2,2.91,2.42,47.98],[168.2,2.1,2.17,47.34],[171.5,1.94,1.74,46.28],[174.1,1.55,.62,46.1]];
  rings(size(27,8),size(21,5),(a,t)=>{
    const [y,w,d,z]=spline(nose,t);
    return [w*sin(a)+.43*sin(PI*t),y,z+d*cos(a),tint(0xbc874a,pale,t),.67+.55*sin(PI*t)];
  });
  for(const s of [-1,1]){
    stroke(0xba9355,[[s*1.36,163.7,48,.52],[s*3.26,164.4,47.61,1.74],[s*4.3,165.04,46.08,.64]],12);
    stroke(0x351b19,[[s*1.58,163.1,49.12,.1],[s*2.58,163.72,49.2,.61],[s*3.67,164.46,49,.24]],8,8,.55);
  }
}

function quiff({bind,rings,stroke,size,small}){
  bind('Head');
  // One continuous swept crest. Its width rolls with the spine of the
  // wave, while comb lines flow from the widow's peak to the outer curl.
  // Explicit inner and outer rails keep the inside of the bend from
  // folding through itself. Each row is left XY, right XY, centre Z, depth.
  const profile=[
    [-6.4,177,6.8,177,30.2,10.89],[-10.6,181,11.55,180.8,29.3,14.4],
    [-12.5,184.6,13.3,186,28.46,15.46],[-13.09,187.54,12.58,191.84,28.31,14.8],
    [-14.45,190.5,9.43,196.8,28.06,13.23],[-16.35,193.45,4.0,200.3,27.7,10.72],
    [-19.07,195.33,-3.36,203.5,27.72,8.05],[-22.4,196.71,-11.75,206.5,28.2,6.28],
    [-26.1,197.08,-20.3,205.69,29.32,4.53],[-29.2,196.17,-27.1,201.6,30.43,2.4],
    [-30.47,194.28,-30.68,194.64,30.11,.16]
  ];
  let section;
  rings(size(144,12),size(52,10),(a,t,i)=>{
    if(i===0)section=spline(profile,t);
    const [lx,ly,rx,ry,z,d]=section;
    const phi=a+.14*sin(t*5.5)+.47*t;
    const secondary=sin(7*phi+2.7*t)+.64*sin(12*phi-4*t);
    const strands=.62*sin(36*phi+5*t)+.37*cos(59*phi-11*t);
    const ridge=1+.031*secondary+.009*strands;
    const fore=cos(a),across=.5+.5*sin(a)*ridge;
    const root=bell(t/.118)*(1.36*abs(sin(a))-1.48*fore);
    const glint=bell((t-.337+.045*sin(a*3))/.076)+.64*bell((t-.73-.03*cos(a*3))/.064);
    const shade=clamp(.24+.175*secondary+.18*strands+.38*glint-.19*bell(t/.126));
    return [mix(lx,rx,across),mix(ly,ry,across)+root,z+d*fore*ridge,
      tint(0x26171a,0x965c42,shade),.89+.15*strands+.22*glint];
  });
  // Only tips that break the silhouette are separate, with their roots
  // buried in the main lock and a diminishing radius through the last curl.
  const flyaways=[
    [[7,185,32,.14],[12.4,191,34,1.65],[13.62,196,33,1.07],[11.8,201,30,.86],[7.6,201,28,.52],[6.9,198,28,.05]],
    [[-4,188,37,.22],[-10,195,36,2.38],[-16,202,31,1.84],[-23,204,28,.7],[-28,201,27,.27],[-30,198,26,.046]],
    [[-7,193,32,.23],[-15,196,34,1.6],[-22,196,36,.96],[-27,194,36,.56],[-29,193,34,.37],[-29,191,32,.05]],
    [[-3,186,38,.22],[.9,192,39,1.73],[1.14,197,36,.9],[-1,201,32,.38],[-4,202,28,.062]]
  ];
  for(const path of (small?[flyaways[0],flyaways[2]]:flyaways)){
    stroke(0x40252a,path,12,25,.94,(t,a)=>[tint(0x24151b,0x805039,.49+.32*sin(4*a+1.6*t))]);
  }
}

export function sculptFace(art){
  skull(art);
  bite(art);
  eyes(art);
  features(art);
  quiff(art);
}
