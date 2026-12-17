import * as T from './vendor/three.module.js';
import {JOURNEY} from './journey.js?v=0.29';
import {terrainSurfaceHeight} from './terrain-shape.js?v=0.29';

const profiles = {
  city:   {rain: 1,  sand: 0, snow: 0, wetness: .8},
  desert: {rain: 0,  sand: 1, snow: 0, wetness: 0},
  snow:   {rain: 0,  sand: 0, snow: 1, wetness: 0},
  jungle: {rain: .4, sand: 0, snow: 0, wetness: .55},
  forest: {rain: 0, sand: 0, snow: 0, wetness: .32, mist: 1}
};

export function weatherProfile(from, to=from, mix=0) {
  const a=profiles[from]||profiles.city, b=profiles[to]||a, t=T.MathUtils.clamp(mix,0,1);
  return {
    rain: a.rain*(1-t)+b.rain*t,
    sand: a.sand*(1-t)+b.sand*t,
    snow: a.snow*(1-t)+b.snow*t,
    mist:(a.mist||0)*(1-t)+(b.mist||0)*t,
    wetness: a.wetness*(1-t)+b.wetness*t
  };
}

// A single immutable seed buffer per layer. Travel and time are the only motion inputs.
function particles(count, points, anchored) {
  const data=Float32Array.from({length:count*4},(_,i)=>{
    const x=Math.sin((i+11)*137.1+27.7)*43758.5453;
    return x-Math.floor(x);
  });
  if(anchored){
    // Local to the same 126 m section as the trees, with space for both seams.
    for(let i=0;i<data.length;i+=4){
      const x=(data[i]<.5?-1:1)*(13+data[i+1]*14);
      const z=JOURNEY.regionAnchor-7-data[i+2]*(JOURNEY.regionLength-14);
      data[i]=x;
      data[i+1]=terrainSurfaceHeight('forest',x,z)+.88+data[i+3]*1.3;
      data[i+2]=z;
    }
  }
  if(points) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
    g.setAttribute('weatherSeed',new T.BufferAttribute(data,4));
    return g;
  }
  const base=new T.PlaneGeometry(1,1), g=new T.InstancedBufferGeometry();
  g.index=base.index;
  g.setAttribute('position',base.attributes.position);
  g.setAttribute('uv',base.attributes.uv);
  g.setAttribute('weatherSeed',new T.InstancedBufferAttribute(data,4));
  g.instanceCount=count;
  return g;
}

const layers = {
  rain: {
    count:900, mobile:420, color:0xb0cbdf, alpha:.30,
    motion:`
      vec3 p=vec3(s.x*68.-34.,32.-mod(s.y*32.+weatherTime*22.,32.),s.z*110.-92.+weatherZ);
      p.x+=p.y*.13;
      p+=vec3(position.x*.044+position.y*.13,position.y*(.72+s.w*.52),0.);
    `,
    mask:`float a=(1.-smoothstep(.1,.5,abs(particleUv.x-.5)))*sin(particleUv.y*3.141593);`
  },
  snow: {
    count:940, mobile:480, color:0xf3f8ff, alpha:.76, points:true,
    motion:`
      float gust=weatherTime*6.8+sin(weatherTime*1.35+s.z*5.)*2.7;
      vec3 p=vec3(mod(s.x*76.+gust,76.)-38.+sin(s.z*18.+weatherTime*1.1)*1.6,
                  24.-mod(s.y*24.+weatherTime*(2.5+s.w*2.),24.),
                  s.z*115.-95.+weatherZ+sin(weatherTime*.7+s.x*6.)*1.2);
    `,
    mask:`vec2 q=gl_PointCoord*2.-1.;float a=1.-smoothstep(.13,1.,dot(q,q));`
  },
  sand: {
    count:550, mobile:300, color:0xffdc9e, alpha:.48,
    motion:`
      float gust=weatherTime*13.+sin(weatherTime*1.65+s.z*3.)*2.;
      vec3 p=vec3(mod(s.x*84.+gust+s.z*4.,84.)-42.,
                  .45+s.y*7.+sin(weatherTime*1.3+s.z*4.)*.4,s.z*99.-81.+weatherZ);
      p.xy+=vec2(position.x*(.12+s.w*.58),position.y*.055+position.x*.052);
    `,
    mask:`vec2 q=particleUv*2.-1.;float a=1.-smoothstep(.08,1.,dot(q,q));`
  },
  mist: {
    count:52, mobile:30, color:0x9ba5ff, alpha:.27, anchored:true,
    motion:`
      phase=s.z*3.1;
      vec3 p=s.xyz;
      p.xy+=vec2(position.x*(12.+s.w*9.),position.y*(2.5+s.w*3.));
      crosswindX=abs(p.x);
    `,
    mask:`
      vec2 q=particleUv*2.-1.;
      q.y+=.13*sin(phase+q.x*6.)+.07*sin(phase*1.7+q.x*13.);
      float a=pow(max(0.,1.-dot(q,q)),2.)*smoothstep(7.,13.,crosswindX);
    `
  },
  // One shared draw for ground-level blowing sand and spindrift, even during the crossing.
  dust: {
    count:22, mobile:13, color:0xffd18a, alpha:.35,
    motion:`
      float gust=weatherTime*8.+sin(weatherTime*1.65+s.z*3.)*2.;
      vec3 p=vec3(mod(s.x*112.+gust+s.z*17.,112.)-56.,
                  1.65+s.y*4.8,s.z*90.-74.+weatherZ);
      p.xy+=vec2(position.x*(17.+s.w*17.),position.y*(3.3+s.x*4.)+position.x*1.1);
      // Keep warning stripes and mobs readable under the moving front.
      crosswindX=p.x;
      strength=.74+.26*sin(weatherTime*1.3+s.w*16.);
      phase=weatherTime*.95+s.z*32.;
    `,
    mask:`
      vec2 q=particleUv*2.-1.;
      float swirl=sin(q.x*5.-phase)+.42*sin(q.x*11.+phase);
      float y=q.y+.13*swirl;
      float plume=max(0.,1.-q.x*q.x-y*y);
      float wisps=.78+.22*sin(y*13.+q.x*3.+phase);
      float laneFade=.33+.67*smoothstep(3.,13.,abs(crosswindX));
      float a=plume*plume*wisps*strength*laneFade*(1.-smoothstep(.76,1.,abs(q.y)));
    `
  }
};

