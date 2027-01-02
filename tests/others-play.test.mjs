// Titles of the other Kinos in the player (web/js/others-play.js), the part without a page.
import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const F=createRequire(import.meta.url)('../web/js/others-play.js');

test('the name of a title tells whose it is, and ours are never taken for one',()=>{
  assert.deepEqual(F.parse(F.idOf('k-_1','ab')),{kino:'k-_1',id:'ab'});
  assert.deepEqual(F.parse('far.k.ab.2.10'),{kino:'k',id:'ab',episode:[2,10]});
  for(const id of ['69a7a1f305de7e8ac36afcfdbcc4daa6','bladerunner','far',undefined])assert.equal(F.parse(id),null);
});

test('a film knows where it was left, a series which episode comes next',()=>{
  const film=F.shape({kino:'k',id:'1',kind:'film',mins:100,marks:[{s:0,e:0,at:3000,length:6000}]});
  assert.deepEqual([film.id,film.progress,film.live,film.other],['far.k.1',.5,true,true]);
  const s=F.shape({kino:'k',id:'2',kind:'serie',mins:0,seasons:[[1,[[1,'a',50],[2,'',0],[0,'sans numéro',5]]],[2,[[1,'c',50]]]],marks:[{s:1,e:1,at:0,length:3000,done:1,seen:5}]});
  assert.deepEqual(s.episodeList.map(e=>[e.season,e.ep,e.seen]),[[1,1,1],[1,2,0],[2,1,0]]);
  assert.deepEqual([s.at,s.seasonNumbers,s.episodes,s.episodeList[0].id],[[1,2,0],[1,2],[2,1],'far.k.2.1.1']);
  assert.equal(F.shape({kino:'k',id:'3',kind:'serie',seasons:[],marks:[]}).played,false);
});

test('« Reprendre » shows the one episode it goes on with',()=>{
  const c=F.going({kino:'k',id:'2',kind:'serie',mins:0,place:{s:2,e:4,at:1500,length:3000,name:'x'}});
  assert.deepEqual([c.at,c.episodeList.length,c.episodeList[0].mins],[[2,4,.5],1,50]);
  assert.equal(F.going({kino:'k',id:'1',kind:'film',mins:90,place:{s:0,e:0,at:600,length:6000}}).progress,.1);
});

test('the film reaches the player with addresses of our own, without a key',()=>{
  const say={audioTrack:s=>({index:s.Index}),subtitleTrack:s=>({index:s.Index,needsBurnIn:s.DeliveryMethod==='Encode',vttUrl:null})};
  const i=F.info('far.k.1',{play:'p',url:'/federation-play/p/master.m3u8',mode:'hls',type:'x',seconds:60,width:1920,audio:[{index:1}],subs:[{index:3,how:'file'},{index:4,how:'burn'},{index:5,how:'inside'}],chapters:[[10,'a']],marks:[['Intro',1,5]]},'https://moi',say);
  assert.deepEqual([i.url,i.isHls,i.durationTicks,i.chapters[0].startTicks],['https://moi/federation-play/p/master.m3u8',true,6e8,1e8]);
  assert.deepEqual(i.subtitleTracks.map(s=>[s.vttUrl,s.isExternal,s.needsBurnIn]),[['https://moi/federation-play/p/sub/3.vtt',true,false],[null,false,true],[null,false,false]]);
});
