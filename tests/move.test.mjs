// « Changer de catalogue » on a title's page (web/js/live-move.js).
import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {choices}=createRequire(import.meta.url)('../web/js/live-move.js');
globalThis.document??={documentElement:{lang:'fr'}};

test('each catalogue says what is free, or that it is closed; its folder only when it has several',()=>{
  const out=choices([{library:'Films',path:'/dossiers/Film',several:false,open:true,freeGb:334},
    {library:'Animés',path:'/dossiers/Autres',several:true,open:false,freeGb:null},{library:'Docs',path:'/media/Docs',several:false,open:true,freeGb:null}]);
  assert.deepEqual(out.map(c=>[c.name,c.folder,c.state,c.open]),[['Films','','334 Go libres',true],['Animés','Autres','Pas encore autorisé',false],['Docs','','',true]]);
});
