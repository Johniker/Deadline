import * as T from './vendor/three.module.js';
import {SEAM_GLSL} from './region-blend.js?v=0.39';
const kinds={city:0,desert:1,snow:2,jungle:3,forest:4},rough={city:.5,desert:.86,snow:.78,jungle:.6,forest:.58};
export function installRoadCoating(material){
 const u={roadCount:{value:1},roadWetness:{value:0},roadKinds:{value:new Float32Array(5)},roadEdges:{value:new Float32Array(4)},roadOrigins:{value:new Float32Array(5)},roadTints:{value:Array.from({length:5},()=>new T.Color())},roadRoughness:{value:new Float32Array(5).fill(.5)}};material.userData.roadCoating=u;
 material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,u);shader.vertexShader='varying vec2 roadUv;varying vec2 roadWorldXZ;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nroadUv=uv;');shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
vec4 rp=vec4(transformed,1.);
#ifdef USE_INSTANCING
rp=instanceMatrix*rp;
#endif
roadWorldXZ=(modelMatrix*rp).xz;
`);
 shader.fragmentShader='uniform float roadWetness;uniform float roadCount;uniform float roadKinds[5];uniform float roadEdges[4];uniform float roadOrigins[5];uniform vec3 roadTints[5];uniform float roadRoughness[5];varying vec2 roadUv;varying vec2 roadWorldXZ;\n'+SEAM_GLSL+`vec3 roadWeather(vec3 base,float kind,float localZ){if(kind<.5)return base;float side=abs(roadUv.x-.5)*2.;float wind=sin(localZ*.12+side*2.)*.022+sin(localZ*.31-side*4.)*.012;float drift=smoothstep(kind<1.5?.80:kind<2.5?.67:.82,1.,side+wind);vec3 coat=kind<1.5?vec3(.17,.115,.055):kind<2.5?vec3(.52,.61,.66):kind<3.5?vec3(.025,.07,.032):vec3(.078,.046,.09);float amount=kind<1.5?.32:kind<2.5?.72:.38;return mix(base,coat,drift*amount);}
`+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
int roadIndex=0;for(int i=0;i<4;i++){if(float(i+1)<roadCount&&roadWorldXZ.y<roadEdges[i]-20.)roadIndex=i+1;}
vec3 roadBase=diffuseColor.rgb;vec3 roadPaint=roadWeather(roadBase*roadTints[roadIndex],roadKinds[roadIndex],roadWorldXZ.y-roadOrigins[roadIndex]);float roadRoughValue=roadRoughness[roadIndex];
if(roadIndex<4&&float(roadIndex+1)<roadCount&&roadWorldXZ.y<roadEdges[roadIndex]+20.){float blend=regionWeight(roadWorldXZ,roadEdges[roadIndex]);roadPaint=mix(roadPaint,roadWeather(roadBase*roadTints[roadIndex+1],roadKinds[roadIndex+1],roadWorldXZ.y-roadOrigins[roadIndex+1]),blend);roadRoughValue=mix(roadRoughValue,roadRoughness[roadIndex+1],blend);}
diffuseColor.rgb=roadPaint;
`);shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=roadRoughValue*mix(1.,.72,roadWetness);');};material.customProgramCacheKey=()=> 'asphalt-road-coating-v3';return material;
}
export function setRoadRoute(material,regions){const u=material.userData.roadCoating;u.roadCount.value=Math.min(5,regions.length);material.color.setHex(0xffffff);material.roughness=1;for(let i=0;i<5;i++){const r=regions[Math.min(i,regions.length-1)],b=r.biome;u.roadOrigins.value[i]=r.offset||0;u.roadKinds.value[i]=kinds[b.id];u.roadTints.value[i].setHex(b.road);u.roadRoughness.value[i]=rough[b.id];if(i<4)u.roadEdges.value[i]=r.lower;}}
export function setRoadCoating(material,kind){const color=material.color.getHex();setRoadRoute(material,[{biome:{id:kind,road:color},lower:-Infinity}]);}
export function setRoadTransition(material,from,to,edge){setRoadRoute(material,[{biome:from,lower:edge},{biome:to,lower:-Infinity}]);}
