(function(){
  'use strict';
  /** The seasons worth keeping whole: [{ season, count }], bonus videos left out. */
  function seasons(t){
    const count=new Map();
    for(const e of t.episodeList||[])if(e.season)count.set(e.season,(count.get(e.season)||0)+1);
    return [...count].filter(([,n])=>n>1).map(([season,n])=>({season,count:n}));
  }
  /** What a choice (« season:2 », an episode, or a film) still needs; a failed copy is asked again. */
  function wanted(t,value,get){
    const items=t.kind!=='serie'?[t]:t.episodeList.filter(e=>value?.startsWith('season:')?e.season===Number(value.slice(7)):e.id===value);
    return items.filter(e=>{const r=get(e.id);return !r||r.status==='failed';});
  }
  /** The next episode kept on this device after `r`; bonus videos do not follow the story. */
  function following(records,r){
    if(!r.series?.season)return null;
    const rank=x=>x.series.season*1e5+x.series.number;
    return records.filter(x=>x.status==='done'&&x.series?.id===r.series.id&&x.series.season&&rank(x)>rank(r)).sort((a,b)=>rank(a)-rank(b))[0]||null;
  }
  if(typeof window==='undefined'){module.exports={seasons,wanted,following};return;}
  const live=window.KinoLive;
  if(!live)return;
  const D=window.KinoCopyStore||window.KinoDownloads,app=window.KinoDownloadsApp,PB=window.KinoPlayback;
  const {esc}=window.KinoArt;
  const {flags,visible,dialog,action}=window.KinoSharing;
  const list=()=>D.list().filter(visible);
  const scope=()=>window.KinoStore.keyOf('kino2.download.access');
  function remember(){
    if(live.offline)return;
    const allowed=live.ready?list().map(r=>r.filmId):[];
    try{localStorage.setItem(scope(),JSON.stringify({download:!!live.access.download,play:!!live.access.play,allowed}));}catch{}
  }
  addEventListener('kino:profile',remember);
  D.onChange(()=>{if(live.ready)remember();});
  function restore(){
    const s=window.KinoServer.current();
    if(!s||s.url!==location.origin+'/server'||s.userId!==live.uid)return false;
    let saved;
    try{saved=JSON.parse(localStorage.getItem(scope())||'null');}catch{return false;}
    if(!saved?.download||!saved.play)return false;
    live.offline=true;
    live.access={...saved,admin:false};
    live.admin=false;
    const copies=list().filter(r=>r.status==='done');
    if(!copies.length){live.offline=false;live.access={};return false;}
    live.ready=true;
    document.documentElement.classList.add('copies-only');
    document.querySelector('.dock').inert=true;
    return true;
  }
  const place=x=>(x.season?'S'+x.season+tr(' É'):tr('Bonus')+' ')+x.number;
  /** A copy as the player and the drawn covers need it. An episode carries its series' name. */
  function film(r){
    const t={live:true,id:r.filmId,title:r.film.title,kind:'film',mins:Math.ceil(r.durationTicks/6e8),year:r.film.year||'',
      seconds:r.durationTicks/1e7,by:r.film.by||'',genres:[],palette:['#433128','#ad8367','#161019'],motif:'sun'};
    if(!r.series)return t;
    return {...t,title:r.series.title,by:place(r.series)+' · '+r.series.name,
      episodeList:list().filter(x=>x.series?.id===r.series.id).map(x=>({season:x.series.season,ep:x.series.number}))};
  }
  const next=r=>following(list(),r);
  async function local(r){
    if(!visible(r)||r.status!=='done')throw Error('Missing copy');
    const data=r.store==='app'?null:await D.openLocal(r);
    const file=data?name=>name.endsWith('.mp4')?data.url:data.subtitles.find(t=>t.file===name)?.url:app.fileUrl(r.filmId);
    const info=app.localInfo(r,file);
    if(!info.url)throw Error('Missing file');
    info.revoke=data?.revoke;
    return {info,pos:r.position<r.durationTicks/1e7*.95?r.position:0,preferred:r.preferredSub,
      chapters:info.chapters.map((c,i)=>({name:c.name||tr('Chapitre {x}',{x:i+1}),at:c.startTicks/1e7,n:i+1}))};
  }
  async function shell(){
    if(!navigator.serviceWorker){
      if(!D.inApp())throw Error(tr('Ce navigateur ne permet pas de rouvrir Kino hors connexion.'));
      return;
    }
    const registration=await navigator.serviceWorker.register('/offline-sw.js').catch(err=>{if(!D.inApp())throw err;});
    if(!registration)return;   // the app downloads anyway
    const worker=registration.installing||registration.waiting||registration.active;
    if(!worker)throw Error();
    if(worker.state!=='activated')await new Promise((resolve,reject)=>{
      worker.addEventListener('statechange',()=>{
        if(worker.state==='activated')resolve();
        if(worker.state==='redundant')reject(Error(tr('Impossible de préparer Kino hors connexion.')));
      });
    });
  }
  const at=(done,total)=>tr('Préparation… {done} / {total}',{done,total});
  function what(t){
    if(t.kind!=='serie')return '<p>'+esc(t.title)+'</p>';
    const now=window.KinoSeries.episode(t,...window.KinoSeries.current(t)),whole=seasons(t);
    const option=(value,label,on)=>'<option value="'+esc(value)+'"'+(on?' selected':'')+'>'+esc(label)+'</option>';
    return '<label>'+tr('À garder')+'<select data-focus data-episode>'+(whole.length?'<optgroup label="'+tr('Une saison entière')+'">'+whole.map(x=>option('season:'+x.season,window.KinoSeries.nameOf(t,x.season)+' · '+tr('{count} épisodes',{count:x.count}))).join('')+'</optgroup>':'')+'<optgroup label="'+tr('Un seul épisode')+'">'+t.episodeList.map(e=>option(e.id,(e.season?'S'+e.season+tr(' É'):tr('Bonus')+' ')+e.ep+' · '+e.title,e===now)).join('')+'</optgroup></select></label>';
  }
  /** The tracks of every episode, the choices made for the first one applied to the others as closely as they allow. */
  async function prepare(t,items,first,choice,say){
    const wish=D.wantedTracks(first,choice.audioIndex,choice.subtitleIndex),entries=[];
    let ready=0;
    for(let i=0;i<items.length;i+=3){
      if(items.length>1)say(at(ready,items.length));
      entries.push(...await Promise.all(items.slice(i,i+3).map(async(item,j)=>{
        const info=i+j?await PB.getPlaybackInfo(item.id).catch(()=>null):first;
        ready++;
        return info&&{info,choice:i+j?{quality:choice.quality,...D.matchTracks(info,wish)}:choice,
          film:{id:item.id,title:item.title,by:t.by,year:t.year,runtime:item.mins,poster:t.poster||''},
          series:item===t?null:D.episodeMeta(t,{season:item.season,number:item.ep,name:item.title},place({season:item.season,number:item.ep}))};
      })));
    }
    return entries.filter(Boolean);
  }
  async function choose(t,back){
    if(!flags().download)return;
    const d=dialog(tr('Garder sur cet appareil'),back),body=d.querySelector('.screening-body');
    if(!D.supported()){body.textContent=tr('Ce navigateur ne permet pas les téléchargements. Essaie l’application Android ou un navigateur compatible.');return;}
    body.innerHTML=what(t)+'<div data-tracks></div>';
    const slot=body.querySelector('[data-tracks]');
    let seq=0;
    async function tracks(){
      const id=++seq,items=wanted(t,body.querySelector('[data-episode]')?.value,D.get),item=items[0];
      if(!item){slot.innerHTML='<p>'+tr('Déjà dans tes téléchargements.')+'</p><a class="btn glass" data-focus href="#/telecharges">'+tr('Voir mes téléchargements')+'</a>';slot.querySelector('a').onclick=()=>d.close();return;}
      slot.textContent=tr('Vérification des pistes…');
      try{
        const v=window.KinoStore.read('kino2.version',()=>({}))[t.id]||0;
        const info=await PB.getPlaybackInfo(item.id,{mediaSourceId:t.versions?.[v]?.id});
        if(!d.open||seq!==id)return;
        const mins=items.reduce((n,x)=>n+x.mins,0);
        const qualities=Object.entries(D.QUALITIES).filter(([k])=>D.capQuality(k,window.KinoFeatures.option('downloadsMaxQuality'))===k);
        const field=(k,label,options)=>'<label>'+label+'<select data-focus name="'+k+'">'+options.map(([i,l])=>'<option value="'+esc(i)+'">'+esc(l)+'</option>').join('')+'</select></label>';
        slot.innerHTML=field('quality',tr('Qualité'),qualities.map(([k,q])=>[k,q.label+' · '+q.detail+' · ≈ '+D.formatSize(D.estimateBytes(k,mins))]))+
          (info.audioTracks.length?field('audio',tr('Audio'),info.audioTracks.map(a=>[a.index,a.label])):'')+
          field('sub',tr('Sous-titres'),[[-1,tr('Aucun')],...info.subtitleTracks.filter(x=>x.needsBurnIn||(x.isExternal&&x.vttUrl)).map(s=>[s.index,s.label])])+
          (items.length>1?'<p>'+tr('Ces langues servent à tous les épisodes qui les ont. Ils arrivent l’un après l’autre.')+'</p>':'')+
          action('keep',items.length>1?tr('Télécharger {length} épisodes',{length:items.length}):tr('Télécharger'),true)+'<p role="status"></p>';
        const pick=k=>slot.querySelector('[name="'+k+'"]');
        pick('quality').value=D.capQuality('good',window.KinoFeatures.option('downloadsMaxQuality'));
        const audio=info.audioTracks.find(a=>a.isDefault);
        if(audio)pick('audio').value=audio.index;
        slot.querySelector('button').onclick=async()=>{
          if(body.inert||!flags().download)return;
          body.inert=true;
          const note=slot.querySelector('[role=status]');
          note.textContent=tr('Préparation du téléchargement…');
          try{
            await shell();
            const entries=await prepare(t,items,info,{quality:pick('quality').value,audioIndex:pick('audio')?Number(pick('audio').value):null,subtitleIndex:Number(pick('sub').value)},text=>{note.textContent=text;});
            if(!d.open)return;
            await D.startAll(entries);
            const missed=items.length-entries.length;
            d.close();location.hash='#/telecharges';
            if(missed)live.say(trn(missed,'{n} épisode n’a pas pu être préparé. Réessaie plus tard.','{n} épisodes n’ont pas pu être préparés. Réessaie plus tard.'));
          }catch(err){note.textContent=err.message||tr('Téléchargement impossible.');body.inert=false;}
        };
      }catch{if(id===seq)slot.textContent=tr('Les pistes sont indisponibles pour le moment.');}
    }
    body.onchange=e=>{if(e.target.matches('[data-episode]'))tracks();};
    await tracks();
  }
  const size=n=>n<1e6?tr('{x} Ko',{x:Math.ceil(n/1000)}):D.formatSize(n);
  const MARK={done:'✓',failed:'!'};
  function state(r){
    if(r.status==='done')return r.position>r.durationTicks/1e7*.95?tr('Vu')+' · '+size(r.bytes):tr('Disponible')+' · '+size(r.bytes);
    if(r.status==='failed')return r.error;
    return r.status==='queued'?tr('En attente'):r.note||(r.bytes?tr('{bytes} reçus',{bytes:size(r.bytes)}):tr('Préparation…'));
  }
  function row(r){
    const done=r.status==='done',failed=r.status==='failed',id=r.filmId;
    const title=r.series?place(r.series)+' · '+r.series.name:r.film.title,name=r.series?r.series.title+', '+title:title;
    const button=(key,label,prime)=>action(key+':'+id,label,prime).replace('<button','<button aria-label="'+esc(label+' : '+name)+'"');
    return `<li class="offline-row glass" data-row="${esc(id)}">${r.series?'<span class="copy-mark" data-state="'+r.status+'" aria-hidden="true">'+(MARK[r.status]||'↓')+'</span>':cover(r)}
      <div class="offline-body"><h3 class="offline-title">${esc(title)}</h3><p class="offline-state">${esc(state(r))}</p>
      ${done||failed?'':'<progress max="'+Math.max(1,r.expected)+'" value="'+r.bytes+'" aria-label="'+esc(name)+'"></progress>'}</div>
      <div class="offline-actions">${done?button('play',r.position>5&&r.position<r.durationTicks/1e7*.95?tr('Reprendre'):tr('Lecture'),true):failed&&!live.offline?button('retry',tr('Réessayer')):''}
      ${button('delete',done||failed?tr('Retirer'):tr('Annuler'))}</div></li>`;
  }
  /** The kept picture comes once read from the device; until then, or without one, the cover is drawn. */
  const cover=r=>'<img class="offline-poster" data-cover="'+esc(r.filmId)+'" src="'+window.KinoArt.poster({...film(r),id:'copy-'+r.filmId,by:r.film.by||''})+'" alt="" width="62" height="93">';
  function group(g){
    const n=g.records.length,ready=g.records.filter(r=>r.status==='done').length,failed=g.records.some(r=>r.status==='failed');
    const pictured=g.records.find(r=>r.poster&&r.status==='done')||g.records[0];
    return `<li class="copy-series glass"><div class="copy-head">${cover(pictured)}<div class="offline-body"><h3 class="offline-title">${esc(g.series.title)}</h3>
      <p class="offline-state">${trn(n,'{ready} / {n} épisode prêt','{ready} / {n} épisodes prêts',{ready})+' · '+size(g.records.reduce((s,r)=>s+(r.status==='done'?r.bytes:0),0))}</p></div>
      <div class="offline-actions">${failed&&!live.offline?action('again:'+g.series.id,tr('Relancer les échecs')):''}${action('drop:'+g.series.id,tr('Tout retirer'))}</div></div>
      <ul class="copy-episodes">${g.records.map(row).join('')}</ul></li>`;
  }
  async function retry(r){
    await D.retry(r.filmId,r.film,await PB.getPlaybackInfo(r.filmId,{mediaSourceId:r.mediaSourceId}));
  }
  function page(){
    return {html:`<header class="page-head"><h1 class="page-title">${tr('Téléchargés')}</h1>
      <p class="offline-lead">${live.offline?tr('Hors connexion')+' · '+tr('Seules tes copies sont accessibles.'):D.inApp()?tr('Sur cet appareil')+' · '+tr('Le téléchargement continue même si tu fermes Kino.'):tr('Sur cet appareil')+' · '+tr('Garde Kino ouvert pendant le téléchargement.')}</p>
      ${live.offline?'<button class="btn glass" data-focus data-reconnect>'+tr('Se reconnecter')+'</button>':''}</header>
      <section class="admin-section"><p class="admin-sub" data-space></p><ul class="offline-list copies" data-copies></ul></section>`,
      mount(view,_set,signal){
        const ul=view.querySelector('[data-copies]');
        view.querySelector('[data-reconnect]')?.addEventListener('click',()=>location.reload());
        let last='';
        function refresh(){
          const rows=list();
          const shape=JSON.stringify(rows.map(r=>[r.filmId,r.status,r.error,r.position,r.poster]));
          if(last===shape){   // only the bytes moved: the rows stay in place, and so does the focus
            for(const r of rows)if(r.status==='downloading'){
              const li=ul.querySelector('[data-row="'+CSS.escape(r.filmId)+'"]');
              li.querySelector('.offline-state').textContent=state(r);
              li.querySelector('progress').value=r.bytes;
            }
            return;
          }
          last=shape;
          const focus=ul.contains(document.activeElement)&&document.activeElement.dataset.option;
          ul.innerHTML=D.grouped(rows).map(g=>g.type==='series'?group(g):row(g.record)).join('')||'<li>'+tr('Tu n’as encore rien téléchargé.')+'</li>';
          if(focus)(ul.querySelector('[data-option="'+CSS.escape(focus)+'"]')||ul.querySelector('[data-option]'))?.focus({preventScroll:true});
          D.posterUrls(rows).then(urls=>ul.querySelectorAll('[data-cover]').forEach(img=>{
            const drawn=img.src,kept=urls[img.dataset.cover];
            if(!kept)return;
            img.onerror=()=>{img.onerror=null;img.src=drawn;};
            img.src=kept;
          })).catch(()=>{});
        }
        refresh();
        const off=D.onChange(refresh);
        signal.addEventListener('abort',off,{once:true});
        D.freeSpace().then(n=>{if(n!=null&&ul.isConnected)view.querySelector('[data-space]').textContent=tr('{n} disponibles',{n:D.formatSize(n)});});
        ul.onclick=e=>{
          const b=e.target.closest('[data-option]');
          if(!b)return;
          const [op,id]=b.dataset.option.split(':'),whole=op==='drop'||op==='again';
          const rows=whole?list().filter(r=>r.series?.id===id&&(op==='drop'||r.status==='failed')):[D.get(id)].filter(visible);
          if(!rows.length)return;
          if(op==='play')return window.KinoPlayer.open(id,{copy:rows[0]});
          const start=op==='retry'||op==='again';
          const d=dialog(start?tr('Relancer le téléchargement ?'):tr('Retirer de cet appareil ?'),b);
          const body=d.querySelector('.screening-body');
          const about=rows[0].series?rows[0].series.title+(whole?' · '+trn(rows.length,'{n} épisode','{n} épisodes'):' · '+place(rows[0].series)):rows[0].film.title;
          body.innerHTML='<p>'+esc(about)+'</p>'+action('confirm',start?tr('Réessayer'):whole?tr('Tout retirer'):tr('Retirer la copie locale'),true);
          body.querySelector('button').onclick=async ev=>{
            ev.currentTarget.disabled=true;
            try{
              if(start)await shell();
              // The last ones first: the one under way is stopped once nothing waits behind it.
              for(const r of start?rows:[...rows].reverse())await (start?retry(r):D.remove(r.filmId));
              d.close();
            }catch{body.textContent=tr('Opération impossible. Réessaie dans un instant.');}
          };
        };
      }};
  }
  // Kino opens without a connection once its own files are kept, whether or not something was downloaded.
  addEventListener('kino:profile',()=>{if(live.ready&&!live.offline)navigator.serviceWorker?.register('/offline-sw.js').catch(()=>{});});
  window.KinoCopies={page,local,film,next,choose,remember,restore};
})();
