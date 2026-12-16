import * as T from './vendor/three.module.js';
import {makeWorker} from './worker.js?v=0.35';
import {createRig} from './character-assets.js?v=0.35';

const $=id=>document.getElementById(id);
const canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.08,40);
const rig=createRig(makeWorker(),scene,2.1);
const body=rig.model.getObjectByName('RoadWorker05');
// Raking highlights on the silhouette. Pigment remains in the vertex colours,
// so the original texture and the mobile mesh can be inspected with the same light.
const illuminate=body.material.onBeforeCompile;
body.material.onBeforeCompile=shader=>{
  illuminate(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float facing = max(0.0,dot(normal,normalize(vViewPosition)));
    float rim = pow(1.0-facing,3.15) * smoothstep(-.23,.87,normal.y - .37*normal.x);
    outgoingLight += vec3(.52,.63,.94) * rim * (.34+diffuseColor.g);
    #include <opaque_fragment>
  `);
};
body.material.customProgramCacheKey=()=>'worker-portrait-34';
const detailed=body.geometry,paint=body.material.map;
let simplified;
const clips=document.querySelectorAll('[data-clip]');
let dirty=true,mode='Idle',paused=false;
let angle=.27,elevation=.115,zoom=1,drag;

function light(color,power,x,y,z){
  const sun=new T.DirectionalLight(color,power);
  sun.position.set(x,y,z);
  scene.add(sun);
  return sun;
}
scene.add(new T.HemisphereLight(0xdee6ff,0xffd5cb,.62));
const key=light(0xffedcd,2.29,-4.8,6,3.5);
light(0xb6c4ff,.64,4,2,1.9);
light(0xffeee5,5.1,1,3,-4);
key.castShadow=true;
key.shadow.mapSize.set(1024,1024);
Object.assign(key.shadow.camera,{left:-2.7,right:2.7,top:2.7,bottom:-2.7,near:1,far:16});
key.shadow.camera.updateProjectionMatrix();
key.shadow.normalBias=.012;
const floor=new T.Mesh(new T.PlaneGeometry(25,25),new T.ShadowMaterial({opacity:.27,color:0x10213e}));
floor.rotation.x=-Math.PI*.5;floor.receiveShadow=true;scene.add(floor);

// Soft contact at each sole even where the directional shadow is off-axis.
const contacts=['LeftFoot','RightFoot'].map(name=>{
  const bone=rig.model.getObjectByName(name);
  const mark=new T.Mesh(new T.PlaneGeometry(.61,.76),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{opacity:{value:.44}},
    vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;uniform float opacity;void main(){gl_FragColor=vec4(.04,.08,.16,opacity*(1.-smoothstep(.05,.5,length(v))));}'
  }));
  mark.rotation.x=-Math.PI*.5;scene.add(mark);
  return ()=>{
    mark.position.set(0,-12,6);bone.localToWorld(mark.position);
    mark.material.uniforms.opacity.value=.49*(1-T.MathUtils.smoothstep(mark.position.y,0,.146));
    mark.position.y=.003;
  };
});

function frame(){
  const target=1.01+Math.min(.64,(zoom-1)*.49);
  const dist=Math.max(5.65,4.36/camera.aspect)/zoom;
  camera.position.set(0,target+dist*Math.sin(elevation),dist*Math.cos(elevation));
  camera.lookAt(0,target,0);
  rig.group.rotation.y=angle;
  dirty=true;
}
function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.fov=h<500?34:29;
  camera.updateProjectionMatrix();frame();
}
window.addEventListener('resize',resize);
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,id:e.pointerId};
};
canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  angle+=(e.clientX-drag.x)*.012;
  elevation=T.MathUtils.clamp(elevation+(e.clientY-drag.y)*.007,-.15,1.14);
  drag.x=e.clientX;drag.y=e.clientY;frame();
};
canvas.onlostpointercapture=()=>{drag=null;};
function scale(f){zoom=T.MathUtils.clamp(zoom*f,.78,2.65);frame();}
canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.001));};
$('plus').onclick=()=>scale(1.25);
$('minus').onclick=()=>scale(.8);
$('reset').onclick=()=>{angle=.27;elevation=.115;zoom=1;frame();};
function pause(value){paused=value;$('pause').textContent=paused?'Продолжить':'Пауза';}
$('pause').onclick=()=>pause(!paused);
for(const button of clips)button.onclick=()=>{
  mode=button.dataset.clip;
  for(const item of clips)item.setAttribute('aria-pressed',String(item===button));
  rig.play(mode);pause(false);
};
$('compact').onclick=()=>{
  // Retain the animated skeleton, even mid-crossfade or while paused.
  const compact=body.geometry===detailed;
  if(compact)simplified??=makeWorker(true).scene.getObjectByName('RoadWorker05').geometry;
  body.geometry=compact?simplified:detailed;
  body.material.map=compact?null:paint;
  body.material.needsUpdate=true;
  $('compact').setAttribute('aria-pressed',String(compact));
  dirty=true;
};
rig.play(mode);
resize();
let previous=performance.now();
renderer.setAnimationLoop(now=>{
  if(paused&&!dirty)return;
  if(!paused)rig.update(Math.min(.05,(now-previous)/1000));
  previous=now;
  for(const update of contacts)update();
  renderer.render(scene,camera);
  dirty=false;
});
