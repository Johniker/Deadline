import test from 'node:test';
import assert from 'node:assert/strict';
import {renderProfile,GRAPHICS_QUALITIES} from '../dist/render-quality.js';
test('a DPR-3 phone uses native physical pixels rather than a 1.25x stretched frame',()=>{const p=renderProfile({width:390,height:844,devicePixelRatio:3});assert.equal(p.pixelRatio,3);assert.equal(p.bufferWidth,1170);assert.equal(p.bufferHeight,2532);assert.equal(p.direct,true);const old=Math.floor(390*1.25)*Math.floor(844*1.25);assert.ok(p.bufferWidth*p.bufferHeight>old*5.7);});
test('low-DPR screens are never needlessly supersampled',()=>{for(const quality of GRAPHICS_QUALITIES){const p=renderProfile({width:390,height:844,devicePixelRatio:1,quality});assert.equal(p.bufferWidth,390);assert.equal(p.bufferHeight,844);}});
test('all three presets preserve the viewport and trade render pixels for load explicitly',()=>{const profiles=GRAPHICS_QUALITIES.map(quality=>renderProfile({width:390,height:844,devicePixelRatio:3,quality}));assert.deepEqual(profiles.map(p=>[p.width,p.height]),[[390,844],[390,844],[390,844]]);assert.ok(profiles[0].bufferWidth>profiles[1].bufferWidth);assert.ok(profiles[1].bufferWidth>profiles[2].bufferWidth);assert.ok(profiles.every(p=>p.direct));});
test('landscape phones keep their mobile rendering path and rotate the native buffer',()=>{const p=renderProfile({width:844,height:390,devicePixelRatio:3,coarsePointer:true});assert.equal(p.mobile,true);assert.equal(p.direct,true);assert.equal(p.bufferWidth,2532);assert.equal(p.bufferHeight,1170);});
test('large screens and restricted GPUs stay within pixel and texture limits',()=>{for(const quality of GRAPHICS_QUALITIES)for(const maxTextureSize of [1024,4096,16384]){const p=renderProfile({width:2400,height:3200,devicePixelRatio:4,coarsePointer:true,quality,maxTextureSize});assert.ok(p.bufferWidth<=maxTextureSize&&p.bufferHeight<=maxTextureSize);assert.ok(p.bufferWidth*p.bufferHeight<=p.pixelBudget);assert.ok(p.pixelRatio<=4);}});
test('DPR and preset changes recompute the buffer rather than retaining the startup scale',()=>{const screen={width:400,height:800};const a=renderProfile({...screen,devicePixelRatio:1}),b=renderProfile({...screen,devicePixelRatio:3}),c=renderProfile({...screen,devicePixelRatio:3,quality:'economy'});assert.equal(a.bufferWidth,400);assert.equal(b.bufferWidth,1200);assert.equal(c.bufferWidth,600);assert.equal(renderProfile({...screen,quality:'unknown'}).quality,'sharp');});
test('desktop lighting keeps post-processing, while economy and phones avoid the glow pass',()=>{assert.equal(renderProfile({width:1440,height:900,devicePixelRatio:1}).direct,false);assert.equal(renderProfile({width:1440,height:900,quality:'economy'}).direct,true);assert.equal(renderProfile({width:390,height:844}).direct,true);for(const field of ['width','height','pixelRatio','bufferWidth','bufferHeight'])assert.ok(Number.isFinite(renderProfile({width:NaN,height:0,devicePixelRatio:0})[field]));});

test('post-processing uses the exact canvas pixel size, including fractional DPR',async()=>{const{PostFX}=await import('../dist/postfx.js');const post=new PostFX({extensions:{has:()=>false}});post.resize(391,845,1.25);assert.equal(post.frame.width,Math.floor(391*1.25));assert.equal(post.frame.height,Math.floor(845*1.25));post.direct=true;post.resize(390,844,3);assert.equal(post.frame.width,1);assert.equal(post.frame.height,1);assert.equal(post.glow.width,1);});
test('mobile rendering draws straight to the display with no resampling passes',async()=>{const{PostFX}=await import('../dist/postfx.js');const targets=[],renders=[],renderer={extensions:{has:()=>false},setRenderTarget:t=>targets.push(t),render:(scene,camera)=>renders.push([scene,camera])},post=new PostFX(renderer),scene={},camera={};post.direct=true;post.render(scene,camera);assert.deepEqual(targets,[null]);assert.deepEqual(renders,[[scene,camera]]);});

test('HDR post-processing avoids multisample resolve and keeps one-physical-pixel antialiasing',async()=>{const{PostFX}=await import('../dist/postfx.js');for(const floating of [false,true]){const post=new PostFX({extensions:{has:()=>floating}});assert.equal(post.frame.samples,0);post.resize(960,600,1.25);assert.equal(post.combine.uniforms.pixel.value.x,1/1200);assert.equal(post.combine.uniforms.pixel.value.y,1/750);}});

test('HDR bloom and edge filter both guard their input before passing light to other pixels',async()=>{
  const {PostFX}=await import('../dist/postfx.js');
  const post=new PostFX({extensions:{has:()=>true}});
  for(const {fragmentShader:shader} of [post.extract,post.combine]) {
    assert.match(shader,/floatBitsToUint/);
    assert.equal(shader.match(/texture2D\(source,/g).length,1);
    assert.match(shader,/return fallback/);
  }
  assert.match(post.extract.fragmentShader,/readHDR\(vUv,vec3\(0\.\)\)/);
  assert.match(post.combine.fragmentShader,/readHDR\(vUv,average\)/);
});
