import test from 'node:test';
import assert from 'node:assert/strict';
import {createForestAsset} from '../dist/forest-art.js';
import {natureLayout} from '../dist/nature-layout.js';
import {natureDepth} from '../dist/nature.js';
import {readFileSync} from 'node:fs';
import {stones,architecture} from '../dist/art-geometry.js';
import * as T from '../dist/vendor/three.module.js';
test('both continuous guardrails are instanced, unlit by lamps and aligned across every arrival',async()=>{
  const {buildGuardrails}=await import('../dist/environment.js');
  const {JOURNEY}=await import('../dist/journey.js');
  const {TRACK}=await import('../dist/track.js');
  const root=new T.Group(),rails=buildGuardrails(root);
  assert.equal(rails.children.length,4);
  assert.ok(rails.children.every(o=>o.isInstancedMesh));
  const triangles=rails.children.reduce((sum,m)=>sum+m.count*(m.geometry.index??m.geometry.attributes.position).count/3,0);
  assert.ok(triangles<13000);
  const parts=[];
  for(const mesh of rails.children)for(let i=0;i<mesh.count;i++){
    const m=new T.Matrix4();mesh.getMatrixAt(i,m);
    parts.push({x:m.elements[12],z:m.elements[14],h:m.elements[5],depth:m.elements[10]});
  }
  for(const side of [-1,1]){
    const edge=parts.filter(p=>Math.sign(p.x)===side);
    const continuous=edge.filter(p=>p.depth>10);
    assert.equal(continuous.length,2);
    for(const rail of continuous){
      assert.equal(rail.z-rail.depth/2,TRACK.roadStart);
      assert.equal(rail.z+rail.depth/2,28);
    }
    const posts=edge.filter(p=>p.h>1).map(p=>p.z);
    assert.equal(posts.length,100);
    for(let i=1;i<posts.length;i++)assert.equal(posts[i]-posts[i-1],4.5);
    for(const z of posts.slice(28))assert.ok(posts.includes(z-JOURNEY.regionLength));
  }
});

test('new forest assets fit the tree corridor and keep a bounded triangle budget',()=>{
 for(const pine of [false,true]){const asset=createForestAsset(pine),box=new T.Box3().setFromObject(asset.scene);let triangles=0;asset.scene.traverse(m=>{if(m.isMesh)triangles+=m.geometry.attributes.position.count/3;});assert.ok(triangles<3000);assert.ok(box.max.y>7&&box.min.y>-.1);assert.ok(Math.max(Math.abs(box.min.x),box.max.x,Math.abs(box.min.z),box.max.z)/(box.max.y-box.min.y)<.65);assert.equal(asset.scene.children[1].material.transparent,false);}
});
test('leaf faces point upwards so lighting and the snow cover agree on their visible surface',()=>{
 for(const pine of [false,true]){const g=createForestAsset(pine).scene.children[1].geometry,n=g.attributes.normal,p=g.attributes.position;let upward=0;for(let i=0;i<n.count;i++){if(n.getY(i)>.1)upward++;for(const a of [p,n])for(let k=0;k<3;k++)assert.ok(Number.isFinite(a.array[i*3+k]));}assert.ok(upward/n.count>.99);assert.equal(g.attributes.color.count,p.count);}
});
test('carved stones and architectural bevels have finite bounds and valid surface attributes',()=>{
 for(const g of [...stones,...Object.values(architecture)]){g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position;assert.ok(b.max.x>b.min.x&&b.max.y>b.min.y&&b.max.z>b.min.z);assert.equal(g.attributes.normal.count,p.count);assert.equal(g.attributes.uv.count,p.count);assert.ok(p.count/3<1500);for(const v of p.array)assert.ok(Number.isFinite(v));}
});

