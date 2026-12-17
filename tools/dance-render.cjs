// Tiny offline orthographic rasterizer. Input from dance.py: textured, skinned vertices.
const fs=require('node:fs');
const data=fs.readFileSync(0);
let offset=0;
function array(Type,n){
 const a=new Type(data.buffer,data.byteOffset+offset,n);
 offset+=a.byteLength;
 return a;
}
const [size,frames,vertices,indices,w,h]=array(Uint32Array,6);
const tris=array(Uint32Array,indices),tex=array(Uint8Array,3*w*h),uv=array(Float32Array,vertices*2);
const scale=3,N=size*scale,depth=new Float32Array(N*N),pixels=new Uint8ClampedArray(N*N*4);
for(let f=0;f<frames;f++){
 const v=array(Float32Array,vertices*6);
 depth.fill(-Infinity);pixels.fill(0);
 for(let i=0;i<indices;i+=3){
  const a=tris[i]*6,b=tris[i+1]*6,c=tris[i+2]*6;
  const x=v[a]*N,y=v[a+1]*N,s=v[b]*N,t=v[b+1]*N,u=v[c]*N,r=v[c+1]*N;
  const det=(s-x)*(r-y)-(t-y)*(u-x);
  if(Math.abs(det)<.001)continue;
  const x0=Math.max(0,Math.floor(Math.min(x,s,u))),x1=Math.min(N-1,Math.ceil(Math.max(x,s,u)));
  const y0=Math.max(0,Math.floor(Math.min(y,t,r))),y1=Math.min(N-1,Math.ceil(Math.max(y,t,r)));
  for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
   const l=((k-x)*(r-y)-(j-y)*(u-x))/det,m=((j-y)*(s-x)-(k-x)*(t-y))/det,o=1-l-m;
   if(l<0||m<0||o<0)continue;
   const z=o*v[a+2]+l*v[b+2]+m*v[c+2],idx=j*N+k;
   if(z<=depth[idx])continue;
   depth[idx]=z;
   const tx=o*uv[a/3]+l*uv[b/3]+m*uv[c/3],ty=o*uv[a/3+1]+l*uv[b/3+1]+m*uv[c/3+1];
   const p=3*((Math.floor(ty*h+h)%h)*w+(Math.floor(tx*w+w)%w));
   const nx=o*v[a+3]+l*v[b+3]+m*v[c+3],ny=o*v[a+4]+l*v[b+4]+m*v[c+4],nz=o*v[a+5]+l*v[b+5]+m*v[c+5];
   const key=.68+.69*Math.max(0,-.47*nx+.62*ny+.63*nz)+.13*ny;
   const blue=Math.max(0,.92*nx+.36*ny-.15*nz)**3,gold=Math.max(0,-.91*nx+.37*ny-.22*nz)**3;
   pixels[idx*4]=tex[p]*key+blue*46+gold*238;
   pixels[idx*4+1]=tex[p+1]*key+blue*188+gold*158;
   pixels[idx*4+2]=tex[p+2]*key+blue*250+gold*61+8;
   pixels[idx*4+3]=255;
  }
 }
 const out=Buffer.alloc(size*size*4);
 for(let j=0;j<size;j++)for(let k=0;k<size;k++){
  let r=0,g=0,b=0,n=0;
  for(let h=0;h<scale;h++)for(let w=0;w<scale;w++){
   const p=4*((j*scale+h)*N+k*scale+w);
   if(pixels[p+3]){n++;r+=pixels[p];g+=pixels[p+1];b+=pixels[p+2];}
  }
  const i=4*(j*size+k);
  if(n){out[i]=r/n;out[i+1]=g/n;out[i+2]=b/n;out[i+3]=255*n/(scale*scale);}
 }
 fs.writeSync(1,out);
}
