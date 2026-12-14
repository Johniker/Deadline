import test from 'node:test';import assert from 'node:assert/strict';import * as T from '../dist/vendor/three.module.js';import {Weather,weatherProfile} from '../dist/weather.js';
test('each world has a readable weather identity and lighter rain in the jungle',()=>{assert.equal(weatherProfile('city').rain,1);assert.equal(weatherProfile('desert').sand,1);assert.equal(weatherProfile('snow').snow,1);assert.ok(weatherProfile('jungle').rain>0&&weatherProfile('jungle').rain<weatherProfile('city').rain);});
test('weather weights crossfade continuously and never exceed their budgets',()=>{for(const[a,b]of [['city','desert'],['desert','snow'],['snow','jungle'],['jungle','city']]){assert.deepEqual(weatherProfile(a,b,0),weatherProfile(a));assert.deepEqual(weatherProfile(a,b,1),weatherProfile(b));const m=weatherProfile(a,b,.5);for(const k of Object.keys(m)){assert.ok(m[k]>=0&&m[k]<=1);assert.equal(m[k],(weatherProfile(a)[k]+weatherProfile(b)[k])/2);}}});
test('mobile atmosphere uses fewer fixed GPU particles, no textures or shadow passes, and reuses geometry',()=>{const mobile=new Weather(new T.Scene(),true),desktop=new Weather(new T.Scene(),false);for(const name of ['rain','sand','snow']){const a=mobile.layers[name].object,b=desktop.layers[name].object;assert.ok(a.geometry.attributes.weatherSeed.count<b.geometry.attributes.weatherSeed.count);}const geometry=mobile.layers.rain.object.geometry;mobile.update(4,-30,'city','desert',.2,3);mobile.update(4,-30,'city','desert',.2,3);assert.equal(mobile.uniforms.weatherTime.value,4);assert.equal(mobile.layers.rain.object.geometry,geometry);for(const l of Object.values(mobile.layers)){assert.equal(l.object.castShadow,false);assert.equal(l.object.material.depthWrite,false);assert.ok(l.uniforms.fogColor);assert.equal(l.object.material.map,undefined);}mobile.enabled=false;mobile.update(4,-30,'city','desert',0,3);assert.ok(Object.values(mobile.layers).every(l=>!l.object.visible));});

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