test('alpha-cut foliage uses the same atlas and cutoff in its depth pass',()=>{const atlas=new T.Texture(),surface=createForestAsset(true,atlas).scene.children[1].material,depth=natureDepth([0,8],surface);assert.equal(surface.map,atlas);assert.ok(surface.alphaTest>.3);assert.equal(surface.transparent,false);assert.equal(depth.map,atlas);assert.equal(depth.alphaTest,surface.alphaTest);assert.equal(depth.side,surface.side);const bytes=readFileSync(new URL('../dist/assets/models/foliage-atlas-v23.png',import.meta.url));assert.equal(bytes[25],6);assert.equal(bytes.readUInt32BE(16)%2,0);assert.equal(bytes.readUInt32BE(20)%2,0);});
test('scenery islands are deterministic, asymmetric and keep the playable road clear',()=>{for(const kind of ['desert','snow','jungle','forest']){const points=natureLayout(kind);assert.deepEqual(points,natureLayout(kind));assert.ok(points.length<(['jungle','forest'].includes(kind)?900:500));for(const p of points){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.z)&&p.size>0);assert.ok(Math.abs(p.x)-p.radius>=8.14);}const left=points.filter(p=>p.x<0).map(p=>p.z),right=points.filter(p=>p.x>0).map(p=>p.z);assert.notDeepEqual(left,right);const trees=points.filter(p=>['oak','pine','palm'].includes(p.type)&&p.x>0).map(p=>p.z).sort((a,b)=>a-b),gaps=trees.slice(1).map((z,i)=>z-trees[i]);assert.ok(Math.max(...gaps)>Math.min(...gaps)*4);}});

test('city trees clear the complete building and pavilion footprints',async()=>{const {cityPlantings,cityObstacles,clearsBuilding}=await import('../dist/city-layout.js'),trees=cityPlantings(),obstacles=cityObstacles();assert.equal(trees.length,12);assert.ok(obstacles.some(b=>!clearsBuilding(-9.3,15,2.73,b)));for(const t of trees)for(const b of obstacles)assert.ok(clearsBuilding(t.x,t.z,t.radius,b));});
test('wetland basins lie below their waterline, keep the road dry and do not contain tree trunks',async()=>{const {MARSHES,marshWaterY,terrainHeight}=await import('../dist/terrain-shape.js');for(const p of MARSHES){assert.ok(Math.abs(p.x)-p.rx*1.12>10);assert.ok(terrainHeight('jungle',p.x,p.z)<marshWaterY(p)-.4);}for(let z=-240;z<20;z++)for(const x of [-7,0,7])assert.equal(terrainHeight('jungle',x,z),-.5);for(const p of natureLayout('jungle').filter(p=>['oak','palm','rock'].includes(p.type)))for(const m of MARSHES)assert.ok(Math.hypot((p.x-m.x)/(m.rx*1.12+p.radius),(p.z-m.z)/(m.rz*1.12+p.radius))>=1);});
test('water and shore surfaces face upwards and use no additional shadow passes',async()=>{const {MARSHES}=await import('../dist/terrain-shape.js'),{marshGeometry,buildMarshes}=await import('../dist/wetlands.js');for(const p of MARSHES)for(const shore of [false,true]){const g=marshGeometry(p,shore),n=g.attributes.normal;for(let i=0;i<n.count;i++)assert.ok(n.getY(i)>0);assert.ok(g.index.count/3<1000);}const group=new T.Group();buildMarshes(group,{value:0});for(const m of group.children){assert.equal(m.castShadow,false);assert.equal(m.material.transparent,false);}});

test('tree trunks do not emerge through decorative boulders',()=>{for(const kind of ['desert','snow','jungle','forest']){const points=natureLayout(kind),rocks=points.filter(p=>p.type==='rock');for(const t of points.filter(p=>['oak','palm','pine','sapling'].includes(p.type)))for(const r of rocks)assert.ok(Math.hypot(t.x-r.x,t.z-r.z)>r.radius+t.size*.085+.25);}});


