import * as T from './vendor/three.module.js';

// A single vertex-coloured mesh per pickup. All copies use the same local origin,
// whether displayed on the pad, instanced in the distance or flying into the squad.
const forms=new Map();
function makeForm(kind){
  const vertices=[],colors=[],normals=[];
  const shell=0x304568,trim=0xaacde2,dark=0x14223e;
  const accent={plasma:0x25eaff,rocket:0xff6929,tesla:0xb76aff,rail:0x39f6ac,nova:0xffb52c,arsenal:0xff6b43}[kind];
  function add(shape,color,x,y,z,rz=0){
    const geometry=shape.index?shape.toNonIndexed():shape;
    geometry.rotateZ(rz).translate(x,y,z);
    const rgb=new T.Color(color);
    for(let i=0;i<geometry.attributes.position.count;i++)colors.push(rgb.r,rgb.g,rgb.b);
    vertices.push(...geometry.attributes.position.array);
    normals.push(...geometry.attributes.normal.array);
    geometry.dispose();
    if(shape!==geometry)shape.dispose();
  }
  const box=(color,x,y,z,w,h,d,angle=0)=>add(new T.BoxGeometry(w,h,d),color,x,y,z,angle);
  const drum=(color,x,r,w)=>add(new T.CylinderGeometry(r,r,w,12),color,x,0,0,Math.PI/2);
  const ring=(color,x,r,tilt=0)=>add(new T.TorusGeometry(r,.046,5,16).rotateY(tilt),color,x,0,0);
  const crystal=(x,y,r)=>add(new T.OctahedronGeometry(r),accent,x,y,0);
  if(kind==='arsenal'){
    ring(trim,0,.61);
    for(const y of [-.25,.04,.33])for(const s of [-1,1])box(accent,s*.16,y,0,.44,.145,.16,-s*.55);
  }else{
    box(dark,-.45,-.21,0,.24,.46,.24,-.27);
    box(trim,-.45,-.37,0,.26,.08,.28,-.27);
    box(shell,-.38,0,0,.78,.39,.39);
    box(trim,-.75,0,0,.12,.43,.43);
    box(accent,-.4,.02,0,.43,.1,.414);
    if(kind==='rocket'){
      drum(dark,.04,.27,1.66);
      for(const x of [-.68,.46,.8])drum(trim,x,.31,.095);
      for(const x of [-.29,-.12,.05])drum(accent,x,.285,.1);
      drum(accent,.87,.23,.06);
      box(accent,-.32,.33,0,.4,.14,.18);
    }else if(kind==='rail'){
      box(trim,-.12,0,0,.26,.53,.42);
      box(accent,.32,0,0,1.03,.065,.09);
      for(const s of [-1,1]){
        box(shell,.41,s*.19,0,1.14,.155,.25);
        box(accent,.49,s*.19,0,.79,.05,.255);
        box(trim,.93,s*.19,0,.13,.2,.3);
      }
    }else if(kind==='tesla'){
      drum(trim,-.04,.28,.22);
      for(const s of [-1,1]){
        box(shell,.12,s*.227,0,.54,.11,.15,s*.8);
        box(trim,.55,s*.4,0,.56,.11,.16);
        crystal(.82,.4*s,.12);
      }
      add(new T.IcosahedronGeometry(.31,1),accent,.46,0,0);
      ring(0xf6dfff,.46,.34,1.17);
    }else if(kind==='nova'){
      drum(trim,-.08,.32,.18);
      ring(accent,.38,.49);
      ring(trim,.38,.45,1.16);
      add(new T.IcosahedronGeometry(.235,1),0xffe379,.38,0,0);
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        box(accent,.38+.53*Math.cos(a),.53*Math.sin(a),0,.19,.1,.13,a);
      }
    }else{
      drum(dark,.31,.21,1.15);
      for(const x of [.03,.21,.39,.57])drum(accent,x,.254,.105);
      drum(trim,.74,.27,.15);
      drum(accent,.9,.16,.12);
    }
  }
  const result=new T.BufferGeometry();
  result.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  result.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  result.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return result;
}

export function upgradeModel(kind){
  if(!forms.has(kind))forms.set(kind,makeForm(kind));
  const model=new T.Mesh(forms.get(kind).clone(),new T.MeshStandardMaterial({
    vertexColors:true,metalness:.28,roughness:.36,emissive:0x14213c,emissiveIntensity:.42
  }));
  model.name=kind;
  return model;
}
