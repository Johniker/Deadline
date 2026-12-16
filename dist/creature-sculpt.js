import * as T from './vendor/three.module.js';

// All pieces share one indexed surface, a palette and the same skeleton.
// Rings are built in bind space. A mobile crowd mesh uses fewer radial samples.
export function sculpt(joints,small){
  const pos=[],color=[],glow=[],ids=[],weights=[],indices=[],uv=[];
  const palette=new Map();
  let active=0,secondary=0,blend=0,light=0;
  function bind(name,second=name,fraction=0){
    active=joints[name];secondary=joints[second];blend=fraction;
    if(active==null||secondary==null)throw Error('Unknown joint '+name);
  }
  function point(x,y,z,c,value=1){
    if(!palette.has(c))palette.set(c,new T.Color(c));
    const tint=palette.get(c),i=pos.length/3;
    const a=value*(.96+.04*Math.sin(x*3.1+y*1.77+z*2.99));
    pos.push(x,y,z);
    color.push(tint.r*a,tint.g*a,tint.b*a);
    glow.push(light);
    uv.push((x+z*.43)/64,(y-z*.66)/64);
    ids.push(active,secondary,0,0);
    weights.push(1-blend,blend,0,0);
    return i;
  }
  function connect(prev,next,n,flip=false){
    for(let i=0;i<n;i++){
      const j=(i+1)%n,a=prev+i,b=prev+j,c=next+i,d=next+j;
      if(flip)indices.push(a,b,c,b,d,c);
      else indices.push(a,c,b,b,c,d);
    }
  }
  function cap(start,n,flip){
    for(let i=1;i<n-1;i++){
      if(flip)indices.push(start,start+i+1,start+i);
      else indices.push(start,start+i,start+i+1);
    }
  }
  // [elevation, half width, half depth, forward, sideways, value, joint override]
  function shell(c,x,rows,count=12,round=1){
    const n=small?Math.min(7,Math.max(4,Math.round(count*.45))):count;
    const shape=v=>Math.sign(v)*Math.pow(Math.abs(v),round);
    let last;
    for(const [y,w,d,z=0,dx=0,value=1,bone] of rows){
      if(bone)bind(...bone);
      const start=pos.length/3;
      for(let j=0;j<n;j++){
        const a=(j+.5)*Math.PI*2/n;
        point(x+dx+w*shape(Math.sin(a)),y,z+d*shape(Math.cos(a)),c,value*(.86+.14*Math.cos(a)));
      }
      if(last===undefined)cap(start,n,true);
      else connect(last,start,n,true);
      last=start;
    }
    cap(last,n,false);
  }
  // A convex sculpted plate, its outside edge darkened and its bevel catching light.
  function plate(c,outline,z,depth=2,bevel=.16,shine=0){
    let polygon=outline;
    let area=0,cx=0,cy=0;
    const n=outline.length;
    for(let i=0;i<n;i++){
      const [x,y]=outline[i],[a,b]=outline[(i+1)%n];
      area+=x*b-y*a;cx+=x/n;cy+=y/n;
    }
    if(area<0)polygon=[...outline].reverse();
    light=shine;
    let last;
    const rings=small?[[1,0,.7],[1-bevel,1,1.12]]:[[.96,-.7,.32],[1,0,.66],[1-bevel,.86,1.34],[1-bevel*1.3,1,.97]];
    for(const [f,d,m] of rings){
      const start=pos.length/3;
      for(const [x,y,dz=0] of polygon)point(cx+(x-cx)*f,cy+(y-cy)*f,z+dz+depth*d,c,m*(y>cy?1.12:.87));
      if(last===undefined)cap(start,n,true);
      else connect(last,start,n,true);
      last=start;
    }
    cap(last,n,false);
    light=0;
  }
  // Parallel transport keeps a swept tusk, tube or leaf from flipping at bends.
  function sweep(c,rows,count=8,flat=1,shine=0){
    light=shine;
    const n=small?Math.min(5,Math.max(3,Math.round(count*.45))):count;
    const pts=rows.map(([x,y,z])=>new T.Vector3(x,y,z));
    const axis=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(0,0,1);
    let last;
    for(let k=0;k<rows.length;k++){
      const [x,y,z,r,m=1]=rows[k],start=pos.length/3;
      axis.subVectors(pts[Math.min(k+1,rows.length-1)],pts[Math.max(k-1,0)]).normalize();
      if(Math.abs(b.dot(axis))>.985)b.set(0,1,0);
      a.crossVectors(b,axis).normalize();b.crossVectors(axis,a).normalize();
      for(let j=0;j<n;j++){
        const phi=j*Math.PI*2/n,ca=Math.cos(phi)*r,cb=Math.sin(phi)*r*flat;
        point(x+a.x*ca+b.x*cb,y+a.y*ca+b.y*cb,z+a.z*ca+b.z*cb,c,m*(.79+.26*Math.sin(phi)+.1*Math.cos(phi)));
      }
      if(last===undefined)cap(start,n,true);
      else connect(last,start,n,true);
      last=start;
    }
    cap(last,n,false);
    light=0;
  }
  function gem(c,x,y,w,h,z,depth=2,shine=0){
    plate(c,[[x-w,y],[x,y+h],[x+w,y],[x,y-h]],z,depth,.43,shine);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setAttribute('spark',new T.Float32BufferAttribute(glow,1));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.setIndex(indices);g.computeVertexNormals();
    return g;
  }
  return {bind,shell,plate,sweep,gem,finish,small};
}
