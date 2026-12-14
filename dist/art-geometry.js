import * as T from './vendor/three.module.js';

// Physical bevels retain a narrow highlight on large architectural forms.
export function chamferBox(w,h,d,r=.12){
 const s=new T.Shape(),x=-w/2,y=-h/2;
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);
 const g=new T.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r*.45,bevelSegments:2,steps:1,curveSegments:2});g.translate(0,0,-d/2+r);return g;
}
function carvedStone(seed){
 const source=new T.IcosahedronGeometry(1,2),p=source.attributes.position,positions=[],colors=[],uvs=[],n=new T.Vector3(),v0=new T.Vector3(),v1=new T.Vector3(),v2=new T.Vector3();
 for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const bulge=1+Math.sin(x*3.1+seed)*Math.cos(z*2.7-y*2.2)*.13;x*=bulge;y*=bulge;z*=bulge;x=Math.min(x,.77+z*.13);z=Math.max(z,-.74+x*.12);y=Math.min(y,.55+x*(.19+seed*.035)-z*.16);y=Math.max(y,-.68+x*.08);p.setXYZ(i,x+Math.sin(seed)*y*.12,y,z);}
 for(let i=0;i<p.count;i+=3){v0.fromBufferAttribute(p,i);v1.fromBufferAttribute(p,i+1);v2.fromBufferAttribute(p,i+2);n.crossVectors(v1.clone().sub(v0),v2.clone().sub(v0));if(n.lengthSq()<1e-10)continue;n.normalize();const ay=Math.abs(n.y),ax=Math.abs(n.x),az=Math.abs(n.z);for(const v of [v0,v1,v2]){positions.push(v.x,v.y,v.z);const t=T.MathUtils.clamp((v.y+.68)/1.4,0,1);colors.push(.62+t*.38,.7+t*.30,.80+t*.20);uvs.push((ay>=ax&&ay>=az?v.x:ax>az?v.z:v.x)*.85+.5,(ay>=ax&&ay>=az?v.z:v.y)*.85+.5);}}
 source.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 // Smooth small facets, retaining the larger fracture planes.
 const pos=g.attributes.position,norm=g.attributes.normal,groups=new Map(),original=norm.array.slice();for(let i=0;i<pos.count;i++){const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(x=>Math.round(x*1e5)).join(',');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}for(const group of groups.values())for(const i of group){const own=new T.Vector3().fromArray(original,i*3),sum=new T.Vector3();for(const j of group){n.fromArray(original,j*3);if(own.dot(n)>.72)sum.add(n);}sum.normalize();norm.setXYZ(i,sum.x,sum.y,sum.z);}g.computeBoundingBox();return g;
}

export const stones=[0,1,2].map(carvedStone);
export const architecture={body:chamferBox(4,12,6,.16),cornice:chamferBox(4.35,.32,6.35,.09),base:chamferBox(4.3,.7,6.3,.12)};

// Broad value changes remain readable even when the facade is only a few pixels wide.
{const g=architecture.body,p=g.attributes.position,colors=[];for(let i=0;i<p.count;i++){const t=T.MathUtils.clamp((p.getY(i)+6)/12,0,1);colors.push(.65+t*.39,.73+t*.31,.85+t*.13);}g.setAttribute('color',new T.Float32BufferAttribute(colors,3));}