test('biome seams have ragged feathered edges, full coverage at both ends and a bounded road-free mesh',async()=>{
 const {seamWeight,BLEND_HALF,blendGeometry}=await import('../dist/region-blend.js');
 const edge=-84,weights=[];for(let x=-160;x<=160;x+=2){assert.equal(seamWeight(x,edge+BLEND_HALF,edge),0);assert.equal(seamWeight(x,edge-BLEND_HALF,edge),1);weights.push(seamWeight(x,edge,edge));}assert.ok(Math.max(...weights)-Math.min(...weights)>.3);
 for(const [a,b]of [['city','desert'],['desert','snow'],['snow','jungle'],['jungle','forest'],['forest','city']]){const g=blendGeometry(a,b,edge),p=g.attributes.position;assert.ok(g.index.count/3<=7200);for(let i=0;i<p.count;i++){assert.ok(Math.abs(p.getX(i))>=6.699);assert.ok(g.attributes.normal.getY(i)>0);for(let j=0;j<3;j++)assert.ok(Number.isFinite(p.array[i*3+j]));}g.dispose();}
});
test('seam terrain samples the actual triangulated ground rather than a different smooth height field',async()=>{
 const {regionHeight}=await import('../dist/region-blend.js'),{terrainHeight,TERRAIN_X}=await import('../dist/terrain-shape.js'),g=new T.PlaneGeometry(330,470,TERRAIN_X.length-1,144),p=g.attributes.position,original=p.array.slice();
 for(const kind of ['desert','snow','jungle','forest']){for(let i=0;i<p.count;i++){const x=TERRAIN_X[i%TERRAIN_X.length],z=original[i*3+1]-195;p.setXYZ(i,x,terrainHeight(kind,x,z),z);}const ray=new T.Ray(),hit=new T.Vector3();for(const [x,z]of [[9.13,-80.27],[27.2,-162.6],[-63.91,-190.14],[-116.3,-350.4],[132.8,-73.9],[158.5,-50.2]]){ray.set(new T.Vector3(x,80,z),new T.Vector3(0,-1,0));let y=null;for(let i=0;i<g.index.count;i+=3){const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,g.index.array[i+j]));if(ray.intersectTriangle(...v,false,hit)){y=hit.y;break;}}assert.notEqual(y,null);assert.ok(Math.abs(regionHeight(kind,x,z)-y)<.0001);}}
 g.dispose();
});
test('the biome blend reuses textures and geometry between frames, and replaces geometry only when the region moves',async()=>{
 const {RegionBlend}=await import('../dist/region-blend.js'),map=new T.Texture(),blend=new RegionBlend(new T.Group(),()=>map);blend.update('city','desert',-84,0,-42);const g=blend.mesh.geometry;let disposed=0;g.addEventListener('dispose',()=>disposed++);blend.update('city','desert',-84,0,-42);assert.equal(blend.mesh.geometry,g);assert.equal(disposed,0);assert.equal(blend.uniforms.blendMapB.value,map);assert.equal(blend.mesh.material.transparent,false);assert.equal(blend.mesh.castShadow,false);blend.update('city','desert',-91,0,-49);assert.equal(disposed,1);assert.notEqual(blend.mesh.geometry,g);
});
test('walking crowd keeps animated poses and casts road shadows without receiving unstable self shadows',async()=>{
 const {AnimatedBatch}=await import('../dist/character-assets.js'),asset={parts:[{geometry:new T.BoxGeometry(),material:new T.MeshStandardMaterial()}],clips:{Walk:{start:0,count:12,duration:1}}};
 for(const casts of [true,false]){const b=new AnimatedBatch(asset,new T.Group(),4,casts);b.update([{x:0,z:0,clip:'Walk',time:.1}]);const before=Array.from(b.parts[0].frames.array.slice(0,3));b.update([{x:0,z:0,clip:'Walk',time:.4}]);assert.notDeepEqual(Array.from(b.parts[0].frames.array.slice(0,3)),before);assert.equal(b.parts[0].alpha.getX(0),1);assert.equal(b.parts[0].mesh.castShadow,casts);assert.equal(b.parts[0].mesh.receiveShadow,false);}
});
test('recruit foot shadow clears the platform top and does not dispose the shared contact texture',async()=>{
 const {GameScene}=await import('../dist/scene.js'),oldDocument=globalThis.document;globalThis.document={createElement:()=>({width:1,height:1})};
 try{const smoke=new T.Texture(),fake={scene:new T.Group(),smokeTexture:smoke},target=GameScene.prototype.createTarget.call(fake,{kind:'squad'},0),foot=target.children.find(m=>m.material?.map===smoke),top=target.children[1];assert.ok(foot);assert.ok(foot.position.y>top.position.y+top.scale.y/2+.01);assert.equal(top.receiveShadow,false);assert.equal(foot.material.depthWrite,false);assert.equal(foot.receiveShadow,false);assert.equal(foot.castShadow,false);let disposed=0;smoke.addEventListener('dispose',()=>disposed++);GameScene.prototype.disposeModel.call(fake,target);assert.equal(disposed,0);}finally{globalThis.document=oldDocument;}
});


