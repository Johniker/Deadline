// Silhouette, face planes and armour are authored in the rig's bind space.
const sides=[-1,1];
const black=0x110f1d,ivory=0xffebbe,gold=0xffbc47;
const mirror=(s,shape)=>shape.map(([x,y,...rest])=>[x*s,y,...rest]);

function gaze({plate,small},c,y,z,w=1){
  for(const s of sides){
    const lens=[[3,y],[16*w,y+4,-2],[14*w,y-1,-1],[6,y-4]];
    plate(black,mirror(s,[[1,y+1],[18*w,y+7,-2],[19*w,y-2,-2],[4,y-7]]),z-1,2);
    plate(c,mirror(s,lens),z+1,2,.14,2.4);
    if(!small)plate(0xfff7c8,mirror(s,[[5,y-.4],[14*w,y+2,-1],[8,y-2]]),z+3,1,.1,1.8);
  }
}

export function foundry(a,p){
  const {shell,sweep,plate,gem,bind,small}=a;
  const {tier:t,base,deep,trim,eyes,accent}=p;
  const brass=0xed9540,iron=0x647585;
  bind('Chest');
  // A dented boiler jacket around a furnace core.
  for(const s of sides){
    const half=mirror(s,[[1,147],[35,152,-6],[37,136,-6],[20,120,-2],[6,122]]);
    plate(accent,half,27,3,.18);
    if(!small){
      plate(iron,mirror(s,[[15,129],[33,143,-4],[38,139,-7],[23,122,-1]]),30,2);
      for(let j=0;j<3;j++)plate(deep,mirror(s,[[18+j*4,135],[20+j*4,135],[24+j*4,143],[22+j*4,143]]),31-j,1);
      sweep(deep,mirror(s,[[26,136,28,5],[33,124,27,5],[30,106,24,4],[22,104,11,4]]),10);
    }
    const tall=t===0?s===-1:t===2,count=t===2?2:1;
    for(let i=0;i<count;i++){
      const y=(tall?206:179)-i*16;
      const x=s*(34+i*13);
      shell(deep,x,[[134,8,8,-14],[y-5,8,8,-17],[y,6,6,-17]],10,.72);
      shell(t===1?eyes:accent,x,[[y-12,9,9,-17],[y-2,9,9,-17],[y+1,7,7,-17]],10,.7);
      if(!small){
        shell(iron,x,[[y-16,9,9,-17],[y-13,9,9,-17]],10);
        shell(black,x,[[y,6,6,-17],[y+2,6,6,-17]],10);
      }
    }
  }
  plate(deep,[[-17,142],[-14,119],[0,110],[14,119],[17,142],[0,149]],30,4);
  for(let i=0;i<3;i++){
    const y=122+i*7,w=7+2*i;
    plate(eyes,[[-w,y+2],[w,y+2],[w-1,y-2],[-w+1,y-2]],35,1,.08,1.45);
  }
  for(const s of sides){
    const f=s===1?'Left':'Right';
    bind(f+'Arm','Chest',.69);
    const top=167+t*4+(s===-1?3:0);
    shell(deep,s*48,[[129,21,24,2],[134,28,27,0],[140,27,27,0]],12,.58);
    shell(accent,s*48,[[136,27,26],[142,28,28],[top-8,25,26],[top,17,19,-2,-s*3,1.35]],14,t===2?.35:.66);
    plate(deep,mirror(s,[[28,top-5],[64,top-5,-2],[72,141,-4],[54,135],[29,142]]),25,3);
    plate(accent,mirror(s,[[31,top-7],[61,top-8,-2],[67,143,-4],[53,139],[33,145]]),29,2);
    if(t===1){
      for(let j=0;j<3;j++)sweep(trim,mirror(s,[[41+j*10,163,-3,7],[43+j*13,176,-1,5],[48+j*16,190-j*6,1,.2]]),8);
    }else if(t===2){
      plate(iron,mirror(s,[[26,top],[32,top+14],[60,top+12],[77,top-9],[71,top-16],[38,top-9]]),15,4);
      plate(eyes,mirror(s,[[34,top+8],[57,top+6],[61,top+2],[35,top+4]]),19,2,.1,1.2);
    }
    if(!small){
      for(let j=0;j<3;j++){
        const x=38+j*7;
        plate(deep,mirror(s,[[x,147],[x+5,147],[x+11,top-10],[x+6,top-10]]),32-j*.3,1,.07);
      }
      for(const x of [34,63])gem(trim,s*x,144,2,2,32);
    }
    bind('Chest');
    // Ribbed air hoses curl from the mask back to the collar.
    const hose=mirror(s,[[15,162,39,4],[26,156,39,4],[32,147,34,4],[38,144,28,4],[40,149,18,4]]);
    sweep(black,hose,10);
    if(!small)for(let k=0;k<hose.length-1;k++){
      const row=u=>hose[k].map((v,i)=>i===3?4.6:v+(hose[k+1][i]-v)*u);
      sweep(iron,[row(.12),row(.27)],10);
      sweep(iron,[row(.58),row(.73)],10);
    }
  }
  bind('Head');
  shell(iron,0,[[163,22,18,20],[178,26,22,19],[192,24,22,18],[201,15,16,16]],16,.67);
  shell(accent,0,[[183,27,24,20],[189,27,25,19],[201,21,20,16],[205,11,13,16]],16,t===2?.38:.73);
  plate(deep,[[-25,184],[-22,169],[-10,164],[10,164],[22,169],[25,184],[0,188]],43,3);
  if(t===2)plate(eyes,[[-19,180],[19,180],[15,175],[-15,175]],47,2,.15,2.2);
  else gaze(a,eyes,178,47,1.15);
  for(const s of sides){
    plate(accent,mirror(s,[[2,186],[19,195,-4],[28,189,-7],[24,182,-3],[3,180]]),46,2);
    plate(base,mirror(s,[[12,171],[23,175,-5],[21,156,-4],[14,151],[7,159]]),41,3);
    sweep(iron,mirror(s,[[17,161,39,9],[17,161,47,9],[17,161,51,7]]),12);
    if(!small){
      sweep(deep,mirror(s,[[17,161,51,6],[17,161,53,6]]),10);
      for(let i=-1;i<2;i++)plate(trim,mirror(s,[[13,160+i*3],[21,160+i*3],[21,161+i*3],[13,161+i*3]]),54,1);
    }
  }
  plate(deep,[[-5,174],[-13,159],[-7,148],[7,148],[13,159],[5,174]],48,5);
  for(let j=-1;j<2;j++)plate(t===1?eyes:brass,[[j*5-1.4,164],[j*5+1.4,164],[j*5+1,154],[j*5-1,154]],54,1,.12,.68);
  plate(trim,[[-4,203,-11],[-3,189],[3,189],[4,203,-11]],46,2);
  if(t===1){
    for(let i=0;i<(small?2:5);i++)sweep(eyes,[[0,197,31-i*8,6],[0,210,29-i*8,5],[0,218,23-i*8,.3]],6,.75,.44);
  }
}

