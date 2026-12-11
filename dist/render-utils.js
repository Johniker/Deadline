import * as T from './vendor/three.module.js';

function roundedBox(){
  const g=new T.BoxGeometry(1,1,1,4,4,4),p=g.attributes.position,n=g.attributes.normal,v=new T.Vector3(),inner=new T.Vector3(),normal=new T.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);inner.copy(v).clampScalar(-.4,.4);normal.copy(v).sub(inner).normalize();v.copy(inner).addScaledVector(normal,.1);p.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,normal.x,normal.y,normal.z);}
  return g;
}
export const geometry={box:new T.BoxGeometry(1,1,1),round:roundedBox(),sphere:new T.SphereGeometry(1,18,14),limb:new T.CapsuleGeometry(.5,1,4,10),cylinder:new T.CylinderGeometry(1,1,1,16),cone:new T.ConeGeometry(1,1,16)};
export const material=(color,options={})=>new T.MeshStandardMaterial({color,roughness:.65,metalness:.08,...options});
export const unlit=(color,options={})=>new T.MeshBasicMaterial({color,...options});
export function addMesh(g,mat,parent,x=0,y=0,z=0,sx=1,sy=sx,sz=sx){const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=!mat.transparent;m.receiveShadow=true;parent.add(m);return m;}
const dummy=new T.Object3D();
export function transform(mesh,i,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
export function instances(g,mat,count,parent,perEntity=1,shadow=true){const m=new T.InstancedMesh(g,mat,count*perEntity);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;m.userData.perEntity=perEntity;m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m;}
export function finishInstances(pool,count){for(const m of Object.values(pool)){m.count=count*(m.userData.perEntity||1);m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}
export function radialTexture(){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,31);g.addColorStop(0,'#ffffff');g.addColorStop(.25,'#ffffffc0');g.addColorStop(.6,'#ffffff30');g.addColorStop(1,'#ffffff00');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(c);}