test('clipped hill joins match the full ground polyline between vertices, on both sides and with translated regions',async()=>{
 const {blendGeometry,regionHeight,BLEND_HALF}=await import('../dist/region-blend.js');
 for(const [a,b]of [['city','desert'],['desert','snow'],['snow','jungle'],['jungle','forest'],['forest','city']])for(const shift of [0,2.19]){const edge=-84-shift,offsetA=84-shift,offsetB=edge+42,g=blendGeometry(a,b,edge,offsetA,offsetB),p=g.attributes.position;
 for(const [kind,z,offset]of [[b,edge-BLEND_HALF,offsetB],[a,edge+BLEND_HALF,offsetA]])for(const side of [-1,1]){const row=[];for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-z)<.0001&&Math.sign(p.getX(i))===side)row.push([p.getX(i),p.getY(i)]);row.sort((a,b)=>a[0]-b[0]);for(let i=1;i<row.length;i++){if(kind==='city'&&row[i][0]-row[i-1][0]<.001)continue;for(const t of [.25,.5,.75]){const x=row[i-1][0]*(1-t)+row[i][0]*t,y=row[i-1][1]*(1-t)+row[i][1]*t;assert.ok(Math.abs(y-regionHeight(kind,x,z-offset))<.00003,kind+' open hill join at '+x);}}}g.dispose();}
});
test('ragged texture edges do not change pattern when arrival rebases the world',async()=>{const {seamWeight}=await import('../dist/region-blend.js');for(let x=-160;x<=160;x+=3.1)for(let z=-220;z< -200;z+=.7)assert.ok(Math.abs(seamWeight(x,z,-210)-seamWeight(x,z+126,-84))<1e-12);});


test('terrain seam endpoint normals match the adjacent terrain and its texture transition spans a broad feather',async()=>{const {blendGeometry,seamWeight}=await import('../dist/region-blend.js'),{terrainSurfaceNormal}=await import('../dist/terrain-shape.js'),g=blendGeometry('desert','snow',-84,84,-42),p=g.attributes.position,n=g.attributes.normal;for(let i=0;i<p.count;i++){let kind,offset;if(p.getZ(i)===-104){kind='snow';offset=-42;}else if(p.getZ(i)===-64){kind='desert';offset=84;}else continue;assert.ok(new T.Vector3().fromBufferAttribute(n,i).distanceTo(terrainSurfaceNormal(kind,p.getX(i),p.getZ(i)-offset))<.0001);}for(const z of [-8,-4,0,4,8])assert.ok(seamWeight(0,z,0)>0&&seamWeight(0,z,0)<1);g.dispose();});
test('jungle has layered trees and undergrowth without turning the desert into a forest',()=>{const j=natureLayout('jungle'),d=natureLayout('desert');assert.ok(j.filter(p=>['oak','palm'].includes(p.type)).length>100);assert.ok(j.filter(p=>p.type==='plant').length>d.filter(p=>p.type==='plant').length*5);});


test('the first seam replaces loading maps even when its location is unchanged',async()=>{const {RegionBlend}=await import('../dist/region-blend.js');let map=new T.Texture();map.repeat.set(34,64);const blend=new RegionBlend(new T.Group(),()=>map);blend.update('city','desert',-84,0,-42);const geometry=blend.mesh.geometry,old=map;map=new T.Texture();map.repeat.set(30,55);blend.update('city','desert',-84,0,-42);assert.equal(blend.mesh.geometry,geometry);assert.notEqual(blend.uniforms.blendMapB.value,old);assert.equal(blend.uniforms.blendMapB.value,map);assert.deepEqual(blend.uniforms.blendRepeatB.value.toArray(),[30,55]);blend.update('desert','snow',-210,-42,-168);const nextGeometry=blend.mesh.geometry;map=new T.Texture();blend.update('desert','snow',-210,-42,-168);assert.equal(blend.mesh.material.map,map);assert.equal(blend.mesh.geometry,nextGeometry);});