export function jackal(a,p){
  const {shell,sweep,plate,gem,bind,small}=a;
  const {tier:t,base,deep,trim,eyes,accent}=p;
  bind('Chest');
  if(t===2){
    // Gilded sun wheel with rays surrounding the ears.
    const ring=(r,k)=>Array.from({length:small?17:33},(_,i)=>{
      const phi=i*Math.PI*2/(small?16:32);
      return [r*Math.cos(phi),182+r*Math.sin(phi),-18,k];
    });
    sweep(gold,ring(52,4.2),8,1,.32);
    if(!small)sweep(accent,ring(47,1.5),6);
    for(let j=-4;j<=4;j++){
      const phi=j*.32;
      sweep(gold,[50,56,66+(j%2===0?6:0)].map((r,i)=>[r*Math.sin(phi),182+r*Math.cos(phi),-17,[2,5,.25][i]]),5,.6);
    }
  }
  for(const s of sides){
    bind('Chest');
    for(let i=0;i<(small?3:5);i++){
      const y=146-i*7,w=40-i*2;
      plate(i%2?accent:gold,mirror(s,[[0,y+9],[w,y+22,-13],[w-1,y+10,-10],[12,y-5],[0,y-7]]),29-i*.8,3,.18);
    }
    bind((s>0?'Left':'Right')+'Arm','Chest',.73);
    for(let i=0;i<(small?2:4);i++){
      const y=160-i*8,h=[11,23,15][t]-i*3,x=76-i*4;
      plate(i%2?gold:accent,mirror(s,[[22,y],[34,y+10],[55,y+9],[x,y+h,-9],[x-8,y-3,-3],[43,y-11]]),21,3);
      if(!small)plate(base,mirror(s,[[37,y+5],[56,y+5],[x-2,y+h-3,-9],[61,y-1],[43,y-6]]),25,1);
    }
    gem(gold,s*43,145,12,16,28,3);
    gem(accent,s*43,145,8,12,32,3,.3);
    if(t===1)sweep(trim,mirror(s,[[43,153,6,11],[61,173,4,8],[66,190,2,5],[65,203,2,.4]]),9);
    bind('Head');
    const tip=t===1?42:t===2?31:35;
    plate(gold,mirror(s,[[9,191],[tip,232,-6],[tip+1,204,-5],[25,182]]),19,4);
    plate(deep,mirror(s,[[13,192],[tip-1,226,-6],[tip-3,203,-3],[25,188]]),24,2);
    plate(accent,mirror(s,[[18,196],[tip-4,219,-4],[tip-6,205,-2],[24,192]]),27,1);
    plate(accent,mirror(s,[[18,195],[29,183,-3],[32,150,-3],[19,134,1],[16,162]]),33,3);
    for(let j=0;j<(small?2:5);j++){
      const y=151+j*7;
      plate(gold,mirror(s,[[18,y+3],[30,y,-4],[30,y+3,-4],[18,y+6]]),37,1);
    }
  }
  bind('Chest');
  gem(gold,0,128,15,19,32,4);
  gem(accent,0,128,11,16,37,4);
  gem(eyes,0,128,5,9,42,2,1.25);
  bind('Head');
  shell(deep,0,[[156,9,12,28],[166,17,17,28],[180,22,20,22],[194,18,17,19],[201,12,12,17]],14,.83);
  gaze(a,eyes,179,42);
  for(const s of sides){
    plate(trim,mirror(s,[[1,185],[19,192,-5],[24,190,-6],[14,185,-2],[4,181]]),44,2);
    plate(gold,mirror(s,[[6,172],[17,175,-2],[23,182,-5],[17,168,-2],[9,166]]),43,2);
    sweep(ivory,mirror(s,[[9,166,51,2.7],[10,160,52,2],[9,153,52,.2]]),6);
    if(!small)for(let j=0;j<3;j++)sweep(ivory,mirror(s,[[10,165,47-4*j,1.5],[10,160,47-4*j,.16]]),5);
  }
  bind('Jaw');
  shell(deep,0,[[149,6,9,42],[154,10,15,42],[160,11,15,42]],10);
  plate(gold,[[-8,156],[-4,145],[0,138],[4,145],[8,156]],54,2);
  bind('Head');
  sweep(base,[[0,175,35,11],[0,169,44,12],[0,167,55,10],[0,167,61,7]],12,.75);
  plate(black,[[-10,171],[-5,164],[0,162],[5,164],[10,171],[0,174]],62,3);
  plate(gold,[[-15,196],[0,204],[15,196],[0,176]],41,3);
  gem(accent,0,192,7,11,45,2,.32);
  if(t>0)gem(gold,0,207,4,10,34,3);
}

