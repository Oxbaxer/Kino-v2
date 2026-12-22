// The profile's picture on a real server: one of Kino's twelve drawings, or an own image framed by hand. The drawings
// and the cleaning of photos (place, device and date removed) come from Kino v1's avatars.js, loaded when needed.
(function(){
  'use strict';
  const live=window.KinoLive;
  if(!live)return;
  const {esc}=window.KinoArt;
  const SIZE=260;
  let loading;
  const kit=()=>loading??=new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='/gestion/avatars.js';
    s.onload=()=>resolve(window.KinoAvatars);
    s.onerror=()=>{loading=null;s.remove();reject(Error(tr('Les images de profil sont indisponibles. Réessaie dans un instant.')));};
    document.head.append(s);
  });
  /** The server has the new picture: every place that shows it follows. */
  async function refresh(){
    window.KinoAccount.apply(await window.KinoServer.api('/Users/Me'));
    window.KinoProfiles.current().image=live.person.image;
    dispatchEvent(new Event('kino:refreshed'));
  }
  async function open(back){
    const dialog=window.KinoSharing.dialog(tr('Mon image'),back);
    const body=dialog.querySelector('.screening-body');
    let avatars;
    try{avatars=await kit();}catch(err){body.innerHTML='<p role="alert">'+esc(err.message)+'</p>';return;}
    if(!dialog.open)return;
    const say=text=>{body.querySelector('[role=status]').textContent=text;};
    async function run(job){
      if(body.inert)return;
      body.inert=true;
      say(tr('Enregistrement…'));
      try{await job();await refresh();dialog.close();}
      catch(err){say(err.message||tr('L’image n’a pas pu être enregistrée.'));}
      finally{body.inert=false;}
    }
    const send=async(source,frame)=>{
      const clean=await avatars.sanitizeImageFile(source,frame);
      await window.KinoServer.uploadUserAvatar(clean.base64,clean.mime);
    };
    function choose(){
      body.innerHTML=`<div class="avatar-grid">${avatars.PRESETS.map(p=>`<button type="button" data-focus data-preset="${esc(p.id)}" aria-label="${esc(p.label)}" title="${esc(p.label)}"><img src="${esc(avatars.presetUrl(p.id))}" alt="" width="96" height="96"></button>`).join('')}</div>
        <button type="button" class="btn glass" data-focus data-import>${tr('Choisir une photo')}</button>
        ${live.person.image?'<button type="button" class="btn glass" data-focus data-reset>'+tr('Revenir à mon initiale')+'</button>':''}
        <input type="file" accept="image/*" hidden>
        <p>${tr('Le lieu, la date et l’appareil inscrits dans ta photo sont effacés avant l’envoi.')}</p><p role="status"></p>`;
      const file=body.querySelector('input');
      body.querySelectorAll('[data-preset]').forEach(b=>{b.onclick=()=>run(async()=>{
        const drawing=avatars.PRESETS.find(p=>p.id===b.dataset.preset);
        await send(new Blob([drawing.svg],{type:'image/svg+xml'}));
      });});
      body.querySelector('[data-import]').onclick=()=>file.click();
      const reset=body.querySelector('[data-reset]');
      if(reset)reset.onclick=()=>run(()=>window.KinoServer.deleteUserAvatar());
      file.onchange=()=>{if(file.files[0])frame(file.files[0]);};
      body.querySelector('button').focus({preventScroll:true});
    }
    async function frame(file){
      const img=new Image(),url=URL.createObjectURL(file);
      img.src=url;
      try{await img.decode();}catch{say(tr('Cette image ne peut pas être lue. Essaie une photo JPEG ou PNG.'));return;}
      finally{URL.revokeObjectURL(url);}
      const at={zoom:1,offsetX:0,offsetY:0};
      body.innerHTML=`<canvas class="avatar-frame" width="${SIZE}" height="${SIZE}" tabindex="0" data-focus role="img" aria-label="${tr('Cadrage de ta photo. Glisse-la, ou utilise les flèches.')}"></canvas>
        <label>${tr('Zoom')}<input type="range" min="1" max="3" step="0.05" value="1" data-focus></label>
        <button type="button" class="btn glass glass--prime" data-focus data-save>${tr('Enregistrer')}</button>
        <button type="button" class="btn glass" data-focus data-cancel>${tr('Choisir une autre image')}</button><p role="status"></p>`;
      const canvas=body.querySelector('canvas'),pen=canvas.getContext('2d');
      const crop=()=>avatars.computeCropRect({imgW:img.naturalWidth,imgH:img.naturalHeight,...at});
      function paint(){
        const c=crop();
        pen.clearRect(0,0,SIZE,SIZE);
        pen.drawImage(img,c.sx,c.sy,c.sw,c.sh,0,0,SIZE,SIZE);
      }
      function move(dx,dy){
        const c=crop(),scale=c.sw/canvas.clientWidth,keep=(v,max)=>Math.max(-max,Math.min(max,v));
        at.offsetX=keep(at.offsetX+dx*scale,c.maxOffsetX);
        at.offsetY=keep(at.offsetY+dy*scale,c.maxOffsetY);
        paint();
      }
      canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
      canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))move(e.movementX,e.movementY);};
      canvas.onkeydown=e=>{
        const step={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
        if(step&&document.documentElement.dataset.screen!=='tv'){e.preventDefault();e.stopPropagation();move(...step);}
      };
      body.querySelector('input').oninput=e=>{at.zoom=Number(e.target.value);move(0,0);};
      body.querySelector('[data-cancel]').onclick=choose;
      body.querySelector('[data-save]').onclick=()=>run(()=>send(file,{...at}));
      paint();
      body.querySelector('[data-save]').focus({preventScroll:true});
    }
    choose();
  }
  live.avatar=open;
})();
