import './lang.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const V=require('../web/js/previews.js'),K=require('../web/js/skips.js');
const size=o=>({Width:320,Height:172,TileWidth:10,TileHeight:10,ThumbnailCount:747,Interval:10000,...o});
const address=w=>`http://x/Videos/a/Trickplay/${w}/0.jpg?mediaSourceId=m&ApiKey=k`;

test('the server\'s sheets are found for the version played, in the size closest to what is shown',()=>{
  const p=V.of({m:{320:size(),1280:size({Width:1280})},n:{320:size({Height:1})}},'m',address);
  assert.deepEqual(p,{url:'http://x/Videos/a/Trickplay/320/{n}.jpg?mediaSourceId=m&ApiKey=k',width:320,height:172,cols:10,rows:10,count:747,intervalMs:10000});
  for(const none of [null,undefined,{},{m:{}},{other:{320:size()}},{m:{320:size({ThumbnailCount:0})}}])assert.equal(V.of(none,'m',address),null);
});
test('a moment has one picture: its sheet, column and row; past the end, the last one',()=>{
  const p=V.of({m:{320:size()}},'m',address);
  assert.deepEqual(V.at(p,0),{sheet:0,col:0,row:0});
  assert.deepEqual(V.at(p,129.9),{sheet:0,col:2,row:1});
  assert.deepEqual(V.at(p,1000),{sheet:1,col:0,row:0});
  assert.deepEqual(V.at(p,99999),{sheet:7,col:6,row:4});
  assert.deepEqual(V.at(p,-3),{sheet:0,col:0,row:0});
});
const list=(...c)=>c.map(([name,at])=>({name,at,kind:K.kind(name)}));
test('an opening is offered to skip, up to the next chapter',()=>{
  const r=K.ranges(list(['Chapter 1',0],['Intro',60],['Chapter 2',86],['End Credits',1259],['Chapter 3',1279]),1289,true);
  assert.deepEqual(r.map(x=>[x.kind,x.from,x.to]),[['intro',60,86],['next',1259,1279]]);
  assert.equal(K.at(r,59),null);
  assert.equal(K.at(r,60).label,'Passer le générique');
  assert.equal(K.at(r,85.5),null);
  assert.equal(K.at(r,1270).label,'Épisode suivant');
});
test('credits lead to the next episode only when there is one; doubtful chapters offer nothing',()=>{
  assert.deepEqual(K.ranges(list(['Credits',5000]),5700,false),[]);
  assert.deepEqual(K.ranges(list(['Intro',0],['Suite',900]),2700,true),[]);   // a whole first part
  assert.deepEqual(K.ranges(list(['Intro',0],['Suite',4]),2700,true),[]);
  assert.deepEqual(K.ranges(list(['Credits',0],['Suite',90]),2700,true),[]);   // credits at the start
  assert.deepEqual(K.ranges([],2700,true),[]);
});
test('what the server heard fills what the file does not name',()=>{
  const seg=(Type,a,b)=>({Type,StartTicks:a*1e7,EndTicks:b*1e7}),heard=[seg('Outro',640,670),seg('Intro',18.2,58),seg('Commercial',100,160),seg('Preview',655,670)];
  const r=K.ranges(list(['Chapter 1',0]),670,true,heard);
  assert.deepEqual(r.map(x=>[x.kind,x.from,x.to]),[['intro',18.2,58],['next',640,670]]);
  assert.deepEqual(K.ranges(list(['Intro',20],['Suite',60]),670,false,heard).map(x=>x.from),[20]);   // named by the file
  assert.deepEqual(K.ranges([],485,true,[seg('Outro',232,277),seg('Intro',0,400)]),[]);   // heard in the wrong place
  assert.deepEqual(K.ranges([],670,true,undefined),[]);
});
test('usual chapter names are read, and shown in the viewer\'s language',()=>{
  assert.deepEqual(['Intro','Opening','Recap','Ending','Closing Credits','Générique de Fin','L’introduction de Paul','Scene 1',''].map(K.kind),
    ['intro','intro','recap','credits','credits','credits','','','']);
  assert.deepEqual(['Chapter 03','End Credits','Opening','La fuite'].map(K.label),['Chapitre 3','Générique de fin','Générique','La fuite']);
});