test('new water features sit off the road and their basins lie below a stable waterline',async()=>{const {OASIS,FROZEN_POND,CLEARINGS}=await import('../dist/landmark-layout.js'),{terrainHeight,basinWaterY,baseTerrainHeight}=await import('../dist/terrain-shape.js');for(const[kind,b]of [['desert',OASIS],['snow',FROZEN_POND]]){assert.ok(Math.abs(b.x)-b.rx*1.83>8.5);assert.ok(terrainHeight(kind,b.x,b.z)<basinWaterY(kind,b)-.4);assert.ok(b.z-b.rz*1.83> -148&&b.z+b.rz*1.83< -62);}for(const c of CLEARINGS){assert.ok(Math.abs(c.x)-c.rx*1.3>8.5);for(const dx of [-2,0,2])for(const dz of [-2,0,2])assert.ok(Math.abs(terrainHeight(c.kind,c.x+dx,c.z+dz)-baseTerrainHeight(c.kind,c.x,c.z))<1e-8);}});
test('new planting avoids tent and cabin clearings and keeps forest trunks out of oasis water',async()=>{const {CLEARINGS}=await import('../dist/landmark-layout.js'),{basinsFor}=await import('../dist/terrain-shape.js');for(const kind of ['desert','snow'])for(const p of natureLayout(kind)){for(const c of CLEARINGS.filter(c=>c.kind===kind))assert.ok(Math.hypot((p.x-c.x)/(c.rx*1.4+p.radius),(p.z-c.z)/(c.rz*1.4+p.radius))>=1);if(['palm','pine','sapling','rock'].includes(p.type))for(const b of basinsFor(kind))assert.ok(Math.hypot((p.x-b.x)/(b.rx*1.4+p.radius),(p.z-b.z)/(b.rz*1.4+p.radius))>=1);}});
test('landmark cloth has finite upward surfaces and stays within a small mesh budget',async()=>{const {clothRoof}=await import('../dist/landmarks.js'),g=clothRoof(8,3,6);assert.ok(g.index.count/3<200);for(const name of ['position','normal','color','uv'])for(const v of g.attributes[name].array)assert.ok(Number.isFinite(v));for(let i=0;i<g.attributes.normal.count;i++)assert.ok(g.attributes.normal.getY(i)>0);});


test('frost detail shares one small mipmapped texture across recycled winter locations',async()=>{const {iceTexture}=await import('../dist/landmarks.js'),a=iceTexture();assert.equal(iceTexture(),a);assert.equal(a.image.width,256);assert.equal(a.image.height,256);assert.equal(a.image.data.length,256*256*4);assert.equal(a.generateMipmaps,true);assert.equal(a.colorSpace,T.SRGBColorSpace);for(let i=3;i<a.image.data.length;i+=4)assert.equal(a.image.data[i],255);});

test('the oasis keeps palms on both banks after spacing trees and rocks',async()=>{
  const {OASIS:p}=await import('../dist/landmark-layout.js');
  const palms=natureLayout('desert').filter(t=>t.type==='palm'&&Math.abs(t.z-p.z)<23);
  for(const sign of [-1,1])assert.ok(palms.filter(t=>(t.x-p.x)*sign>3).length>=2);
  assert.ok(palms.some(t=>t.x>p.x&&t.z<p.z));
  assert.ok(palms.some(t=>t.x>p.x&&t.z>p.z));
});

test('far scenery retains the water and banks that close holes in the ground',async()=>{
  const {buildLandmarks}=await import('../dist/landmarks.js');
  const {buildMarshes}=await import('../dist/wetlands.js');
  const {setRegionDetail}=await import('../dist/region-culling.js');
  for(const kind of ['snow','desert','jungle']){
    const group=new T.Group();
    if(kind==='jungle')buildMarshes(group,{value:0});
    else buildLandmarks(group,kind,{value:0},null);
    const surfaces=group.children.filter(o=>o.material?.userData.basinSurface);
    assert.equal(surfaces.length,kind==='jungle'?10:2);
    const water=surfaces.filter(o=>o.material.userData.waterSurface);
    assert.equal(water.length,surfaces.length/2);
    for(const far of [true,false,true]){
      setRegionDetail(group,far);
      assert.ok(surfaces.every(o=>o.visible&&!o.castShadow));
    }
  }
});

