import * as T from './vendor/three.module.js';

// Curved patches in the common bind space. A vertex is [x,y,z,paint,value,
// emissive,bone]. Periodic patches share seam vertices, even across skin weights.
export const {sin,cos,abs,pow,exp,PI,sqrt}=Math;
export const clamp=x=>Math.min(1,Math.max(0,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=x=>clamp(x)**2*(3-2*clamp(x));
export const bell=x=>exp(-x*x);
export const shape=(v,e)=>Math.sign(v)*pow(abs(v),e);
export function tint(a,b,t){
  t=clamp(t);
  return (Math.round(mix(a>>16,b>>16,t))<<16)|(Math.round(mix(a>>8&255,b>>8&255,t))<<8)|Math.round(mix(a&255,b&255,t));
}

// Uniform cubic interpolation through authored profiles. End slopes are one-sided.
export function spline(rows,t){
  const q=clamp(t)*(rows.length-1),i=Math.min(Math.floor(q),rows.length-2),u=q-i;
  const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[i+1],d=rows[Math.min(rows.length-1,i+2)];
  return b.map((val,k)=>val+.5*u*((c[k]-a[k])+u*((2*a[k]-5*val+4*c[k]-d[k])+u*(3*(val-c[k])+d[k]-a[k]))));
}

export function surface(joints,small){
  const pos=[],color=[],ids=[],weights=[],uv=[],spark=[],indices=[];
  const rgb=Array.from({length:256},(_,i)=>T.ColorManagement.colorSpaceToWorking(new T.Color(i/255,0,0),T.SRGBColorSpace).r);
  let group='Hips';
  const size=(n,m)=>small?m:n;
  function bind(name){group=name;}
  let transform;
  function space(fn){transform=fn;}
  function point([x,y,z,c,value=1,glow=0,bone=group]){
    if(transform)[x,y,z]=transform(x,y,z);
    const [a,b=a,t=0]=typeof bone==='string'?[bone]:bone;
    if(joints[a]==null||joints[b]==null)throw Error('Missing joint '+a+' / '+b);
    ids.push(joints[a],joints[b],0,0);
    weights.push(1-clamp(t),clamp(t),0,0);
    pos.push(x,y,z);
    color.push(rgb[c>>16]*value,rgb[c>>8&255]*value,rgb[c&255]*value);
    spark.push(glow);
    uv.push((x+z*.63)/74,(y-z*.53)/74);
  }
  function patch(w,h,sample,{loop=false,reverse=false,cap=false,cut}={}){
    const stride=loop?w:w+1,first=pos.length/3;
    const tri=reverse?(a,b,c)=>indices.push(a,c,b):(a,b,c)=>indices.push(a,b,c);
    for(let j=0;j<=h;j++){
      for(let i=0;i<stride;i++)point(sample(i/w,j/h,i,j));
    }
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      if(cut?.((i+.5)/w,(j+.5)/h,i,j))continue;
      const a=first+j*stride+i,b=first+j*stride+(i+1)%stride;
      tri(a,b,a+stride);tri(b,b+stride,a+stride);
    }
    if(cap)for(let i=1;i<w-1;i++){
      tri(first,first+i+1,first+i);
      const top=first+h*stride;
      tri(top,top+i,top+i+1);
    }
  }
  function rings(w,h,fn,opts){
    patch(w,h,(u,v,i,j)=>fn((u-.5)*2*PI,v,i,j),{loop:true,cap:true,...opts});
  }
  // Parallel-transport the section round a curved stroke. The first section's
  // depth axis can be fixed, e.g. to put the nail on the back of a finger.
  function stroke(col,rows,n=8,steps=(rows.length-1)*3,flat=1,texture=null,axis=[0,0,1]){
    const h=small?rows.length-1:steps,w=small?Math.min(5,Math.max(3,Math.floor(n*.32))):n;
    const points=Array.from({length:h+1},(_,i)=>small?rows[i]:spline(rows,i/h));
    const at=i=>new T.Vector3().fromArray(points[Math.max(0,Math.min(h,i))]);
    const front=new T.Vector3(...axis),across=new T.Vector3();
    rings(w,h,(a,t,i,j)=>{
      if(!i){
        const along=at(j+1).sub(at(j-1)).normalize();
        if(abs(along.dot(front))>.998)front.set(0,1,0);
        across.crossVectors(along,front).normalize();
        front.crossVectors(across,along).normalize();
      }
      const [x,y,z,r,v=1]=points[j],s=sin(a),c=cos(a);
      const [pigment=col,shade=1,radius=1,light=0]=texture?.(t,a,s,c)??[];
      const u=s*r*radius,b=c*r*flat*radius;
      return [x+across.x*u+front.x*b,y+across.y*u+front.y*b,z+across.z*u+front.z*b,
        pigment,v*shade*(.91+.09*c),light];
    });
  }
  function polygons(vertices,faces,reverse=false){
    const first=pos.length/3;
    for(const p of vertices)point(p);
    for(const face of faces){
      for(let j=1;j<face.length-1;j++){
        indices.push(first+face[0],first+face[reverse?j+1:j],first+face[reverse?j:j+1]);
      }
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    for(const [key,data,n] of [['position',pos,3],['color',color,3],['spark',spark,1],['uv',uv,2],['skinWeight',weights,4]]){
      g.setAttribute(key,new T.Float32BufferAttribute(data,n));
    }
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
    g.setIndex(indices);g.computeVertexNormals();
    return g;
  }
  return {small,size,bind,space,polygons,patch,rings,stroke,finish};
}
