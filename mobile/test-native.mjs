import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const script=readFileSync(new URL('./native.js',import.meta.url),'utf8');

test('back dismisses dialogs before pausing and leaves the menu to Android',()=>{
  let back,modal;
  const clicked=[],shown=new Set();
  const document={
    addEventListener(type,fn){assert.equal(type,'deadlane-back');back=fn;},
    querySelector(){return modal;},
    getElementById(id){return {getClientRects:()=>shown.has(id)?[{}]:[],click:()=>clicked.push(id)};}
  };
  runInNewContext(script,{document,Event});
  function press(){
    const event=new Event('deadlane-back',{cancelable:true});
    back(event);
    return event.defaultPrevented;
  }
  assert.equal(press(),false);
  shown.add('pause');
  assert.equal(press(),true);
  shown.add('resume');
  modal={requestClose(){modal=null;}};
  assert.equal(press(),true);
  assert.equal(modal,null);
  assert.equal(press(),true);
  shown.clear();
  shown.add('back-menu');
  assert.equal(press(),true);
  shown.clear();
  shown.add('bestiary-back');
  assert.equal(press(),true);
  assert.deepEqual(clicked,['pause','resume','back-menu','bestiary-back']);
});
