import './lang.mjs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {route,modules,adminArg,groups}=createRequire(import.meta.url)('../web/js/live-admin.js');
test('remote arrows navigate between settings without editing a closed select',()=>{
  let press,focused,prevented=false;
  const control=(top,type)=>({
    closest:q=>q.includes('studio')?{}:null,
    matches:q=>q.includes(type),
    getBoundingClientRect:()=>({top,left:0,width:100,height:40}),
    focus(){focused=type;},scrollIntoView(){}
  });
  const a=control(0,'select'),b=control(120,'input');
  const document={documentElement:{dataset:{screen:'tv'},classList:{add(){}}},
    activeElement:a,querySelector:()=>null,querySelectorAll:()=>[a,b],addEventListener(_,fn){press=fn;}};
  const source=readFileSync(new URL('../web/js/focus.js',import.meta.url),'utf8');
  runInNewContext(source,{tr,trn,window:{KinoSpring:{reduced:()=>true}},document,getComputedStyle:()=>({})});
  press({target:a,key:'ArrowDown',preventDefault(){prevented=true;}});
  assert.equal(focused,'input');
  assert.ok(prevented);
  focused=null;
  document.documentElement.dataset.screen='desk';
  press({target:a,key:'ArrowDown',preventDefault(){throw Error('desktop must remain native');}});
  assert.equal(focused,null);
});
test('admin deep links keep arguments and stay inside the mockup',()=>{
  assert.equal(route('#/admin/users/new'),'#/serveur/users/new');
  assert.equal(route('#/admin/libraries/a%20b'),'#/serveur/libraries/a%20b');
  assert.equal(route('#/admin'),'#/serveur');
  assert.equal(route('#/films'),'#/films');
});
test('profile tabs and encoded names survive administration navigation',()=>{
  assert.equal(adminArg('#/serveur/users/123/droits'),'123/droits');
  assert.equal(adminArg('#/admin/libraries/Les%20films'),'Les films');
  assert.equal(adminArg('#/serveur'),'');
});
test('all admin sections without classic shell or style sheets',()=>{
  assert.ok(!modules.includes('admin'));
  assert.ok(new Set(modules).size===modules.length);
  const ids=Object.values(groups).flat();
  assert.equal(ids.length,24);
  assert.equal(new Set(ids).size,24);
  assert.doesNotMatch(readFileSync(new URL('../web/js/live.js',import.meta.url),'utf8'),/gestion\/#\/admin/);
});
