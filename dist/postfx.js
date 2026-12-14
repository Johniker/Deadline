import * as T from './vendor/three.module.js';

const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// A non-finite HDR texel must never reach the two quarter-size blur passes.
// Otherwise one bad sample can darken an entire square over a moving character.
const hdrSampling=`
  uniform sampler2D source;
  varying vec2 vUv;
  vec3 readHDR(vec2 uv,vec3 fallback){
    vec3 rgb=texture2D(source,uv).rgb;
    // Test the exponent bits directly. Some ANGLE drivers optimise away isnan().
    const uvec3 exponent=uvec3(0x7f800000u);
    if(any(equal(floatBitsToUint(rgb)&exponent,exponent)))return fallback;
    return clamp(rgb,0.,65504.);
  }
`;
const extractShader=hdrSampling+`
  void main(){
    vec3 c=readHDR(vUv,vec3(0.));
    float l=max(c.r,max(c.g,c.b));
    gl_FragColor=vec4(c*smoothstep(.85,2.3,l),1.);
  }
`;
const combineShader=hdrSampling+`
  uniform sampler2D glow;
  uniform vec2 pixel;
  void main(){
    vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
    vec3 n=readHDR(vUv+dy,vec3(0.));
    vec3 s=readHDR(vUv-dy,n);
    vec3 e=readHDR(vUv+dx,s);
    vec3 w=readHDR(vUv-dx,e);
    vec3 average=(n+s+e+w)*.25;
    vec3 c=readHDR(vUv,average);
    vec3 luma=vec3(.2126,.7152,.0722);
    float lo=min(dot(c,luma),min(min(dot(n,luma),dot(s,luma)),min(dot(e,luma),dot(w,luma))));
    float hi=max(dot(c,luma),max(max(dot(n,luma),dot(s,luma)),max(dot(e,luma),dot(w,luma))));
    float edge=smoothstep(.15,.55,(hi-lo)/max(.15,hi));
    c=mix(c,average,edge*.28)+texture2D(glow,vUv).rgb*.16;
    c=mix(vec3(dot(c,luma)),c,1.035);
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
export class PostFX{
  constructor(renderer,lowPower=false){
    this.renderer=renderer;this.direct=false;this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial());this.quad.frustumCulled=false;this.scene.add(this.quad);
    const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
    this.frame=new T.WebGLRenderTarget(1,1,{type,depthBuffer:true});this.frame.samples=0; // Avoid FP16 multisample resolves: some desktop drivers produce black tiles.
    this.glow=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});this.blur=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
    this.extract=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:extractShader,uniforms:{source:{value:this.frame.texture}},depthTest:false,depthWrite:false,toneMapped:false});
    this.soften=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:'uniform sampler2D source;uniform vec2 direction;varying vec2 vUv;void main(){vec3 c=texture2D(source,vUv).rgb*.227027;c+=texture2D(source,vUv+direction*1.384615).rgb*.316216;c+=texture2D(source,vUv-direction*1.384615).rgb*.316216;c+=texture2D(source,vUv+direction*3.230769).rgb*.07027;c+=texture2D(source,vUv-direction*3.230769).rgb*.07027;gl_FragColor=vec4(c,1.);}',uniforms:{source:{value:null},direction:{value:new T.Vector2()}},depthTest:false,depthWrite:false,toneMapped:false});
    this.combine=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:combineShader,uniforms:{source:{value:this.frame.texture},glow:{value:this.glow.texture},pixel:{value:new T.Vector2(1,1)}},depthTest:false,depthWrite:false,toneMapped:true});
  }
  resize(w,h,pixelRatio){if(this.direct){this.frame.setSize(1,1);this.glow.setSize(1,1);this.blur.setSize(1,1);return;}this.frame.setSize(Math.max(1,Math.floor(w*pixelRatio)),Math.max(1,Math.floor(h*pixelRatio)));this.glow.setSize(Math.max(1,Math.round(w*pixelRatio/4)),Math.max(1,Math.round(h*pixelRatio/4)));this.blur.setSize(this.glow.width,this.glow.height);this.combine.uniforms.pixel.value.set(1/this.frame.width,1/this.frame.height);}
  pass(material,target){this.quad.material=material;this.renderer.setRenderTarget(target);this.renderer.render(this.scene,this.camera);}
  render(scene,camera){
    const r=this.renderer;if(this.direct){r.setRenderTarget(null);r.render(scene,camera);return;}r.setRenderTarget(this.frame);r.render(scene,camera);
    this.pass(this.extract,this.glow);this.soften.uniforms.source.value=this.glow.texture;this.soften.uniforms.direction.value.set(1/this.glow.width,0);this.pass(this.soften,this.blur);
    this.soften.uniforms.source.value=this.blur.texture;this.soften.uniforms.direction.value.set(0,1/this.glow.height);this.pass(this.soften,this.glow);this.pass(this.combine,null);
  }
}
