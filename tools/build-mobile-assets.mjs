// Run from the repository root with Node 22+ and the dev tools documented in README.
import sharp from 'sharp';
import {mkdir,stat,writeFile} from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import {weld,simplify,prune,dedup} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';


const input='dist/assets/models/',out=input+'mobile/';
await mkdir(out,{recursive:true});
await MeshoptSimplifier.ready;
const io=new NodeIO();

for(const [atlas,size] of [['terrain-atlas-v24',1024],['architecture-atlas-v29',768],['foliage-atlas-v23',1024],['winter-boughs-v24',1024]]){
  const source=input+atlas+'.png',dest=out+atlas+'.webp';
  const image=sharp(source),info=await image.metadata();
  const scale=Math.min(1,size/Math.max(info.width,info.height));
  const even=n=>2*Math.round(scale*n/2);
  await writeFile(dest,await image.resize(even(info.width),even(info.height),{fit:'fill'}).webp({quality:89,alphaQuality:96,effort:5}).toBuffer());
  console.log(atlas,(await stat(dest)).size);
}

for(const name of ['butcher','overalls','runner','bloater','cop','chef','brute','rotten-suit','palm-tree','survivor']){
  const doc=await io.read(input+name+'.glb'),root=doc.getRoot();
  const palm=name==='palm-tree',soldier=name==='survivor';
  // Retain every joint, clip and skin. Remove only unused texture channels.
  const albedos=new Set(root.listMaterials().map(m=>m.getBaseColorTexture()));
  for(const mat of root.listMaterials()){
    if(!palm&&!soldier)mat.setMetallicRoughnessTexture(null);
  }
  const count=()=>root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((sum,p)=>sum+p.getIndices().getCount()/3,0);
  const old=count();
  await doc.transform(dedup(),weld(),simplify({
    simplifier:MeshoptSimplifier,ratio:palm?.48:soldier?.8:.63,error:palm?.002:.0018
  }),prune({keepLeaves:true}));
  if(!soldier)for(const tex of root.listTextures()){
    const size=albedos.has(tex)?(palm?768:1024):384;
    const image=await sharp(tex.getImage()).resize({width:size,height:size,fit:'inside',withoutEnlargement:true})
      .jpeg({quality:89,chromaSubsampling:'4:4:4'}).toBuffer();
    tex.setImage(image).setMimeType('image/jpeg');
  }
  await io.write(out+name+'.glb',doc);
  console.log(name,old,'->',count(),'triangles, bytes:',(await stat(out+name+'.glb')).size);
}