test('winter lodge stays in its clearing and reuses the architecture maps without extra lights',async()=>{
  const {buildChalet,snowMantle}=await import('../dist/architecture.js');
  const {LODGE}=await import('../dist/landmark-layout.js');
  const roof=snowMantle();
  assert.ok(roof.index.count/3<2000);
  for(const a of Object.values(roof.attributes))assert.ok(a.array.every(Number.isFinite));
  const group=new T.Group(),maps={wood:new T.Texture(),stone:new T.Texture(),slate:new T.Texture()};
  buildChalet(group,maps);
  group.rotation.y=.115;
  group.updateMatrixWorld(true);
  const used=new Set(),point=new T.Vector3();
  let triangles=0;
  group.traverse(o=>{
    assert.ok(!o.isLight);
    if(!o.isMesh)return;
    if(o.material.map&&!o.material.map.isDataTexture)used.add(o.material.map);
    const p=o.geometry.attributes.position;
    triangles+=(o.geometry.index?.count??p.count)/3;
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      assert.ok(Math.hypot(point.x/LODGE.rx,point.z/LODGE.rz)<1);
    }
  });
  assert.deepEqual(used,new Set(Object.values(maps)));
  assert.ok(triangles<16000);
});

test('the lodge entrance is in frame on arrival in portrait, outside the playable lanes',async()=>{
  const {LODGE}=await import('../dist/landmark-layout.js');
  const {regionRoute}=await import('../dist/region-route.js');
  const {baseTerrainHeight}=await import('../dist/terrain-shape.js');
  const camera=new T.PerspectiveCamera(54,390/844,.75,650);
  camera.position.set(0,22,30);camera.lookAt(0,0,-15);camera.updateMatrixWorld();
  const z=LODGE.z+regionRoute(7)[0].offset;
  const door=new T.Vector3(LODGE.x,baseTerrainHeight('snow',LODGE.x,LODGE.z)+2,z+3.4).project(camera);
  assert.ok(door.x>-.95&&door.x<-.5&&Math.abs(door.y)<1);
  assert.ok(Math.abs(LODGE.x)-LODGE.rx*1.3>8.5);
});

test('paving and terrain blends use the same local tile coordinates in both directions',async()=>{
  const {RegionBlend,pavingSlab,BLEND_HALF}=await import('../dist/region-blend.js');
  const stone=new T.Texture(),blend=new RegionBlend(new T.Group(),()=>new T.Texture());
  const atlas=readFileSync(new URL('../dist/assets/models/architecture-atlas-v29.png',import.meta.url));
  assert.equal(atlas.readUInt32BE(0),0x89504e47);
  assert.equal(atlas.readUInt32BE(16),atlas.readUInt32BE(20));
  assert.ok(atlas.readUInt32BE(16)>=1024);
  blend.cityStone=stone;
  for(const first of [true,false]){
    blend.update(first?'city':'jungle',first?'desert':'city',-84,0,-42);
    assert.equal(first?blend.mesh.material.map:blend.uniforms.blendMapB.value,stone);
    assert.deepEqual(blend.uniforms.warpMask.value.toArray(),first?[0,1]:[1,0]);
    const g=blend.mesh.geometry,p=g.attributes.position,uv=g.attributes[first?'uv':'blendUvB'];
    const z=-84+(first?1:-1)*BLEND_HALF;
    let checked=0;
    for(let i=0;i<p.count;i++)if(p.getZ(i)===z){
      assert.ok(Math.abs(uv.getX(i)-p.getX(i)/5)<1e-5);
      assert.ok(Math.abs(uv.getY(i)+(z+(first?0:42))/5)<1e-5);
      checked++;
    }
    assert.ok(checked>2);
  }
  for(const [w,d,z] of [[6,420,-185],[330,500,-90]]){
    const {position,uv}=pavingSlab(w,d,z).attributes;
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(uv.getX(i)-position.getX(i)*w/5)<1e-5);
      assert.ok(Math.abs(uv.getY(i)+(position.getZ(i)*d+z)/5)<1e-5);
    }
  }
});
