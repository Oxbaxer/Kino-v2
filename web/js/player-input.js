// What a key, a finger or the volume control asks of the player. The rules are pure; the volume is kept on this device.
// API: window.KinoPlayerInput = { action, tap, over, volumeAfter, volume, buttonHTML }
(function(){
  'use strict';
  const JUMP_S=10,DOUBLE_MS=300;
  const KEYS={MediaPlayPause:'toggle',MediaPlay:'play',MediaPause:'pause',MediaStop:'close',
    MediaRewind:'rw',MediaFastForward:'ff',MediaTrackPrevious:'prev',MediaTrackNext:'next',f:'full',m:'mute',a:'sheet','+':'louder','-':'quieter'};
  /** With the controls hidden the arrows belong to the film, as on a television. */
  const HIDDEN={ArrowLeft:'rw',ArrowRight:'ff',ArrowUp:'show',ArrowDown:'show',Enter:'toggle'};
  const action=(key,idle)=>(idle&&HIDDEN[key])||KEYS[key.length===1?key.toLowerCase():key]||null;
  /** A tap after `last`: { at, side, jump }, jump in seconds when it is the second quick one on the same side. */
  function tap(last,{at,x,width}){
    const side=x<width/3?-1:x>width*2/3?1:0;
    const jump=last&&side&&last.side===side&&at-last.at<DOUBLE_MS?side*JUMP_S:0;
    return {at,side,jump};
  }
  /** The film is over. A video often stops a little before the length its file announces: only the video knows. */
  const over=({media,pos,dur})=>media&&!media.casting()?media.video.ended:pos>=dur;
  function volumeAfter({level},by){
    const next=Math.round(Math.min(1,Math.max(0,level+by))*100)/100;
    return {level:next,muted:next===0};
  }
  if(typeof window==='undefined'){module.exports={action,tap,over,volumeAfter};return;}
  const KEY='kino2.volume';
  let now={level:1,muted:false};
  try{
    const kept=JSON.parse(localStorage.getItem(KEY));
    if(kept&&kept.level>=0&&kept.level<=1)now={level:kept.level,muted:!!kept.muted};
  }catch{}
  const wave=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>'+
    ['<path d="m16 9.5 5 5M21 9.5l-5 5"/>','<path d="M15.5 9.5a3.6 3.6 0 0 1 0 5"/>','<path d="M15.5 9.5a3.6 3.6 0 0 1 0 5M18 7a7.2 7.2 0 0 1 0 10"/>'][n]+'</svg>';
  const buttonHTML=()=>'<div class="volume"><button class="round" type="button" data-p="mute" data-focus></button>'+
    '<input type="range" min="0" max="100" step="5" data-volume aria-label="Volume"></div>';
  function paint(root,video){
    if(video){video.volume=now.level;video.muted=now.muted;}
    const b=root.querySelector('[data-p="mute"]'),slider=root.querySelector('[data-volume]');
    if(!b)return;
    const shown=now.muted?0:now.level;
    b.innerHTML=wave(!shown?0:shown<.5?1:2);
    b.setAttribute('aria-label',now.muted?tr('Remettre le son'):tr('Couper le son'));
    b.setAttribute('aria-pressed',String(now.muted));
    slider.value=Math.round(shown*100);
    slider.style.setProperty('--v',shown);
  }
  /** Changes the volume and says what it is now. change: 'mute', { by } or { to }. */
  function volume(root,video,change){
    if(change==='mute')now=now.muted?{level:now.level||.5,muted:false}:{...now,muted:true};
    else if(change&&!(now.muted&&change.by<0))now=volumeAfter({level:change.to??now.level},change.by||0);
    if(change)localStorage.setItem(KEY,JSON.stringify(now));
    paint(root,video);
    return now.muted?tr('Son coupé'):tr('Volume {x} %',{x:Math.round(now.level*100)});
  }
  window.KinoPlayerInput={action,tap,over,volumeAfter,volume,buttonHTML};
})();
