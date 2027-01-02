// The titles of the other Kinos among ours (web/js/others.js), the part without a page.
import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const {blend,asked,placeText,sizeOf}=createRequire(import.meta.url)('../web/js/others.js');
const T=(title,added,year=2000,mins=90)=>({title,added,year,mins});
const names=l=>l.map(t=>t.title).join(' ');

test('ours and theirs come in one order, and what is on screen never moves when more comes',()=>{
  const ours=[T('a',90),T('b',50),T('c',10)],one=[T('x',80),T('y',60)],two=[...one,T('z',20)];
  assert.equal(names(blend(ours,one,'recent',true)),'a x y');
  assert.equal(names(blend(ours,two,'recent',false)),'a x y b z c');
  assert.equal(names(blend(ours,[],'recent',false)),'a b c');
  assert.equal(names(blend([T('Éden',1),T('Zorro',1)],[T('eau',1),T('Fargo',1)],'title',false)),'eau Éden Fargo Zorro');
  assert.equal(names(blend([T('a',1,2001)],[T('b',1,2020),T('c',1,1999)],'year',false)),'b a c');
});

test('the others are only asked what they can answer',()=>{
  assert.equal(asked('film',{where:'',sort:'title',genre:'Drame',show:'short'}),'kind=film&sort=title&genre=Drame&show=short');
  assert.equal(asked('serie',{where:'theirs',sort:'?',show:'unseen'}),'kind=serie&sort=recent');
  for(const s of [{where:'mine'},{where:'',show:'fav'},{where:'',show:'started'},{where:'',category:'Animés'}])assert.equal(asked('film',s),null);
});

test('a title says where it is, and in what quality',()=>{
  assert.deepEqual([placeText(['Sam']),placeText(['Sam','Alex']),placeText(['Sam','Alex','Camille']),placeText(['Chez Camille'])],['Chez Sam','Chez Sam et 1 autre','Chez Sam et 2 autres','Chez Camille']);
  assert.deepEqual([sizeOf({width:3840,range:'dv'}),sizeOf({width:1920,range:''}),sizeOf({width:0,range:''})],['4K · Dolby Vision','Full HD','']);
});

test('Back leaves the page of a lent title as it leaves one of ours',()=>{
  const {canReturn}=createRequire(import.meta.url)('../web/js/position.js');
  assert.equal(canReturn('#/ailleurs/k/1','#/ailleurs/k/1',false),true);
});

test('the script starts on a real server and in the demo, and shows nothing until it is told to',()=>{
  const code=readFileSync(new URL('../web/js/others.js',import.meta.url),'utf8');
  for(const KinoLive of [undefined,{access:{}}]){
    const window={KinoLive,KinoArt:{},KinoI18n:{lang:'fr'},KinoStore:{read:(k,or)=>or()}};
    runInNewContext(code,{window,tr,trn,Intl,document:{addEventListener(){}}});
    assert.equal(window.KinoOthers.row(),null);
    assert.equal(window.KinoOthers.library('film'),null);
  }
});
