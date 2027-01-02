// « Changer de catalogue »: an administrator puts a title filed in the wrong place in another library, from its page.
// The requests service does it (/requests-api/library/…, services/requests/relocate.mjs) and everything follows: what was
// watched, the lists, the collections. The title then has another id: the page goes to it by itself.
// API: window.KinoMove = { button(t), mount(view), choices(shelves) }
(function(){
  'use strict';
  const POLL_MS=3000;
  const ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5a2 2 0 0 1 2-2h3.6l2 2.2h7.4a2 2 0 0 1 2 2v7.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z"/><path d="M9 13.3h6M12.8 11l2.3 2.3-2.3 2.3"/></svg>';
  /** What each catalogue shows: its name, its folder's when it has several, and what is free there or why it is closed. */
  const choices=shelves=>shelves.map(s=>({path:s.path,open:s.open,name:s.library,folder:s.several?s.path.split('/').pop():'',
    state:!s.open?tr('Pas encore autorisé'):s.freeGb==null?'':tr('{size} Go libres',{size:s.freeGb.toLocaleString(document.documentElement.lang||'fr')})}));
  if(typeof window==='undefined'){module.exports={choices};return;}
  const live=window.KinoLive;
  if(!live)return;
  const {esc}=window.KinoArt;
  const R=()=>window.KinoRequests;
  const button=t=>live.admin?'<button type="button" class="btn glass" data-focus data-move="'+t.id+'" hidden>'+ICON+tr('Changer de catalogue')+'</button>':'';
  /** Shown only where the service that moves titles runs (the downloads are an option of Kino). */
  async function mount(view){
    const b=view.querySelector('[data-move]');
    if(b&&await R().running())b.hidden=false;
  }
  let dialog;
  const SAY={waiting:()=>tr('Le déplacement attend son tour…'),moving:()=>tr('Les fichiers changent de dossier…'),looking:()=>tr('Kino range la fiche à sa nouvelle place…')};
  const going=move=>Boolean(move&&SAY[move.state]);
  function draw(t,body){
    dialog.innerHTML='<button class="round glass ask-close" type="button" data-close data-focus aria-label="'+tr('Fermer')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>'
      +'<div class="together-body"><p class="eyebrow"><span>'+tr('Changer de catalogue')+'</span></p><h2 class="together-title" id="move-title">'+esc(t.title)+'</h2>'+body+'</div>';
  }
  const note=text=>'<p class="together-note" role="status">'+esc(text)+'</p>';
  function place(t,data){
    if(going(data.move)){draw(t,note(SAY[data.move.state]())+note(tr('Tu peux fermer cette fenêtre : Kino continue.')));return;}
    const list=choices(data.shelves);
    const now=data.current?tr('Il est maintenant dans « {name} ».',{name:data.current}):'';
    if(!list.length){
      draw(t,note(now)+note(tr('Tu n’as pas d’autre catalogue de ce genre pour l’instant.'))
        +'<div class="actions"><a class="btn glass" data-focus data-close href="#/serveur/categories">'+tr('Créer une catégorie')+'</a></div>');
      return;
    }
    draw(t,note((now+' '+tr('Où le mettre ?')).trim())
      +'<ul class="together-people" role="list">'+list.map(c=>'<li><button type="button" class="together-person move-shelf" data-focus data-path="'+esc(c.path)+'" aria-pressed="false"'+(c.open?'':' disabled')+'>'
        +'<span class="together-name">'+esc(c.name)+(c.folder?' <small>'+esc(c.folder)+'</small>':'')+'</span><span class="together-state">'+esc(c.state)+'</span></button></li>').join('')+'</ul>'
      +(list.some(c=>!c.open)?'<p class="together-note"><a data-close href="#/serveur/libraries/dossier">'+tr('Autoriser Kino à ranger dans mes dossiers')+'</a></p>':'')
      +note(tr('Ce que chacun a vu, les listes et les collections sont gardés. Si quelqu’un regarde ce titre en ce moment, sa lecture s’arrête.'))
      +'<p class="together-note move-error" role="alert" hidden></p>'
      +'<div class="actions"><button class="btn glass glass--prime" type="button" data-focus data-go disabled>'+tr('Déplacer')+'</button></div>');
    let chosen='';
    const go=dialog.querySelector('[data-go]'),error=dialog.querySelector('.move-error');
    dialog.querySelector('.together-people').onclick=e=>{
      const b=e.target.closest('[data-path]');
      if(!b)return;
      chosen=b.dataset.path;
      dialog.querySelectorAll('[data-path]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
      go.disabled=false;
    };
    go.onclick=async()=>{
      go.disabled=true;
      go.textContent=tr('Un instant…');
      error.hidden=true;
      try{
        const move=await R().moveTitle(t.id,chosen);
        dialog.close();
        live.say(tr('« {title} » part dans « {name} ». Kino te prévient quand c’est fait.',{title:t.title,name:move.library}));
        follow(t.id);
      }catch(err){
        error.textContent=err.message;
        error.hidden=false;
        go.disabled=false;
        go.textContent=tr('Déplacer');
      }
    };
  }
  async function open(t,back){
    if(!dialog){
      dialog=document.createElement('dialog');
      dialog.className='ask together glass';
      dialog.setAttribute('aria-labelledby','move-title');
      document.body.append(dialog);
      dialog.addEventListener('close',()=>{dialog.back?.isConnected&&dialog.back.focus({preventScroll:true});});
      dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('[data-close]'))dialog.close();});
    }
    dialog.back=back;
    draw(t,note(tr('Un instant…')));
    dialog.showModal();
    try{place(t,await R().placeOfTitle(t.id));}
    catch(err){draw(t,note(err.message));}
  }
  const followed=new Set();
  /** Until the end, wherever the administrator went meanwhile. */
  async function follow(id){
    if(followed.has(id))return;
    followed.add(id);
    let move;
    do{
      await new Promise(r=>setTimeout(r,POLL_MS));
      move=await R().moveOfTitle(id).catch(()=>move);
    }while(going(move));
    followed.delete(id);
    if(!move)return;
    if(move.state==='failed'){live.say(tr('« {title} » n’a pas changé de catalogue : {reason}',{title:move.title,reason:move.error}));return;}
    await live.load().catch(()=>{});
    if(move.itemId&&location.hash==='#/titre/'+id)location.replace('#/titre/'+move.itemId);
    else if(!(scrollY>0)&&!document.querySelector('dialog[open],#player:not([hidden])'))dispatchEvent(new Event('kino:refreshed'));
    const named={title:move.title,name:move.library};
    live.say(!move.itemId?tr('« {title} » est dans « {name} ». Sa fiche apparaîtra après la prochaine analyse.',named)
      :move.partly?tr('« {title} » est dans « {name} », mais tout n’a pas pu suivre : vérifie tes listes.',named)
        :tr('« {title} » est maintenant dans « {name} ».',named));
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-move]');
    const t=b&&window.KinoData.byId(b.dataset.move);
    if(t)open(t,b);
  });
  window.KinoMove={button,mount,choices};
})();
