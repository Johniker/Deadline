import * as T from './vendor/three.module.js';
import {terrainSurfaceHeight,terrainCutXs,terrainSurfaceNormal} from './terrain-shape.js?v=0.29';
import {groundTint} from './surface-art.js?v=0.29';
export const BLEND_HALF=20;

// Keep the courtyard, raised sidewalk and the city portion of the blend on the
// same five-metre grid. Both sidewalks are centred exactly two tiles off axis.
export const CITY_FLOOR=0x5c6e7c, CITY_WALK=0x8296a7;
const TILE=5;
export function pavingSlab(width,depth,centerZ){
 const g=new T.BoxGeometry(1,1,1),p=g.attributes.position,uv=g.attributes.uv;
 for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)*width/TILE,-(p.getZ(i)*depth+centerZ)/TILE);
 return g;
}
function surfaceUv(out,kind,x,z){
 if(kind==='city')out.push(x/TILE,-z/TILE);
 else out.push((x+130)/260,(z+430)/470);
}
const smooth=(a,b,x)=>{const t=T.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export const seamNoise=(x,z)=>Math.sin(x*.63+z*.17)*1.6+Math.sin(x*.21-z*.37)*2.1+Math.cos(x*.12+z*.1)*2.4+Math.sin(x*1.41+z*.93)*.65;
export const seamWeight=(x,z,edge)=>smooth(-10,10,edge-z+seamNoise(x,z-edge));
export const SEAM_GLSL=`float regionNoise(vec2 p){return sin(p.x*.63+p.y*.17)*1.6+sin(p.x*.21-p.y*.37)*2.1+cos(p.x*.12+p.y*.1)*2.4+sin(p.x*1.41+p.y*.93)*.65;}float regionWeight(vec2 p,float edge){return smoothstep(-10.,10.,edge-p.y+regionNoise(vec2(p.x,p.y-edge)));}\n`;
function pavement(x){return smooth(6.7,7.2,Math.abs(x))*(1-smooth(12.8,13.2,Math.abs(x)));}
// Match the existing terrain triangles at the band edges, including each region's local offset.
export function regionHeight(kind,x,z){if(kind==='city')return Math.abs(x)>=7&&Math.abs(x)<=13?.125:-.38;return terrainSurfaceHeight(kind,x,z);}
function tint(kind,x,z){return kind==='city'?new T.Color(CITY_FLOOR).lerp(new T.Color(CITY_WALK),pavement(x)):groundTint(kind,x,z);}
export function blendGeometry(from,to,edge,offsetA=0,offsetB=edge+42){
 const pos=[],uv=[],uvB=[],ca=[],cb=[],indices=[],nz=24;
 for(const side of [-1,1]){
  let previous=null;
  for(let j=0;j<=nz;j++){
   const z=edge-BLEND_HALF+j/nz*BLEND_HALF*2,za=z-offsetA,zb=z-offsetB,base=smooth(-BLEND_HALF,BLEND_HALF,edge-z);
   let xs=j===0?terrainCutXs(zb):j===nz?terrainCutXs(za):Array.from({length:65},(_,i)=>6.7+(165-6.7)*i/64);
   xs=[...new Set([...xs.map(x=>Math.abs(x)),6.7,6.9999,7,13,13.0001,130,165].filter(x=>x>=6.7&&x<=165).map(x=>Math.round(x*1e6)/1e6))].sort((a,b)=>a-b);
   const row={xs,start:pos.length/3};
   for(const xx of xs){const x=side*xx,t=T.MathUtils.clamp(base+seamNoise(x,z-edge)*base*(1-base)*.05,0,1),y=T.MathUtils.lerp(regionHeight(from,x,za),regionHeight(to,x,zb),t),a=tint(from,x,za),b=tint(to,x,zb);pos.push(x,y,z);surfaceUv(uv,from,x,za);surfaceUv(uvB,to,x,zb);ca.push(a.r,a.g,a.b);cb.push(b.r,b.g,b.b);}
   if(previous){let i=0,k=0;const emit=(a,b,c)=>indices.push(...(side>0?[a,b,c]:[a,c,b]));while(i<previous.xs.length-1||k<xs.length-1){const nextA=previous.xs[i+1]??Infinity,nextB=xs[k+1]??Infinity;if(nextA<=nextB){emit(previous.start+i,row.start+k,previous.start+i+1);i++;}else{emit(previous.start+i,row.start+k,row.start+k+1);k++;}}}
   previous=row;
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('blendUvB',new T.Float32BufferAttribute(uvB,2));g.setAttribute('blendTintA',new T.Float32BufferAttribute(ca,3));g.setAttribute('blendTintB',new T.Float32BufferAttribute(cb,3));g.setIndex(indices);g.computeVertexNormals();const normals=g.attributes.normal;for(let i=0;i<g.attributes.position.count;i++){const x=g.attributes.position.getX(i),z=g.attributes.position.getZ(i);let kind,offset;if(Math.abs(z-(edge-BLEND_HALF))<.0001){kind=to;offset=offsetB;}else if(Math.abs(z-(edge+BLEND_HALF))<.0001){kind=from;offset=offsetA;}else continue;const n=kind==='city'?new T.Vector3(0,1,0):terrainSurfaceNormal(kind,x,z-offset);normals.setXYZ(i,n.x,n.y,n.z);}return g;
}
export class RegionBlend{
 constructor(parent,getMap){this.getMap=getMap;this.white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);this.white.colorSpace=T.SRGBColorSpace;this.white.needsUpdate=true;this.uniforms={warpMask:{value:new T.Vector2(1,1)},blendMapB:{value:this.white},blendRepeatB:{value:new T.Vector2(1,1)},blendEdge:{value:-84},blendOffsetA:{value:0},blendOffsetB:{value:0}};const m=new T.MeshStandardMaterial({color:0xffffff,map:this.white,roughness:.9,metalness:.015});m.userData.regionBlend=true;m.onBeforeCompile=shader=>{Object.assign(shader.uniforms,this.uniforms);shader.vertexShader='attribute vec2 blendUvB;attribute vec3 blendTintA;attribute vec3 blendTintB;varying vec2 regionUvB;varying vec2 regionXZ;varying vec3 regionTintA;varying vec3 regionTintB;uniform vec2 blendRepeatB;uniform float blendOffsetA;uniform float blendOffsetB;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
regionUvB=blendUvB*blendRepeatB;
`);shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nregionXZ=position.xz;regionTintA=blendTintA;regionTintB=blendTintB;');shader.fragmentShader='varying vec2 regionUvB;varying vec2 regionXZ;varying vec3 regionTintA;varying vec3 regionTintB;uniform vec2 warpMask;uniform sampler2D blendMapB;uniform float blendEdge;uniform float blendOffsetA;uniform float blendOffsetB;\n'+SEAM_GLSL+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','vec2 pa=regionXZ-vec2(0.,blendOffsetA),pb=regionXZ-vec2(0.,blendOffsetB);vec2 wa=vec2(sin(pa.y*.045+pa.x*.036),sin(pa.x*.053-pa.y*.029))*.32,wb=vec2(sin(pb.y*.045+pb.x*.036),sin(pb.x*.053-pb.y*.029))*.32;diffuseColor.rgb*=mix(texture2D(map,vMapUv+wa*warpMask.x).rgb*regionTintA,texture2D(blendMapB,regionUvB+wb*warpMask.y).rgb*regionTintB,regionWeight(regionXZ,blendEdge));');};m.customProgramCacheKey=()=> 'region-ground-blend-v3';this.mesh=new T.Mesh(new T.BufferGeometry(),m);this.mesh.castShadow=false;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;this.mesh.visible=false;parent.add(this.mesh);this.key=null;}
 update(from,to,edge,offsetA,offsetB){
 const stone=this.cityStone||this.white;
 const a=from==='city'?stone:this.getMap(from),b=to==='city'?stone:this.getMap(to);
 this.uniforms.warpMask.value.set(from==='city'?0:1,to==='city'?0:1);
 this.mesh.visible=true;
 // A loading placeholder can be replaced without moving the seam. Refresh maps before the geometry cache.
 if(this.mesh.material.map!==a){this.mesh.material.map=a;this.mesh.material.needsUpdate=true;}this.uniforms.blendMapB.value=b;this.uniforms.blendRepeatB.value.copy(b.repeat);
 const key=[from,to,edge,offsetA,offsetB].join(':');if(key===this.key)return;this.key=key;this.uniforms.blendEdge.value=edge;this.uniforms.blendOffsetA.value=offsetA;this.uniforms.blendOffsetB.value=offsetB;this.mesh.geometry.dispose();this.mesh.geometry=blendGeometry(from,to,edge,offsetA,offsetB);}
}
