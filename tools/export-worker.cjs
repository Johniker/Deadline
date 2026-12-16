// Offline handoff to Blender. This script uses the mobile build's dev dependencies.
const {Document,NodeIO}=require('@gltf-transform/core');
const sharp=require('sharp');
const {writeFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');

async function exportAsset(asset,name){
  const doc=new Document(),io=new NodeIO();
  const buffer=doc.createBuffer();
  const accessor=(type,array)=>doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const scene=doc.createScene(name);
  doc.getRoot().setDefaultScene(scene);
  const source=asset.scene.getObjectByName('RoadWorker05');
  const g=source.geometry,a=g.attributes;
  const mesh=doc.createMesh('RoadWorker05');
  const material=doc.createMaterial('Workwear').setRoughnessFactor(source.material.roughness)
    .setMetallicFactor(source.material.metalness);
  if(source.material.map){
    const {data,width,height}=source.material.map.image;
    // The Three.js dirt map modulates linear vertex colour. glTF samples base colour in sRGB.
    const srgb=data.map(v=>255*(1.055*(v/255)**(1/2.4)-.055));
    const png=await sharp(srgb,{raw:{width,height,channels:4}}).png().toBuffer();
    const tex=doc.createTexture('Road dust').setMimeType('image/png').setImage(png);
    material.setBaseColorTexture(tex);
  }
  const eyes=doc.createMaterial('Amber eyes').setMetallicFactor(0)
    .setRoughnessFactor(.45).setEmissiveFactor([1,.38,.015]);
  const colours=a.color.array.map(v=>Math.max(0,Math.min(1,v)));
  const normals=a.normal.array.slice();
  for(let i=0;i<normals.length;i+=3){
    if(!normals[i]&&!normals[i+1]&&!normals[i+2])normals[i+1]=1;
  }
  const attributes={
    POSITION:accessor('VEC3',a.position.array.map(v=>v*.01)),
    NORMAL:accessor('VEC3',normals),
    TEXCOORD_0:accessor('VEC2',a.uv.array),
    COLOR_0:accessor('VEC3',colours),
    JOINTS_0:accessor('VEC4',a.skinIndex.array),
    WEIGHTS_0:accessor('VEC4',a.skinWeight.array)
  };
  const sets=[[],[]];
  for(let i=0;i<g.index.count;i+=3){
    // Only the lit iris gets an emissive material. Tiny glint contributions
    // on the rest of the eye should leave the pupil and sclera dark.
    const x=g.index.getX(i),y=g.index.getX(i+1),z=g.index.getX(i+2);
    const glow=(a.spark.getX(x)+a.spark.getX(y)+a.spark.getX(z))/3;
    sets[glow>.5?1:0].push(x,y,z);
  }
  // The portrait has more vertices than a 16-bit index buffer can address.
  const IndexArray=g.index.array.constructor;
  for(const [i,set] of sets.entries()){
    const prim=doc.createPrimitive().setMaterial(i?eyes:material)
      .setIndices(accessor('SCALAR',new IndexArray(set)));
    for(const [key,attribute] of Object.entries(attributes))prim.setAttribute(key,attribute);
    mesh.addPrimitive(prim);
  }
  const {bones,boneInverses}=source.skeleton;
  const nodes=new Map(bones.map(b=>[b.name,doc.createNode(b.name).setTranslation(b.position.toArray().map(v=>v*.01))]));
  const skin=doc.createSkin('Worker').setSkeleton(nodes.get('Hips'));
  for(const bone of bones){
    const node=nodes.get(bone.name);
    skin.addJoint(node);
    (nodes.get(bone.parent.name)||scene).addChild(node);
  }
  const matrices=boneInverses.flatMap(m=>m.toArray().map((v,i)=>i>=12&&i<=14?v*.01:v));
  skin.setInverseBindMatrices(accessor('MAT4',new Float32Array(matrices)));
  scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin));
  for(const clip of asset.animations){
    const animation=doc.createAnimation(clip.name);
    const times=accessor('SCALAR',clip.tracks[0].times);
    for(const track of clip.tracks){
      const [bone,property]=track.name.split('.');
      const rotation=property==='quaternion';
      const out=rotation?accessor('VEC4',track.values):accessor('VEC3',track.values.map(v=>v*.01));
      const sampler=doc.createAnimationSampler().setInput(times).setOutput(out);
      const channel=doc.createAnimationChannel().setTargetNode(nodes.get(bone))
        .setTargetPath(rotation?'rotation':'translation').setSampler(sampler);
      animation.addSampler(sampler).addChannel(channel);
    }
  }
  const binary=await io.writeBinary(doc);
  const roundTrip=(await io.readBinary(binary)).getRoot();
  assert.equal(roundTrip.listSkins()[0].listJoints().length,bones.length);
  assert.deepEqual(roundTrip.listAnimations().map(anim=>anim.getName()),asset.animations.map(clip=>clip.name));
  const polys=roundTrip.listMeshes()[0].listPrimitives().reduce((n,p)=>n+p.getIndices().getCount()/3,0);
  assert.equal(polys,g.index.count/3);
  for(const [i,prim] of roundTrip.listMeshes()[0].listPrimitives().entries()){
    const data=prim.getIndices().getArray();
    assert.ok(data.every((val,j)=>val===sets[i][j]),'Triangle indices changed on export');
  }
  const dest=resolve(__dirname,'../concepts/enemies',name+'.glb');
  await writeFile(dest,binary,{flag:process.argv.includes('--replace')?'w':'wx'});
  console.log(dest,polys,'triangles,',binary.length,'bytes');
}
async function main(){
  const {makeWorker}=await import('../dist/worker.js');
  await exportAsset(makeWorker(),'05-road-worker');
  await exportAsset(makeWorker(true),'05-road-worker-game');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