export function glacier(a,p){
  const {sweep,shell,plate,bind,gem,small}=a;
  const {tier:t,base,deep,trim,eyes,accent}=p;
  const fur=0xc0dded;
  for(const s of sides){
    bind('Chest');
    for(let i=0;i<(small?2:5);i++){
      const x=6+i*7,y=146+i*2;
      sweep(i%2?fur:0xe9f9ff,mirror(s,[[x,y+12,14,9,.62],[x+5,y,26,12],[x+6,y-13,28,8],[x+3,y-29,29,.28,1.3]]),7,.54);
    }
    bind((s>0?'Left':'Right')+'Arm','Chest',.76);
    for(let i=0;i<(small?3:6);i++){
      const x=32+i*(small?13:7),h=(i%2?180:190)-i*3+t*4;
      sweep(i%2?accent:0x81d8f8,mirror(s,[[x,144,2,9,.32],[x+6,161,4,11],[x+10,h-7,1,7,1.3],[x+19,h+6,-2,.2,1.65]]),5,.8,.24);
    }
    for(let i=0;i<(small?2:6);i++){
      const x=31+i*(small?17:6.5),y=158-i*1.6;
      sweep(i%2?fur:0xf9fcff,mirror(s,[[x,y,12,10,.61],[x+6,y-8,20,11],[x+12,y-17,21,8],[x+14,y-34+i,22,.35]]),7,.58);
    }
    bind('Head');
    if(t===1){ // Heavy ram curl
      sweep(deep,mirror(s,[[13,184,14,11],[25,201,15,12],[42,205,15,12],[54,193,20,10],[55,175,26,8],[46,167,34,6],[38,174,42,3],[40,182,45,.4]]),12);
      if(!small)for(let i=0;i<5;i++){
        const angle=i*.46-.55;
        const row=u=>[s*(35+20*Math.sin(u)),185+20*Math.cos(u),16+u*5,12.7-2*i/3];
        sweep(accent,[row(angle),row(angle+.09)],12,.96);
      }
    }else{
      const k=t===2?1:.72;
      const antler=rows=>sweep(t===2?ivory:0x9ec5df,rows.map(([x,y,z,r,m])=>[x*s,188+(y-188)*k,z,r,m]),9);
      antler([[13,184,19,10,.46],[30,194,16,8],[46,203,12,6],[53,219,9,4],[54,240,6,.22,1.46]]);
      antler([[32,197,17,5],[37,215,22,4],[34,230,25,.22]]);
      if(t===2){
        antler([[48,207,12,5],[65,220,16,3],[70,233,22,.3]]);
        antler([[39,202,13,4],[47,213,23,3],[49,227,29,.25]]);
      }
    }
    for(let j=0;j<(small?1:4);j++){
      const x=19+j*3;
      sweep(j%2?fur:0xe9faff,mirror(s,[[x,185-j*6,24,7,.55],[x+5,175-j*6,32,8],[x+7,155-j*7,34,.1,1.1]]),8,.65);
    }
  }
  bind('Chest');
  gem(deep,0,129,19,26,34,4);
  gem(accent,0,130,13,23,39,4,.27);
  gem(eyes,0,130,6,14,44,2,1.8);
  bind('Head');
  shell(trim,0,[[156,9,11,30],[161,13,13,29],[176,17,19,24],[185,23,20,22],[198,16,18,19],[203,7,11,17]],15);
  for(const s of sides){
    plate(deep,mirror(s,[[2,181],[15,188],[23,180,-5],[17,169,-3],[7,166]]),43,2);
    plate(ivory,mirror(s,[[2,182],[17,192,-3],[27,194,-6],[19,184,-3],[4,178]]),45,2);
    plate(trim,mirror(s,[[12,168],[24,178,-6],[17,159,-2],[10,154]]),43,2);
    sweep(ivory,mirror(s,[[11,163,43,4],[13,151,46,3],[11,142,51,.1]]),8);
    if(!small)for(let i=0;i<3;i++)sweep(ivory,mirror(s,[[2+i*3,160,47,1.65],[2+i*3,154+i,47,.2]]),6);
  }
  gaze(a,eyes,177,46);
  plate(ivory,[[-6,183],[0,194],[6,183],[11,162],[0,159],[-11,162]],47,3);
  plate(deep,[[-5,164],[0,174],[5,164],[0,165]],51,1.4);
  gem(accent,0,194,5,10,46,2,.48);
  bind('Jaw');
  plate(base,[[-12,157],[-9,147],[0,140],[9,147],[12,157]],41,3);
  for(const s of sides)sweep(fur,mirror(s,[[4,150,39,7],[7,138,41,5],[5,119,42,.35]]),7,.6);
}

