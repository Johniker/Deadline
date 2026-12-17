import test from 'node:test';import assert from 'node:assert/strict';import * as T from '../dist/vendor/three.module.js';import {Weather,weatherProfile} from '../dist/weather.js';
import {regionRoute} from '../dist/region-route.js';
import {JOURNEY} from '../dist/journey.js';
test('each world has a readable weather identity and lighter rain in the jungle',()=>{assert.equal(weatherProfile('forest').mist,1);assert.equal(weatherProfile('city').rain,1);assert.equal(weatherProfile('desert').sand,1);assert.equal(weatherProfile('snow').snow,1);assert.ok(weatherProfile('jungle').rain>0&&weatherProfile('jungle').rain<weatherProfile('city').rain);});
test('weather weights crossfade continuously and never exceed their budgets',()=>{for(const[a,b]of [['city','desert'],['desert','snow'],['snow','jungle'],['jungle','forest'],['forest','city']]){assert.deepEqual(weatherProfile(a,b,0),weatherProfile(a));assert.deepEqual(weatherProfile(a,b,1),weatherProfile(b));const m=weatherProfile(a,b,.5);for(const k of Object.keys(m)){assert.ok(m[k]>=0&&m[k]<=1);assert.equal(m[k],(weatherProfile(a)[k]+weatherProfile(b)[k])/2);}}});
test('mobile atmosphere uses fewer fixed GPU particles, no textures or shadow passes, and reuses geometry',()=>{const mobile=new Weather(new T.Scene(),true),desktop=new Weather(new T.Scene(),false);for(const name of ['rain','sand','snow','mist']){const a=mobile.layers[name].object,b=desktop.layers[name].object;assert.ok(a.geometry.attributes.weatherSeed.count<b.geometry.attributes.weatherSeed.count);}const geometry=mobile.layers.rain.object.geometry;mobile.update(4,-30,'city','desert',.2,3);mobile.update(4,-30,'city','desert',.2,3);assert.equal(mobile.uniforms.weatherTime.value,4);assert.equal(mobile.layers.rain.object.geometry,geometry);for(const l of Object.values(mobile.layers)){assert.equal(l.object.castShadow,false);assert.equal(l.object.material.depthWrite,false);assert.ok(l.uniforms.fogColor);assert.equal(l.object.material.map,undefined);}mobile.enabled=false;mobile.update(4,-30,'city','desert',0,3);assert.ok(Object.values(mobile.layers).every(l=>!l.object.visible));});

test('the same gust layer carries sand and snow across a crossing and stops in rain',()=>{
  const weather=new Weather(new T.Scene(),true);
  const {object,uniforms}=weather.layers.dust;
  const gust=mix=>{
    weather.update(2,-100,'desert','snow',mix,2);
    assert.equal(object.visible,true);
    assert.ok(Object.values(weather.layers).filter(l=>l.object.visible).length<=3);
    return uniforms.weatherColor.value.clone().multiplyScalar(uniforms.weatherAlpha.value);
  };
  const expected=gust(0).lerp(gust(1),.5),actual=gust(.5);
  for(const c of ['r','g','b'])assert.ok(Math.abs(expected[c]-actual[c])<1e-6);
  weather.update(4,0,'jungle','city',.5,2);
  assert.equal(object.visible,false);
  assert.deepEqual(Object.keys(weather.layers).filter(k=>weather.layers[k].object.visible),['rain']);
});

test('forest mist stays with its trees on approach, crossing, arrival and exit',()=>{
  const weather=new Weather(new T.Scene(),true);
  const {object,uniforms}=weather.layers.mist;
  const seeds=object.geometry.attributes.weatherSeed;
  const locations=Array.from({length:seeds.count},(_,i)=>seeds.getZ(i));
  for(const z of locations)assert.ok(z<JOURNEY.regionAnchor&&z>JOURNEY.regionAnchor-JOURNEY.regionLength);
  const route=regionRoute(12,2.4),forest=route[1];
  for(const distance of [0,60,78,94,116,126]){
    weather.update(distance/10,-distance-2.4,'jungle','forest',distance/126,2,route);
    assert.ok(object.visible);
    assert.equal(object.position.z,forest.offset);
    assert.ok(uniforms.weatherAlpha.value>0);
    assert.deepEqual(locations,Array.from({length:seeds.count},(_,i)=>seeds.getZ(i)));
  }
  const arrival=regionRoute(13,2.4);
  weather.update(15,-2.4,'forest','city',0,2,arrival);
  assert.ok(Math.abs(object.position.z-forest.offset-JOURNEY.regionLength)<1e-6);
  assert.equal(object.position.z,arrival[0].offset);
  weather.update(24,-121.4,'forest','city',1,2,arrival);
  assert.equal(object.position.z,arrival[0].offset);
  assert.ok(!object.material.vertexShader.includes('weatherTime*'));
  assert.ok(!object.material.vertexShader.includes('+weatherZ'));
  weather.enabled=false;
  weather.update(25,0,'forest','city',0,2,arrival);
  assert.equal(object.visible,false);
});
