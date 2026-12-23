import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const load=createRequire(import.meta.url);
const {fallback,takes,tint,payload,castChoices,castStep,backStep}=load('../web/js/live-native.js');
const {offer}=load('../web/js/install.js');
const luminance=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);return .2126*r+.7152*g+.0722*b;};
const info={url:'http://k/v.mkv',mimeType:'',sourceWidth:3840,
  audioTracks:[{index:1,label:'Français',lang:'fre'},{index:2,label:'Anglais',lang:'eng'}],
  subtitleTracks:[{index:3,label:'Français · SRT',lang:'fre',isExternal:true,vttUrl:'http://k/3.vtt'},{index:4,label:'Français · SRT (forcés)',lang:'fre',isExternal:true,vttUrl:'http://k/4.vtt'},{index:5,label:'Anglais · PGS',lang:'eng',isExternal:false,vttUrl:null}]};
const make=o=>payload({title:'Dune',eyebrow:'2021',byline:'',palette:['#101010','#803020'],info,settings:{audioIndex:2,subtitleIndex:4},at:61.5,limit:0,
  prefs:{size:'l',look:'yellow',bg:'light',font:'serif',position:'raised'},chapters:[{name:'Un',at:80}],headers:{},...o});

test('a file the app cannot play is asked again in simpler forms, then the page plays it',()=>{
  assert.equal(fallback('no-audio','native'),'native-aac');
  assert.equal(fallback('no-audio','native-aac'),'native-hls');
  assert.equal(fallback('error','native'),'native-hls');
  assert.equal(fallback('error','native-aac'),'native-hls');
  assert.equal(fallback('error','native-hls'),null);
  assert.equal(fallback('no-audio','native-hls'),null);
});
test('the app plays films, episodes and its own copies; the page keeps the rest',()=>{
  assert.equal(takes({}),true);
  assert.equal(takes({copy:{store:'app'}}),true);
  assert.equal(takes({copy:{store:''}}),false);
  for(const o of [{web:true},{group:{}},{together:['sam']},{trailer:true},{extra:0}])assert.equal(takes(o),false,JSON.stringify(o));
});
test('the app gets what can be skipped and where the film\'s pictures are',()=>{
  const chapters=[{name:'Générique',at:0,kind:'intro'},{name:'Un',at:26},{name:'Générique de fin',at:400,kind:'credits'}],previews={url:'http://k/{n}.jpg'};
  const p=make({chapters,previews,hasNext:true,info:{...info,durationTicks:430e7}});
  assert.deepEqual(p.skips,[{kind:'intro',label:'Passer le générique',startMs:0,endMs:26000},{kind:'next',label:'Épisode suivant',startMs:400000,endMs:430000}]);
  assert.equal(p.previews,previews);
  assert.equal(make({chapters,info:{...info,durationTicks:430e7}}).skips.length,1);
});
test('the app gets the tracks, the forced mark, the start and the subtitle look of the profile',()=>{
  const p=make({hasNext:true});
  assert.equal(p.startMs,61500);
  assert.deepEqual([p.selectedAudioIndex,p.audioLang,p.selectedSubIndex,p.subForced,p.subDisabled],[2,'eng',4,true,false]);
  assert.deepEqual(p.subtitles.map(s=>[s.index,s.selected]),[[3,false],[4,true]]);
  assert.equal(p.allSubtitles.length,3);
  assert.deepEqual(p.subtitleStyle,{color:'yellow',edge:'outline',bg:'light',size:'l',font:'serif',position:'raised'});
  assert.deepEqual(p.chapters,[{name:'Un',startMs:80000}]);
  assert.deepEqual([p.hasNext,p.hasPrev,p.mini],[true,false,false]);
  assert.deepEqual([p.skips,p.previews],[[],null]);
  assert.equal(make({settings:{audioIndex:1,subtitleIndex:-1}}).subDisabled,true);
});
test('qualities are the ones of the v2 menu, the current one named; a copy has none',()=>{
  const p=make({settings:{audioIndex:1,subtitleIndex:-1,maxBitrate:4000000}});
  assert.deepEqual(p.qualities.map(q=>q.mbit),[0,10,4,1.5]);
  assert.deepEqual([p.selectedQualityMbit,p.selectedQualityShort],[4,'720p']);
  assert.equal(make({settings:{maxBitrate:9}}).selectedQualityShort,'Auto');
  assert.deepEqual(make({info:{...info,mode:'local'}}).qualities,[]);
});
test('the accent taken from the poster stays readable on black',()=>{
  for(const c of ['#000000','#1a0b2e','#803020','#ffe0a0'])assert.ok(luminance(tint([c,c]).accent)>=.55,c);
  assert.ok(luminance(tint(['#ffffff','#ffffff']).shade)<.12);
  assert.match(tint(undefined).accent,/^#[0-9a-f]{6}$/);
});
test('a Chromecast that went on by itself: every episode it finished is seen, the last one keeps its place',()=>{
  const c={at:0,pos:900,lengths:[1500,1400,1600]};
  assert.deepEqual(castStep(c,{state:'playing',index:0,positionMs:910000}),{done:[],at:0,pos:910,over:false});
  assert.deepEqual(castStep(c,{state:'playing',index:2,positionMs:60000}),{done:[[0,1500],[1,1400]],at:2,pos:60,over:false});
  assert.deepEqual(castStep({...c,skipped:true},{state:'playing',index:1,positionMs:0}),{done:[[0,900]],at:1,pos:0,over:false});
  assert.deepEqual(castStep(c,{state:'ended',index:2,positionMs:0}),{done:[[0,1500],[1,1400],[2,1600]],at:2,pos:1600,over:true});
  assert.deepEqual(castStep(c,{state:'stopped',index:0,positionMs:0}),{done:[[0,900]],at:0,pos:900,over:true});
});
test('screens: Kino on the TV first, then Chromecasts, and a hint when there is none',()=>{
  const all=castChoices([{sessionId:'s',name:'Kino TV'}],[{id:'c',name:'Salon'}],true);
  assert.deepEqual(all.map(c=>[c.kind,c.id]),[['cast-plus','s'],['cast-classic','c']]);
  assert.deepEqual(castChoices([],[],true).map(c=>c.kind),['info','info']);
  assert.deepEqual(castChoices([],[],false).map(c=>c.kind),['info']);
});
test('Back closes what is open, then goes back a page, and leaves only from the home page',()=>{
  assert.equal(backStep({saver:true,dialog:true,route:'#/'}),'saver');
  assert.equal(backStep({dialog:true,layer:true,route:'#/'}),'dialog');
  assert.equal(backStep({layer:true,route:'#/'}),'layer');
  assert.equal(backStep({route:'#/films',pages:3}),'page');
  assert.equal(backStep({route:'#/films',pages:1}),'home');
  for(const route of ['','#/','#'])assert.equal(backStep({route,pages:9}),'leave');
  assert.equal(backStep({route:'#/films',pages:9,locked:true}),'leave');
});
test('the app offers its update; a browser offers the app only when the server has it',()=>{
  assert.equal(offer({app:true}),'app');
  assert.equal(offer({app:true,tv:true}),'tv-app');
  assert.equal(offer({apk:'/tv/kino-tv.apk'}),'download');
  assert.equal(offer({apk:'/tv/kino-tv.apk',ios:true}),'none');
  assert.equal(offer({apk:'https://elsewhere/x.apk'}),'none');
  assert.equal(offer({}),'none');
});
test('the lab serves the app and the page loads its bridge',()=>{
  const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
  assert.match(read('../docker/lab.conf'),/location \/tv\/ \{ alias \/opt\/gestion\/tv\//);
  assert.match(read('../web/index.html'),/js\/live-native\.js/);
});
