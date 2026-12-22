import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../web/js/live-account.js',import.meta.url),'utf8');

function fixture(state){
  const form={elements:{pw:{focus(){}}}};
  const node={focus(){},classList:{add(){},toggle(){}}};
  const view={querySelector:q=>q==='form'?form:q==='[data-back]'?null:node,querySelectorAll:()=>[]};
  const document={addEventListener(){},documentElement:node,querySelector:()=>node};
  const requests=[];
  const window={KinoLive:{uid:'user'},KinoFeatures:{all:()=>({})},
    KinoArt:{esc:s=>String(s).replaceAll('<','&lt;')},
    KinoInvitation:{codeOf:s=>s,closedText:s=>'closed '+s}};
  const location={hash:'#/invitation/example',origin:'http://example.test'};
  const fetch=async (url,options)=>{
    requests.push([url,options.method]);
    return {ok:true,json:async()=>({ok:true,data:{state,note:'<guest>'}})};
  };
  runInNewContext(source,{tr,trn,KinoI18n,window,document,location,fetch});
  return {view,window,requests,account:window.KinoAccount};
}
for(const state of ['open','expired','used']){
  test('invite view '+state+' only checks status on entry',async()=>{
    const {view,account,requests}=fixture(state);
    await account.show(view,'invite');
    assert.deepEqual(requests,[['/keys-api/invitation/example','GET']]);
    if(state==='open'){
      assert.match(view.innerHTML,/Créer mon profil/);
      assert.match(view.innerHTML,/&lt;guest>/);
      assert.match(view.innerHTML,/autocomplete="new-password"/);
    }else{
      assert.ok(view.innerHTML.includes('closed '+state));
      assert.doesNotMatch(view.innerHTML,/<form/);
    }
  });
}
test('administrator actions disappear when the active policy changes',()=>{
  const {account,window}=fixture();
  const me={Id:'user',Name:'Test',Policy:{IsAdministrator:true}};
  account.apply(me);
  assert.match(account.profile().html,/Inviter quelqu/);
  account.apply({...me,Policy:{IsAdministrator:false}});
  assert.doesNotMatch(account.profile().html,/#\/serveur/);
  assert.throws(()=>account.apply({...me,Id:'other'}));
  assert.throws(()=>account.apply({...me,Policy:{IsDisabled:true}}));
  assert.equal(window.KinoLive.admin,false);
});
test('revocation clears a previously active administration grant',()=>{
  const {account,window}=fixture();
  account.apply({Id:'user',Name:'Test',Policy:{IsAdministrator:true}});
  assert.throws(()=>account.apply({Id:'user',Name:'Test',Policy:{IsDisabled:true}}));
  assert.equal(window.KinoLive.admin,false);
  assert.equal(window.KinoLive.access.play,false);
});
