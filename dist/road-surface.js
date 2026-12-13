// All locations share the asphalt texture and normal map; weather is a light coating.
const kinds={city:0,desert:1,snow:2,jungle:3};
export function installRoadCoating(material){const biome={value:0};material.userData.roadCoating=biome;material.onBeforeCompile=shader=>{shader.uniforms.roadBiome=biome;shader.vertexShader='varying vec2 roadUv;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nroadUv=uv;');shader.fragmentShader='uniform float roadBiome;varying vec2 roadUv;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
if(roadBiome>.5){float edge=pow(clamp(abs(roadUv.x-.5)*2.,0.,1.),4.);float wave=sin(vMapUv.y*6.283185+roadUv.x*17.)*.35+cos(vMapUv.y*12.56637-roadUv.x*11.)*.25;float wearPatch=smoothstep(.15,.55,wave);vec3 coat;float coverage;
if(roadBiome<1.5){coat=vec3(.17,.115,.055);coverage=.02+edge*.27+wearPatch*.06;}
else if(roadBiome<2.5){coat=vec3(.52,.61,.66);coverage=.015+edge*.60+wearPatch*.08;}
else{coat=vec3(.025,.07,.032);coverage=.03+edge*.40+wearPatch*.10;}
diffuseColor.rgb=mix(diffuseColor.rgb,coat,clamp(coverage,0.,.68));}
`);};material.customProgramCacheKey=()=> 'asphalt-road-coating-v1';return material;}
export function setRoadCoating(material,kind){material.userData.roadCoating.value=kinds[kind]??0;}
