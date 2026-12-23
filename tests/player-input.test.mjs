import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {action,tap,over,volumeAfter}=load('player-input');
const {qualities,problem}=load('live-media');
test('with the controls hidden, arrows move in the film; shown, they move between buttons',()=>{
  assert.equal(action('ArrowLeft',true),'rw');
  assert.equal(action('ArrowRight',true),'ff');
  assert.equal(action('Enter',true),'toggle');
  assert.equal(action('ArrowDown',true),'show');
  for(const k of ['ArrowLeft','ArrowRight','Enter','ArrowDown'])assert.equal(action(k,false),null);
});
test('the keys of a remote and the letters work in both cases',()=>{
  for(const idle of [true,false]){
    assert.equal(action('MediaPlayPause',idle),'toggle');
    assert.equal(action('MediaPlay',idle),'play');
    assert.equal(action('MediaPause',idle),'pause');
    assert.equal(action('MediaRewind',idle),'rw');
    assert.equal(action('MediaFastForward',idle),'ff');
    assert.equal(action('MediaTrackNext',idle),'next');
    assert.equal(action('F',idle),'full');
    assert.equal(action('m',idle),'mute');
    assert.equal(action('a',idle),'sheet');
  }
  assert.equal(action('z',false),null);
});
test('a video that stops just before its announced length is over, so the next episode starts',()=>{
  const media=(ended,casting=false)=>({video:{ended},casting:()=>casting});
  assert.equal(over({media:media(true),pos:1499.7,dur:1500}),true);
  assert.equal(over({media:media(false),pos:1500.2,dur:1500}),false);
  assert.equal(over({media:media(false,true),pos:1500,dur:1500}),true);
  assert.equal(over({pos:10,dur:10}),true);
});
test('two quick taps on one side jump; one tap only shows or hides the controls',()=>{
  const first=tap(null,{at:1000,x:50,width:300});
  assert.equal(first.jump,0);
  assert.equal(tap(first,{at:1200,x:60,width:300}).jump,-10);
  assert.equal(tap(tap(null,{at:0,x:290,width:300}),{at:200,x:280,width:300}).jump,10);
  assert.equal(tap(first,{at:1200,x:290,width:300}).jump,0);
  assert.equal(tap(first,{at:1500,x:60,width:300}).jump,0);
  assert.equal(tap(tap(null,{at:0,x:150,width:300}),{at:100,x:150,width:300}).jump,0);
});
test('the volume stays between silence and full, and turning it up ends the silence',()=>{
  assert.deepEqual(volumeAfter({level:.98,muted:false},.05),{level:1,muted:false});
  assert.deepEqual(volumeAfter({level:.02,muted:false},-.05),{level:0,muted:true});
  assert.deepEqual(volumeAfter({level:.5,muted:true},.05),{level:.55,muted:false});
});
test('qualities are named, and none is better than the file or the owner’s limit',()=>{
  const names=(w,l)=>qualities(w,l).map(q=>q.label);
  assert.deepEqual(names(3840),['Automatique · 4K','Haute · 1080p','Moyenne · 720p','Économie · petit écran']);
  assert.deepEqual(names(1920),['Automatique · 1080p','Moyenne · 720p','Économie · petit écran']);
  assert.deepEqual(names(3840,1920),names(1920));
  assert.equal(names(0)[0],'Automatique');
});
test('a lost connection is tried again, an unreadable file is not',()=>{
  assert.equal(problem({code:2,tries:0,reachable:true}),'retry');
  assert.equal(problem({code:4,tries:1,reachable:false}),'retry');
  assert.equal(problem({code:2,tries:3,reachable:false}),'lost');
  assert.equal(problem({code:4,tries:0,reachable:true}),'unreadable');
  assert.equal(problem({code:3,tries:0,reachable:true}),'unreadable');
  assert.equal(problem({code:2,tries:0,reachable:true,local:true}),'copy');
});