const vertexShader=layer=>`
  attribute vec4 weatherSeed;
  uniform float weatherTime,weatherZ,weatherDpr;
  varying vec2 particleUv;
  varying float strength,phase,crosswindX;
  #include <fog_pars_vertex>
  void main(){
    vec4 s=weatherSeed;
    particleUv=uv;
    strength=1.;
    crosswindX=0.;
    phase=0.;
    ${layer.motion}
    vec4 mvPosition=${layer.anchored?'modelViewMatrix':'viewMatrix'}*vec4(p,1.);
    gl_Position=projectionMatrix*mvPosition;
    ${layer.points?'gl_PointSize=clamp((.55+s.w)*weatherDpr*145./max(18.,-mvPosition.z),1.,weatherDpr*4.);':''}
    #include <fog_vertex>
  }
`;
const fragmentShader=layer=>`
  uniform float weatherAlpha;
  uniform vec3 weatherColor;
  varying vec2 particleUv;
  varying float strength,phase,crosswindX;
  #include <fog_pars_fragment>
  void main(){
    ${layer.mask}
    gl_FragColor=vec4(weatherColor,a*weatherAlpha);
    #include <fog_fragment>
    #include <colorspace_fragment>
  }
`;

const sandColor=new T.Color(layers.dust.color), frostColor=new T.Color(0xe4eeff);
export class Weather {
  constructor(scene,mobile=false) {
    this.uniforms={weatherTime:{value:0},weatherZ:{value:0},weatherDpr:{value:1}};
    this.layers={};
    this.enabled=true;
    this.weights=weatherProfile('city');
    for(const [name,layer] of Object.entries(layers)) {
      const uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),...this.uniforms,
        weatherAlpha:{value:0},weatherColor:{value:new T.Color(layer.color)}};
      const material=new T.ShaderMaterial({
        uniforms,transparent:true,depthWrite:false,depthTest:true,toneMapped:false,fog:true,
        vertexShader:vertexShader(layer),fragmentShader:fragmentShader(layer)
      });
      const ParticleType=layer.points?T.Points:T.Mesh;
      const object=new ParticleType(particles(mobile?layer.mobile:layer.count,layer.points,layer.anchored),material);
      object.frustumCulled=false;
      if(layer.anchored){
        object.geometry.boundingSphere=new T.Sphere(new T.Vector3(0,0,JOURNEY.regionAnchor-JOURNEY.regionLength/2),JOURNEY.regionLength*.6);
        object.frustumCulled=true;
      }
      object.castShadow=object.receiveShadow=object.visible=false;
      scene.add(object);
      this.layers[name]={object,uniforms};
    }
  }

  update(time,z,from,to,mix,dpr=1,regions=null) {
    const w=this.weights=this.enabled?weatherProfile(from,to,mix):{rain:0,sand:0,snow:0,mist:0,wetness:0};
    this.uniforms.weatherTime.value=time;
    this.uniforms.weatherZ.value=z;
    this.uniforms.weatherDpr.value=dpr;
    for(const name in this.layers) {
      const {object,uniforms}=this.layers[name];
      const dust=name==='dust',weight=dust?w.sand+.39*w.snow:w[name];
      if(layers[name].anchored&&regions){
        // Region promotion rebases the road and camera together. Never scroll
        // or respawn fog with the camera, including before the squad crosses.
        const forest=regions.find(r=>r.biome.id==='forest');
        object.visible=this.enabled&&!!forest;
        if(forest)object.position.z=forest.offset;
        uniforms.weatherAlpha.value=object.visible?layers[name].alpha:0;
        continue;
      }
      object.visible=weight>.005;
      uniforms.weatherAlpha.value=weight*layers[name].alpha;
      if(dust&&object.visible)uniforms.weatherColor.value.lerpColors(sandColor,frostColor,.39*w.snow/weight);
    }
    return w;
  }
}