export function grove(a,p){
  const {sweep,plate,bind,gem,small}=a;
  const {tier:t,base,trim,deep,eyes,accent}=p;
  const wood=p.night?0x483955:0x9b5431,leaf=p.night?0x245d78:0x43b968;
  function frond(s,x,y,z,dx,dy,w,c,vein=false){
    const row=(v,r,m)=>[s*(x+dx*v),y+dy*v+Math.sin(v*Math.PI)*8,z+v*5,r,m];
    sweep(c,[row(0,w*.31,.33),row(.42,w,1.08),row(.71,w*.74,1.26),row(1,.22,1.45)],small?5:8,.37);
    if(!small&&vein){
      sweep(p.night?trim:0xd2df62,[0,.4,.7,.95].map((v,i)=>{const a=row(v,1.35-v,1);a[2]+=[1,.37*w,.3*w,.5][i];return a;}),5);
    }
  }
  function bloom(s,x,y,z,r){
    for(let i=0;i<6;i++){
      const theta=i*Math.PI/3;
      const row=(u,w)=>[s*(x+r*u*Math.cos(theta)),y+r*u*Math.sin(theta),z+u*5,w*r];
      sweep(p.night?(i%2?accent:0x875adb):i%2?0xf6425a:0xff9358,[row(0,.15),row(.62,.42),row(1,.04)],6,.52);
    }
    gem(eyes,s*x,y,6,6,z+5,4,1.12);
  }
  for(const s of sides){
    bind('Chest');
    for(let j=0;j<(small?2:4);j++){
      const y=116+j*9;
      sweep(j%2?wood:p.night?base:0xb76c37,mirror(s,[[4,y-8,26,6,.56],[19,y,29,7],[31,y+6,23,5],[37,y+12,17,.4]]),7,.58);
    }
    bind((s===1?'Left':'Right')+'Arm','Chest',.76);
    for(let j=0;j<(small?3:7);j++){
      const angle=(j/(small?2:6))*1.65-.57;
      frond(s,36,149,7+j*2,53*Math.cos(angle),48*Math.sin(angle),11,j%2?leaf:base,j%2);
    }
    frond(s,34,158,24,34,-27,13,p.night?accent:0x71be40,true);
    if(t>0)bloom(s,49,157,31,t===1?22:14);
    else frond(s,42,156,15,23,42,10,accent,true);
    if(t===2){
      sweep(wood,mirror(s,[[29,150,1,12],[42,181,4,9],[64,202,0,5],[69,223,-4,.4]]),8);
      frond(s,53,191,1,26,24,8,leaf);
    }
    bind('Head');
    for(let j=0;j<(small?2:5);j++){
      const v=j/(small?1:4);
      frond(s,5+v*16,187,6+v*11,9+v*39,41+t*8-v*40,10+3*v,j%2?leaf:accent,true);
    }
    if(!small)for(let j=0;j<3;j++){
      const x=18+5*j;
      sweep(j%2?leaf:base,mirror(s,[[x,179,25,5],[x+9,162,28,5],[x+10,147-j*5,33,3],[x+6,135-j*5,34,.3]]),7);
    }
    plate(wood,mirror(s,[[0,197],[21,199,-5],[30,182,-6],[19,158,-3],[0,144]]),39,5);
    plate(trim,mirror(s,[[0,184],[25,195,-4],[28,190,-5],[4,179]]),46,2);
    plate(base,mirror(s,[[7,169],[25,180,-4],[20,163,-2],[9,156]]),46,2);
    if(!small)for(let j=0;j<3;j++)plate(accent,mirror(s,[[11,166-j*4],[21,173-j*4,-3],[20,170-j*4,-2],[11,164-j*4]]),49,1);
    sweep(ivory,mirror(s,[[12,154,40,6,.45],[21,152,46,5.5],[28,158,49,4.2],[32,170,51,2.4],[31,179,52,.1]]),10);
  }
  bind('Chest');
  gem(deep,0,129,14,19,34,3);
  gem(eyes,0,129,9,13,38,3,1.1);
  if(t===2)bloom(1,0,130,39,18);
  bind('Head');
  gaze(a,eyes,177,47);
  gem(trim,0,192,10,13,44,2);
  gem(accent,0,193,6,9,48,2,.51);
  plate(wood,[[-4,179],[4,179],[8,163],[0,159],[-8,163]],51,4);
  plate(black,[[-13,160],[-8,147],[0,143],[8,147],[13,160]],45,2);
  for(let i=-2;i<=2;i++)sweep(ivory,[[4*i,160,48,2.2],[4*i,154-Math.abs(i),49,.24]],5);
  bind('Jaw');
  plate(trim,[[-14,151],[-8,140],[0,136],[8,140],[14,151],[0,147]],46,2);
}
