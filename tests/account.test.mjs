import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {rights,publicProfiles,accept,entry}=createRequire(import.meta.url)('../web/js/live-account.js');
test('server restrictions and owner switches both apply',()=>{
  const flags=rights({EnableContentDownloading:false,EnableRemoteAccess:false,SyncPlayAccess:'JoinGroups',EnableMediaPlayback:false},id=>id!=='requests');
  assert.deepEqual([flags.admin,flags.download,flags.away,flags.together,flags.create,flags.play,flags.ask],[false,false,false,true,false,false,false]);
  assert.equal(rights({IsAdministrator:true,IsDisabled:true}).admin,false);
  assert.equal(rights({IsAdministrator:true}).admin,true);
  assert.equal(rights({},()=>false).download,false);
});
test('chooser uses only public non-disabled profiles and never exposes policy details',()=>{
  const list=publicProfiles([{Name:'Test',Id:'abc',Policy:{IsAdministrator:true}},{Name:'Hidden',Id:'def',Policy:{IsHidden:true}},{Name:'Off',Id:'ef',Policy:{IsDisabled:true}}]);
  assert.deepEqual(list,[{name:'Test',letter:'T',image:''}]);
});
test('account activation is not repeated if subsequent sign-in fails',async()=>{
  let calls=[];
  const result=await accept(async()=>{calls.push('create');return {name:'Test'};},async()=>{calls.push('signin');throw Error();});
  assert.equal(result,'created');
  assert.deepEqual(calls,['create','signin']);
  await assert.rejects(accept(async()=>{throw Error('expired')},async()=>assert.fail()),/expired/);
});
test('a signed-in invitation never replaces the active account',()=>{
  assert.equal(entry('#/invitation/example',true),'occupied');
  assert.equal(entry('#/invitation/example',false),'invite');
  assert.deepEqual([true,false].map(on=>entry('#/federation/abc',on)),['link','link']);
  assert.equal(entry('#/serveur',false),'login');
  assert.equal(entry('#/serveur',true),'app');
});
