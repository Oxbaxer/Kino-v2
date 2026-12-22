import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {run,forget}=createRequire(import.meta.url)('../web/js/live-setup.js');
test('a failed installation stops there and goes on from the same step',async()=>{
  const ran=[];
  let broken=true;
  const steps=[['a','A',async()=>ran.push('a')],['b','B',async()=>{ran.push('b');if(broken)throw Error('panne');}],['c','C',async()=>ran.push('c')]];
  const seen=[];
  const first=await run(steps,[],(id,done)=>seen.push([id,done.length]));
  assert.deepEqual([first.done,first.failed,first.error.message],[['a'],'b','panne']);
  assert.deepEqual(seen,[['a',0],['b',1]]);
  broken=false;
  const second=await run(steps,first.done,()=>{});
  assert.deepEqual([second.done,second.failed],[['a','b','c'],undefined]);
  assert.deepEqual(ran,['a','b','b','c']);
});
test('a corrected account is sent again, the rest is not',()=>{
  const old={name:'Ana',password:'abcd'};
  assert.deepEqual(forget(['language','account'],old,{name:'Ana',password:'efgh'}),['language']);
  assert.deepEqual(forget(['language','account'],old,{...old}),['language','account']);
});
test('a brand-new server is set up in the mockup, never in the classic interface',()=>{
  const account=readFileSync(new URL('../web/js/live-account.js',import.meta.url),'utf8');
  assert.doesNotMatch(account,/\/gestion\/'/);
  assert.match(account,/live\.setup\(/);
});
test('a library made before the folders were changed is taken away first',()=>{
  const {stale}=createRequire(import.meta.url)('../web/js/live-setup.js');
  const id=(type,path,name)=>'library:'+JSON.stringify([type,path,name]);
  const films=id('movies','/media/Films','Films'),series=id('tvshows','/media/S','Séries');
  assert.deepEqual(stale(['language',films,series],[films]),[{id:series,name:'Séries'}]);
  assert.deepEqual(stale(['language',films],[films,series]),[]);
});
test('an empty library opens by itself once the server has stopped finding titles',()=>{
  const {settled}=createRequire(import.meta.url)('../web/js/live-setup.js');
  assert.equal(settled(0,0),false);
  assert.equal(settled(0,12),false);
  assert.equal(settled(12,40),false);
  assert.equal(settled(40,40),true);
});
test('a server still starting is neither new nor ready',()=>{
  const {phase}=createRequire(import.meta.url)('../web/js/live-account.js');
  assert.equal(phase({id:'a',startupWizardCompleted:false}),'starting');
  assert.equal(phase(undefined),'starting');
  assert.equal(phase({Id:'a',StartupWizardCompleted:false}),'new');
  assert.equal(phase({Id:'a',StartupWizardCompleted:true}),'ready');
});
