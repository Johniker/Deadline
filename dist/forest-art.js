import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/addons/BufferGeometryUtils.js';
const noise=n=>{const f=Math.sin(n*127.1+311.7)*43758.5453;return f-Math.floor(f);};
function branch(a,b,r0,r1){
 const g=new T.CylinderGeometry(1,1,1,r0>.3?10:6,r0>.3?4:2),p=g.attributes.position,d=b.clone().sub(a),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()),v=new T.Vector3(),colors=[];
 for(let i=0;i<p.count;i++){const t=p.getY(i)+.5,r=T.MathUtils.lerp(r0,r1,t),bend=Math.sin(t*Math.PI)*r0*.55;v.set(p.getX(i)*r+bend,(t-.5)*d.length(),p.getZ(i)*r).applyQuaternion(q).add(a).addScaledVector(d,.5);p.setXYZ(i,v.x,v.y,v.z);const shade=.68+t*.32;colors.push(shade*.94,shade,shade*.95);}
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g.toNonIndexed();
}
function foliageGeometry(clusters,pine,cell,rects=null){
 const positions=[],uvs=[],colors=[],q=new T.Quaternion(),v=new T.Vector3(),col=cell%2,row=Math.floor(cell/2),pad=.002;
 for(let c=0;c<clusters.length;c++){
  const {center,radius,seed}=clusters[c],cards=pine?2:3;
  for(let i=0;i<cards;i++){
   const angle=pine?Math.atan2(center.x,center.z)+(i-.5)*.8:seed*2.399+i*2.1,width=radius*(pine?3.0:2.55),depth=radius*(pine?1.9:2.3),origin=center.clone();
   if(!pine){origin.x+=Math.cos(angle)*radius*.24;origin.z+=Math.sin(angle)*radius*.24;origin.y+=(i-1)*.14;}
   q.setFromEuler(new T.Euler(pine?.85:.15+noise(seed+i)*.45,angle,(noise(seed+i+77)-.5)*.2,'YXZ'));
   const verts=[],rect=rects?.[(c+i)%rects.length]||[col*.5+pad,col*.5+.5-pad,(1-row)*.5+pad,(1-row)*.5+.5-pad];
   for(let y=0;y<3;y++)for(let x=0;x<3;x++){const u=x/2,t=y/2;v.set((u-.5)*width,Math.sin(u*Math.PI)*Math.sin(t*Math.PI)*radius*.19,(.5-t)*depth).applyQuaternion(q).add(origin);verts.push([v.x,v.y,v.z,rect[0]+u*(rect[1]-rect[0]),rect[2]+t*(rect[3]-rect[2])]);}
   for(let y=0;y<2;y++)for(let x=0;x<2;x++){const a=y*3+x;for(const ix of [a,a+1,a+3,a+1,a+4,a+3]){const p=verts[ix];positions.push(...p.slice(0,3));uvs.push(...p.slice(3));const shade=.87+((p[1]-center.y)/Math.max(.1,radius))*.05;colors.push(shade,shade,shade);}}
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();return g;
}

export function createForestAsset(pine=false,atlas=null,blossom=false){
 const scene=new T.Group(),wood=[],clusters=[];wood.push(branch(new T.Vector3(0,0,0),new T.Vector3(.13, pine?7.3:5.1,.08),pine?.30:.49,.075));
 if(pine){for(let level=0;level<7;level++){const y=1.5+level*.82,r=2.25-level*.255;for(let j=0;j<7;j++){const a=j*Math.PI*2/7+level*.77,end=new T.Vector3(Math.cos(a)*r,y-.23,Math.sin(a)*r);wood.push(branch(new T.Vector3(0,y+.32,0),end,.085,.025));clusters.push({center:end.clone().multiply(new T.Vector3(.63,1,.63)).add(new T.Vector3(0,.42,0)),radius:Math.max(.72,r*.55),seed:j+level*13});}}clusters.push({center:new T.Vector3(0,7.22,0),radius:.46,seed:901});}
 else{for(let i=0;i<13;i++){const a=i*2.39996,y=3.0+(i%4)*.69,r=1.8+noise(i+91)*.85,end=new T.Vector3(Math.cos(a)*r,y+.8,Math.sin(a)*r);wood.push(branch(new T.Vector3(.08,1.9+(i%3)*.65,0),end,.22,.07));clusters.push({center:end,radius:1.25+noise(i+71)*.35,seed:i+19});}clusters.push({center:new T.Vector3(.1,6.6,0),radius:1.35,seed:77});for(let i=0;i<5;i++){const a=i*Math.PI*2/5;wood.push(branch(new T.Vector3(Math.cos(a)*.85,.06,Math.sin(a)*.85),new T.Vector3(0,1.4,0),.21,.17));}}
 const bark=new T.Mesh(mergeGeometries(wood),new T.MeshStandardMaterial({color:pine?0x665a53:0x79624a,vertexColors:true,roughness:.7,metalness:0}));scene.add(bark);wood.forEach(g=>g.dispose());
 const crown=new T.Mesh(foliageGeometry(clusters,pine,pine?2:blossom?3:0,atlas?.userData.foliageRects),new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,map:atlas,alphaTest:.42,alphaToCoverage:true,roughness:.82,metalness:0,side:T.DoubleSide}));crown.material.userData.foliageAtlas=true;scene.add(crown);if(!pine)for(const m of [bark,crown])m.geometry.scale(.92,1,.92);return{scene,animations:[]};
}
