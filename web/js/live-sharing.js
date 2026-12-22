// Shared viewing and device-independent links into the real catalogue.
(function(){
  'use strict';
  function resolveItem(titles,id){
    for(const t of titles){
      if(t.kind==='film'&&t.id===id)return {id};
      const e=t.episodeList?.find(x=>x.id===id);
      if(e)return {id:t.id,season:e.season,ep:e.ep};
    }
    return null;
  }
  function controls(a={},offline){
    const active=!!a.play&&!offline;
    return {join:active&&!!a.together,create:active&&!!a.together&&!!a.create,
      cast:active&&!!a.cast,download:active&&!!a.download};
  }
  function canKeep(record,titles,access,offline){
    return !!(record&&access?.download&&access.play&&(offline?access.allowed?.includes(record.filmId):resolveItem(titles,record.filmId)));
  }
  if(typeof window==='undefined'){module.exports={resolveItem,controls,canKeep};return;}
  const live=window.KinoLive;
  if(!live)return;
  const {esc}=window.KinoArt;
  const store=window.KinoStore;
  /** The app on a TV keeps nothing: it stays beside the server. */
  const keeps=()=>!window.KinoNative||window.KinoDownloads.inApp();
  const flags=()=>{const f=controls(live.access,live.offline);return {...f,download:f.download&&keeps()};};
  const resolve=id=>resolveItem(window.KinoData.titles,id);
  const visible=r=>canKeep(r,window.KinoData.titles,live.access,live.offline);
  store.isServer=()=>live.ready&&!live.offline;
  store.dirById={};
  store.filmById=Object.create(null);
  addEventListener('kino:profile',()=>{
    const entries=Object.create(null);
    for(const t of window.KinoData.titles){
      if(t.kind==='film')entries[t.id]=t;
      for(const ep of t.episodeList||[])entries[ep.id]=ep;
    }
    store.filmById=entries;
  });
  function dialog(title,back){
    const d=document.createElement('dialog');
    d.className='adm-dialog screening glass';
    d.setAttribute('aria-label',title);
    d.innerHTML='<header><h2>'+esc(title)+'</h2><button class="btn glass" data-focus type="button" aria-label="'+tr('Fermer')+'">×</button></header><div class="screening-body"><p role="status">'+tr('Recherche en cours…')+'</p></div>';
    d.querySelector('button').onclick=()=>d.close();
    d.onclose=()=>{d.remove();if(back?.isConnected)back.focus({preventScroll:true});};
    d.onclick=e=>{if(e.target===d)d.close();};
    document.body.append(d);
    d.showModal();
    return d;
  }
  const action=(key,label,prime=false)=>'<button type="button" class="btn glass'+(prime?' glass--prime':'')+'" data-focus data-option="'+esc(key)+'">'+esc(label)+'</button>';
  function episode(t){
    if(t.kind!=='serie')return null;
    const [s,e]=window.KinoSeries.current(t);
    return window.KinoSeries.episode(t,s,e);
  }
  function picker(t){
    const current=episode(t);
    if(!current)return '<p>'+esc(t.title)+'</p>';
    return '<label>'+tr('Épisode')+'<select data-focus data-episode>'+t.episodeList.map(e=>'<option value="'+esc(e.id)+'" '+(e===current?'selected':'')+'>S'+e.season+' · E'+e.ep+' · '+esc(e.title)+'</option>').join('')+'</select></label>';
  }
  const selected=(body,t)=>t.kind==='serie'?t.episodeList.find(e=>e.id===body.querySelector('[data-episode]')?.value):t;
  async function together(t,back){
    if(!flags().join)return;
    const d=dialog(tr('Séance commune'),back);
    const body=d.querySelector('.screening-body');
    const sync=window.KinoSync;
    const refresh=async()=>{
      let groups;
      try{groups=await window.KinoServer.api('/SyncPlay/List');}catch{}
      if(!d.open)return;
      body.innerHTML=(t&&flags().create?picker(t)+action('new',tr('Démarrer la séance'),true):'<p>'+tr('Choisis la séance à rejoindre.')+'</p>')+'<h3>'+tr('Séances en cours')+'</h3>'+(groups?.length?groups.map((g,i)=>action(i,tr('Rejoindre')+' · '+g.GroupName)).join(''):
        '<p>'+(groups?tr('Aucune séance pour le moment.'):tr('Séances indisponibles. Vérifie ta connexion.'))+'</p>')+action('refresh',tr('Actualiser'))+'<p role="status"></p>';
      body.onclick=async e=>{
        const b=e.target.closest('[data-option]');
        if(!b||body.inert)return;
        const key=b.dataset.option;
        if(key==='refresh')return refresh();
        const note=body.querySelector('[role=status]');
        note.textContent=tr('Connexion à la séance…');
        body.inert=true;
        try{
          if(key==='new'&&flags().create){
            const item=selected(body,t);
            const fraction=item.progress||item.seen||0;
            await sync.start({id:item.id,title:t.title,positionTicks:Math.round((fraction<1?fraction:0)*item.seconds*1e7)});
          }else if(flags().join&&groups?.[key])await sync.join(groups[key].GroupId);
          else throw Error();
          if(!d.open){await sync.leave();return;}
          d.close();
        }catch(err){
          body.inert=false;
          note.textContent=err.message||tr('Cette séance est indisponible.');
          if(sync.active())await sync.leave();
        }
      };
    };
    await refresh();
  }
  async function home(view,signal){
    if(!flags().join)return;
    const target=view.querySelector('.taste-dialog');   // always there, whatever rows the viewer keeps
    if(!target)return;
    const row=document.createElement('section');
    row.className='screening-home admin-card glass';
    row.hidden=true;
    target.after(row);
    let timer;
    async function refresh(){
      if(signal.aborted)return;
      if(!document.hidden&&!window.KinoSync.active()){
        try{
          const groups=await window.KinoServer.api('/SyncPlay/List');
          if(signal.aborted)return;
          if(groups.length&&!row.contains(document.activeElement)){
            row.innerHTML='<div><h2>'+tr('Séances en cours')+'</h2><strong>'+esc(groups.map(g=>g.GroupName).join(' · '))+'</strong></div>'+action('join',tr('Rejoindre'));
            row.querySelector('button').onclick=e=>together(null,e.currentTarget);
          }
          row.hidden=!groups.length;
        }catch{row.hidden=true;}
      }
      if(!signal.aborted)timer=setTimeout(refresh,30000);
    }
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
    refresh();
  }
  window.KinoSharing={home,resolve,flags,visible,dialog,action,picker,selected,together};
})();
