import * as T from './vendor/three.module.js';
import {addMesh as mesh,material,unlit} from './render-utils.js?v=0.29';
import {terrainSurfaceHeight} from './terrain-shape.js?v=0.29';

const random=n=>T.MathUtils.euclideanModulo(Math.sin(719.21*n+17.27)*25731.92,1);

// A single indexed mesh per silhouette. Rings taper and twist around each fork.
function snag(seed){
  const vertices=[],colors=[],indices=[];
  const point=(x,y,z)=>new T.Vector3(x,y,z);
  function limb(path,radius){
    const first=vertices.length/3,up=point(0,1,0);
    for(let i=0;i<path.length;i++){
      const tangent=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      const rot=new T.Quaternion().setFromUnitVectors(up,tangent);
      for(let j=0;j<7;j++){
        const a=j*2*Math.PI/7+i*.17,r=radius[i]*(.82+.31*random(j+seed));
        const v=point(Math.sin(a)*r,0,Math.cos(a)*r).applyQuaternion(rot).add(path[i]);
        vertices.push(...v.toArray());
        const l=.23+.38*random(j+seed)+v.y*.042;
        colors.push(l*.64,l*.65,l);
        if(i){
          const a=first+(i-1)*7+j,b=first+(i-1)*7+(j+1)%7;
          indices.push(a,b,a+7,a+7,b,b+7);
        }
      }
    }
  }
  const trunk=[point(0,-.8,0),point(.25,1.1,.12),point(-.38,2.9,-.08),
    point(.37,4.6,.24),point(.1,6.3,-.25),point(1.13,7.15,.12),point(.9,8.52,-.4)];
  limb(trunk,[1.22,.71,.55,.44,.28,.18,.018]);
  for(let i=0;i<6;i++){
    const a=seed+i*2.39,d=point(Math.cos(a),0,Math.sin(a));
    const off=(p,r,h)=>p.clone().addScaledVector(d,r).add(point(0,h,0));
    const b=trunk[2+i%3],c=off(b,1.4,.51),e=off(b,2,1.86),f=off(e,1.1,.84);
    limb([b,c,e,f,off(f,-.17,1.3+random(i+seed))],[.32,.22,.16,.085,.011]);
    limb([c,off(e,-.66,.25),off(f,-1.16,1.3)],[.16,.11,.015]);
    limb([e,off(f,.55,-.67),off(f,1.1,.14)],[.11,.07,.009]);
    limb([trunk[1],off(trunk[0],1.2,1.02),off(trunk[0],2.65,.42)],[.43,.31,.035]);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function hauntedGrove(parent,mobile){
  const wood=material(0x75657c,{vertexColors:true,roughness:.92}),trees=[snag(1),snag(3.4),snag(5.1)];
  const stem=new T.CylinderGeometry(.085,.18,.75,6),cap=new T.LatheGeometry(
    [[0,.01],[.46,-.08],[.64,0],[.48,.21],[.23,.38],[0,.41]].map(p=>new T.Vector2(...p)),10);
  const stalk=material(0x5bb4b6,{emissive:0x155758});
  const caps=[0x23dbb6,0x4981e0,0x9377e0].map(tint=>material(tint,{vertexColors:true,emissive:tint,emissiveIntensity:.09,roughness:.48}));
  // A pale underside, dark outer lip and mottled dome hold their shape in fog.
  const rings=[0x72ffd7,0xa9ffe3,0x314267,0x6885a6,0xcbfafa,0xffffff],pigment=[];
  for(let i=0;i<cap.attributes.position.count;i++){
    const c=new T.Color(rings[i%rings.length]).multiplyScalar(.75+random(i)*.37);
    pigment.push(c.r,c.g,c.b);
  }
  cap.setAttribute('color',new T.Float32BufferAttribute(pigment,3));
  const lamps=unlit(0xffbf4a),bark=material(0x37283d),frame=new T.CylinderGeometry(.22,.38,.28,6);
  const flame=new T.CylinderGeometry(.23,.18,.56,6),line=new T.CylinderGeometry(.028,.028,1,5);
  for(const side of [-1,1])for(let i=0;i<9;i++){
    const seed=80+side*35+i*13,x=side*(11.9+random(seed)*4.3),z=-57-i*12.3+random(seed+1)*9;
    const y=terrainSurfaceHeight('forest',x,z),size=.75+random(seed+2)*.49;
    const tree=mesh(trees[i%3],wood,parent,x,y,z,size);
    tree.rotation.y=random(seed+3)*Math.PI*2;
    tree.castShadow=!mobile;
    // Small hanging lanterns and colonies of luminous caps, no per-object lights.
    if((i+(side>0?1:0))%3===0){
      const lantern=new T.Group();tree.add(lantern);lantern.position.set(.37,4.6,.24);
      const hook=mesh(line,bark,lantern,1.18,.27,0,3.8,2.5,3.8);hook.rotation.z=-1.34;
      mesh(line,bark,lantern,2.36,-.14,0,1,1.4,1);
      mesh(frame,bark,lantern,2.36,-.85,0);
      mesh(flame,lamps,lantern,2.36,-1.21,0).castShadow=false;
      mesh(frame,bark,lantern,2.36,-1.52,0,.81,.56,.81).rotation.z=Math.PI;
      lantern.rotation.y=-tree.rotation.y+(side<0?0:Math.PI);
    }
    if(random(seed+33)<.21)continue;
    const colony=side*(9.1+random(seed+7)*4),center=z+random(seed+11)*9-4;
    const count=Math.floor(3+random(seed+43)*(mobile?2:5));
    const tint=caps[Math.floor(random(seed+32)*caps.length)];
    for(let j=0;j<count;j++){
      const k=seed+j*27,angle=2.4*j+seed,r=.77*Math.sqrt(j);
      const px=colony+side*Math.cos(angle)*r*.69,pz=center+Math.sin(angle)*r*1.35;
      const py=terrainSurfaceHeight('forest',px,pz),s=j===0?1.15:.3+random(k+7)*.56;
      mesh(stem,stalk,parent,px,py+.31*s,pz,s).castShadow=false;
      const hat=mesh(cap,tint,parent,px,py+.66*s,pz,s);
      hat.rotation.z=(random(k+8)-.5)*.51;
      hat.castShadow=false;
    }
  }
}
