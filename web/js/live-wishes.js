// « Souhaits » and the bell on a real server: the TMDb catalogue, the sheet to ask for a title, « Mes demandes » and
// what arrived. Same cards, sheet and rows as wishes.js, filled by the requests service through Kino v1's client
// (/gestion/requests.js, window.KinoRequests).
(function(){
  'use strict';
  const STATES={pending:tr('Demandé'),approved:tr('Accepté'),downloading:tr('En téléchargement'),incomplete:tr('Incomplet'),available:tr('Disponible'),refused:tr('Refusé')};
  const STEP={pending:0,approved:1,downloading:2,incomplete:2,available:3};
  const PALETTES=[['#3d6d8a','#e9dcc0','#13222c'],['#c96f53','#f3e3cf','#2a1d1a'],['#4f8a6b','#f1e6c8','#16241c'],['#7a1f2b','#e8d3b0','#1a0a0d'],['#2d5a9e','#f0e0c8','#0a1428'],['#6b4f8f','#eadcf2','#17101f']];
  const MOTIFS=['sun','arch','rings','horizon','orbit','dune'];
  const NOT_ANIME=[16,10762,10763,10764,10766,10767,10768];   // children, news, talk shows… are not anime genres
  const keyOf=r=>r.kind+'-'+r.tmdbId;
  /** A result or a request of the service as a title the cards and the artwork can draw. */
  function asTitle(r){
    const n=Number(r.tmdbId)||0;
    return {id:keyOf(r),title:r.title,year:r.year||'',kind:r.kind==='tv'?'serie':'film',by:'',genres:r.genres||[],line:r.overview||'',
      poster:r.poster||'',backdrop:r.backdrop||'',palette:PALETTES[n%PALETTES.length],motif:MOTIFS[n%MOTIFS.length]};
  }
  const stepOf=status=>STEP[status]??0;
  function seasonsText(r){
    if(r.kind!=='tv')return '';
    if(!Array.isArray(r.seasons))return tr('Toute la série');
    return (r.seasons.length>1?tr('Saisons')+' ':tr('Saison')+' ')+r.seasons.join(', ');
  }
  function pickSeason(picked,n){
    const now=new Set(picked==='all'?[]:picked);
    now.has(n)?now.delete(n):now.add(n);
    return now.size?[...now].sort((a,b)=>a-b):'all';
  }
  /** What the sheet offers. A series already there can still be asked for more episodes. */
  function actions(kind,request,owned){
    const status=request?.status;
    const busy=['pending','approved','downloading'].includes(status);
    return {ask:!busy&&(owned?kind==='tv':status!=='available'),cancel:status==='pending',open:!!owned};
  }
  function onlyNew(seen,list){
    return list.filter(r=>!seen.has(keyOf(r))&&seen.add(keyOf(r)));
  }
  /** The bell's notices from the user's requests; `fresh`: ids the server says were not looked at yet. */
  function notices(requests,fresh){
    const out=[];
    for(const r of requests){
      const add=(what,at,text,seen)=>out.push({id:'req-'+r.id+'-'+what,at:Date.parse(at)||0,art:asTitle(r),text,seen,request:r,href:'#/souhaits/demandes'});
      const last=(r.events||[]).at(-1);
      if(last)add('ep-'+last.at,last.at,r.title+' : '+(last.added>1?tr('{added} nouveaux épisodes',{added:last.added}):tr('un nouvel épisode')),!fresh.has(r.id));
      if(r.availableAt)add('available',r.availableAt,tr('« {title} » est arrivé dans ta bibliothèque',{title:r.title}),!fresh.has(r.id));
      if(r.status==='refused')add('refused',r.updatedAt,tr('« {title} » : demande refusée',{title:r.title})+(r.reason?'. '+r.reason:''));
    }
    return out.sort((a,b)=>b.at-a.at);
  }
  if(typeof window==='undefined'){module.exports={asTitle,stepOf,seasonsText,pickSeason,onlyNew,actions,notices};return;}
  const live=window.KinoLive;
  if(!live)return;
  const R=window.KinoRequests,store=window.KinoStore;
  store.owned=()=>window.KinoData.titles;
  store.kindOf=t=>t.kind;
  const {esc,poster,backdrop}=window.KinoArt;
  const CHECK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7"/></svg>';
  const POLL=10000,BELL=60000,TYPE=350;
  const known=new Map();   // every result drawn, by key: what a card opens
  let mine=[];
  const requestOf=key=>mine.find(r=>keyOf(r)===key)||null;
  const pending=text=>'<p class="library-empty" role="status">'+text+'</p>';
  const failed=err=>'<p class="library-empty" role="alert">'+esc(err.message||tr('Le service des demandes ne répond pas.'))+'</p>';
  async function refresh(){
    mine=await R.list();
    dispatchEvent(new Event('kino:requests'));
    return mine;
  }

  // ---------- Bell ----------
  let bell=[];
  async function look(){
    if(!live.ready||live.offline||!live.access.ask||document.hidden||!await R.available())return;
    try{
      await refresh();
      bell=notices(mine,new Set((await R.news({fresh:true})).map(n=>n.id))).slice(0,30);
      window.KinoNotices.paint();
    }catch{}   // the bell keeps what it showed; the page itself says what fails
  }
  live.notices={list:()=>bell.map(n=>({...n,href:R.inLibrary(n.request)?'#/titre/'+R.inLibrary(n.request).id:n.href})),
    seen(){
      const read=store.read('kino2.notices.read',()=>[]);
      store.write('kino2.notices.read',[...new Set([...read,...bell.map(n=>n.id)])].slice(-200));   // refusals too: the service only counts arrivals
      bell=bell.map(n=>({...n,seen:true}));R.markNewsSeen().catch(()=>{});}};
  addEventListener('kino:profile',()=>{look();R.paintAdminBadge().catch(()=>{});});
  document.addEventListener('visibilitychange',look);
  setInterval(look,BELL);

  // ---------- Cards ----------
  function badge(r){
    if(!r)return '';
    return '<span class="card-badge card-badge--'+r.status+'">'+(r.status==='available'?CHECK:'')+esc(STATES[r.status]||'')+'</span>';
  }
  function card(result){
    const t=asTitle(result),owned=R.inLibrary(result);
    known.set(t.id,result);
    const inside=`<div class="card-art"><img src="${esc(poster(t))}" alt="" loading="lazy" decoding="async" width="400" height="600">${owned?'<span class="card-badge">'+CHECK+tr('Chez toi')+'</span>':badge(requestOf(t.id))}</div>
      <p class="card-name">${esc(t.title)}</p><p class="card-meta">${[t.year,t.kind==='serie'?tr('Série'):tr('Film')].filter(Boolean).join(' · ')}</p>`;
    return '<li class="card">'+(owned&&t.kind==='film'?`<a class="card-link" href="#/titre/${owned.id}" data-id="${owned.id}">${inside}</a>`:
      `<button class="card-link card-ask" type="button" data-ask="${t.id}" data-id="${t.id}">${inside}</button>`)+'</li>';
  }

  /** Fills a row or a grid page after page as its end comes near. A newer fill of the same list replaces it. */
  function fill(list,note,query,signal){
    const ticket=list.dataset.ticket=String(Number(list.dataset.ticket||0)+1);
    const current=()=>!signal.aborted&&list.isConnected&&list.dataset.ticket===ticket;
    const row=list.matches('.track'),seen=new Set();
    let next=1,more=true,busy=false;
    const near=()=>!list.offsetParent?false:row?list.scrollLeft+list.clientWidth*2>list.scrollWidth:list.getBoundingClientRect().bottom<innerHeight+900;
    list.style.minHeight=list.offsetHeight?list.offsetHeight+'px':'';   // the page keeps its height while a new genre loads
    async function load(){
      if(!current()||!more||busy||(next>1&&!near()))return;
      busy=true;
      note.innerHTML='<p role="status">'+tr('Chargement…')+'</p>';
      try{
        const out=await R.discover({...query,page:next});
        if(!current())return;
        if(next===1){list.innerHTML='';list.scrollLeft=0;}
        list.insertAdjacentHTML('beforeend',onlyNew(seen,out.results).map(card).join(''));
        list.style.minHeight='';
        next++;more=out.more;
        note.innerHTML=!more&&!seen.size?'<p>'+tr('Rien à montrer pour l’instant.')+'</p>':'';
      }catch(err){
        if(!current())return;
        more=false;
        list.style.minHeight='';
        note.innerHTML='<p role="alert">'+esc(err.message)+'</p><button type="button" class="btn glass" data-focus>'+tr('Réessayer')+'</button>';
        note.querySelector('button').onclick=()=>{more=true;load();};
      }finally{busy=false;}
      load();
    }
    (row?list:window).addEventListener('scroll',load,{signal,passive:true});
    load();
  }

  // ---------- Pages ----------
  const chip=(group,value,label,on)=>`<button class="filter" type="button" data-${group}="${esc(value)}" aria-pressed="${on}">${esc(label)}</button>`;
  const lens='<span class="segmented-lens" aria-hidden="true"></span>';
  const choices=(name,label,list,on)=>`<div class="segmented" role="group" aria-label="${label}" data-${name}>${lens}${list.map(([v,l])=>`<button type="button" data-value="${v}" data-focus aria-pressed="${v===on}">${l}</button>`).join('')}</div>`;
  const press=(root,button)=>root.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));

  function catalogue(root,signal,typed){
    root.innerHTML=`<section class="wishes-search"><label class="search-field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input type="search" data-find placeholder="${tr('Un film ou une série à demander…')}" autocomplete="off" spellcheck="false" maxlength="100" aria-label="${tr('Chercher un titre à demander')}" value="${esc(typed)}"></label>
        <div data-note></div><ul class="grid" role="list" data-found></ul></section>
      <div data-browse>
        <section class="wishes-platforms" aria-labelledby="row-plat"><div class="shelf-head"><h2 class="shelf-title" id="row-plat">${tr('Plateformes de streaming')}</h2></div>
          <ul class="platforms" role="list"></ul><div class="wishes-note" data-plat-note></div></section>
        <section class="shelf" aria-labelledby="row-trend"><div class="shelf-head"><h2 class="shelf-title" id="row-trend">${tr('Tendances de la semaine')}</h2></div>
          <ul class="track" role="list" data-trend></ul><div class="wishes-note" data-trend-note></div></section>
        <section class="wishes-genres" aria-labelledby="row-genre"><div class="shelf-head"><h2 class="shelf-title" id="row-genre">${tr('Par genre')}</h2>
          ${choices('kinds',tr('Type de titre'),[['movie',tr('Films')],['tv',tr('Séries')],['anime',tr('Animés')]],'movie')}</div>
          <div class="filters" role="group" aria-label="${tr('Genre')}" data-genres></div><ul class="grid" role="list" data-genre-list></ul><div class="wishes-note" data-genre-note></div></section>
      </div>`;
    const $=s=>root.querySelector(s);
    fill($('[data-trend]'),$('[data-trend-note]'),{list:'trending'},signal);
    R.platforms().then(list=>{
      if(signal.aborted)return;
      $('.platforms').innerHTML=list.map((p,i)=>{
        const [a,,b]=PALETTES[i%PALETTES.length];
        return `<li><a class="platform" data-focus href="#/souhaits/plateforme/${encodeURIComponent(p.key)}" style="--pa:${a};--pb:${b}">
          <span class="platform-name">${esc(p.name)}</span><span class="platform-count">${Number.isFinite(p.count)?tr('{x} titres',{x:p.count.toLocaleString(window.KinoLang?.locale||'fr-FR')}):''}</span>
          ${p.logo?`<span class="platform-strip platform-logo" aria-hidden="true"><img src="${esc(p.logo)}" alt="" width="60" height="60" loading="lazy"></span>`:''}</a></li>`;
      }).join('');
    }).catch(err=>{if(!signal.aborted)$('[data-plat-note]').textContent=err.message;});

    let genres={movie:[],tv:[],anime:[]},kind='movie',genre='';
    function drawGenres(){
      const list=genres[kind];
      if(!list.some(g=>String(g.id)===genre))genre=String(list[0]?.id??'');
      $('[data-genres]').innerHTML=list.map(g=>chip('genre',String(g.id),g.name,String(g.id)===genre)).join('');
      fill($('[data-genre-list]'),$('[data-genre-note]'),kind==='anime'?{list:'anime',genre}:{list:'genre',kind,genre},signal);
    }
    R.genres().then(g=>{
      if(signal.aborted)return;
      genres={movie:g.movie||[],tv:g.tv||[],anime:[{id:'',name:tr('Tous')},...(g.tv||[]).filter(x=>!NOT_ANIME.includes(x.id))]};
      drawGenres();
    }).catch(err=>{if(!signal.aborted)$('[data-genre-note]').textContent=err.message;});
    $('[data-kinds]').addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b||b.dataset.value===kind)return;
      const name=genres[kind].find(g=>String(g.id)===genre)?.name;
      kind=b.dataset.value;
      genre=String(genres[kind].find(g=>g.name===name)?.id??'');   // a genre both kinds have stays chosen
      drawGenres();
    });
    $('[data-genres]').addEventListener('click',e=>{
      const b=e.target.closest('[data-genre]');
      if(!b||b.dataset.genre===genre)return;
      genre=b.dataset.genre;
      drawGenres();
      $('[data-genres] [aria-pressed=true]').focus({preventScroll:true});
    });

    const input=$('[data-find]');
    let timer,asked=0;
    async function find(){
      const id=++asked,q=input.value.trim(),note=$('[data-note]'),found=$('[data-found]');
      $('[data-browse]').hidden=!!q;
      if(!q){note.innerHTML='';found.innerHTML='';return;}
      note.innerHTML=pending(tr('Recherche…'));
      try{
        const hits=await R.search(q);
        if(id!==asked||signal.aborted)return;
        found.innerHTML=hits.map(card).join('');
        note.innerHTML=hits.length?'':pending(tr('Rien pour « {q} ».',{q:esc(q)}));
      }catch(err){if(id===asked&&!signal.aborted){found.innerHTML='';note.innerHTML=failed(err);}}
    }
    input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(find,TYPE);});
    signal.addEventListener('abort',()=>clearTimeout(timer));
    if(typed)find();
  }

  async function platform(root,signal,key,head){
    root.innerHTML=pending(tr('Chargement…'));
    const p=(await R.platforms()).find(x=>x.key===key);
    if(signal.aborted)return;
    if(!p){root.innerHTML='<p class="library-empty">'+tr('Cette plateforme n’existe pas.')+' <a href="#/souhaits">'+tr('Revenir au catalogue')+'</a></p>';return;}
    head.textContent=p.name;
    const state={kind:'movie',sort:'popular',genre:''};
    let genres={};
    root.innerHTML=`<div class="library-bar">${choices('kinds',tr('Afficher'),[['movie',tr('Films')],['tv',tr('Séries')]],'movie')}
        ${choices('sorts',tr('Trier par'),[['popular',tr('Populaires')],['newest',tr('Récents')],['oldest',tr('Anciens')],['rated',tr('Mieux notés')]],'popular')}</div>
      <div class="filters wishes-platform-genres" role="group" aria-label="${tr('Genre')}" data-genres></div>
      <ul class="grid" role="list" data-list></ul><div class="wishes-note" data-list-note></div>`;
    const show=()=>fill(root.querySelector('[data-list]'),root.querySelector('[data-list-note]'),{list:'platform',platform:key,...state},signal);
    const draw=()=>{root.querySelector('[data-genres]').innerHTML=chip('genre','',tr('Tous les genres'),!state.genre)+
      (genres[state.kind]||[]).map(g=>chip('genre',String(g.id),g.name,String(g.id)===state.genre)).join('');};
    root.onclick=e=>{
      const b=e.target.closest('.library-bar button,[data-genre]');
      if(!b)return;
      const group=b.parentElement;
      if(b.dataset.genre!==undefined){state.genre=b.dataset.genre;press(group,b);}
      else if(group.dataset.sorts!==undefined)state.sort=b.dataset.value;
      else{
        const name=(genres[state.kind]||[]).find(g=>String(g.id)===state.genre)?.name;
        state.kind=b.dataset.value;
        state.genre=String((genres[state.kind]||[]).find(g=>g.name===name)?.id??'');
        draw();
      }
      show();
    };
    live.segmented(root);
    show();
    R.genres().then(g=>{if(!signal.aborted){genres=g;draw();}}).catch(()=>{});   // without genres, the rest works
  }

  // ---------- Mes demandes ----------
  function row(r){
    const t=asTitle(r),owned=r.status!=='refused'&&R.inLibrary(r),sub=seasonsText(r),at=stepOf(r.status);
    known.set(t.id,r);
    const note={pending:tr('En attente de validation.'),approved:tr('Le téléchargement va commencer.'),downloading:Math.round(r.progress||0)+' %',
      incomplete:tr('Il manque quelque chose et plus rien ne se télécharge. Tu peux redemander ce titre.'),available:tr('Arrivé dans ta bibliothèque.')}[r.status]||'';
    return `<li class="request glass" data-req="${t.id}" data-state="${r.status}">
      <button class="request-poster" type="button" data-ask="${t.id}" data-focus aria-label="${esc(t.title)}"><img src="${esc(poster(t))}" alt="" width="400" height="600"></button>
      <div class="request-main"><p class="request-title"><b>${esc(t.title)}</b><span>${esc([t.year,sub].filter(Boolean).join(' · '))}</span></p>
      ${r.status==='refused'?`<p class="request-reason">${esc(r.reason||tr('Refusé.'))}</p>`:
        `<ol class="request-steps">${[tr('Demandé'),tr('Accepté'),tr('Téléchargement'),tr('Disponible')].map((l,i)=>`<li class="${i<at||r.status==='available'?'is-done':i===at?'is-now':''}"><span class="step-dot" aria-hidden="true">${CHECK}</span><span class="step-label">${l}</span></li>`).join('')}</ol>
        <div class="request-bar" aria-hidden="true"><i style="transform:scaleX(${(r.progress||0)/100})"></i></div><p class="request-note">${esc(note)}</p>`}</div>
      <span class="request-state">${owned?`<a class="btn glass" data-focus href="#/titre/${owned.id}">${tr('Ouvrir')}</a>`:esc(STATES[r.status]||'')}</span></li>`;
  }
  function follow(root,signal){
    let drawn='';
    function draw(){
      if(signal.aborted)return;
      const html=mine.map(row).join('');
      if(html===drawn)return;
      const before=new Map([...root.querySelectorAll('.request')].map(li=>[li.dataset.req,li.dataset.state]));
      const focus=document.activeElement?.closest?.('.request')?.dataset.req;
      drawn=html;
      root.innerHTML=mine.length?'<ul class="requests" role="list">'+html+'</ul>':
        '<div class="library-empty"><p>'+tr('Tu n’as rien demandé pour l’instant.')+'</p><a class="btn glass" data-focus href="#/souhaits">'+tr('Parcourir le catalogue')+'</a></div>';
      root.querySelectorAll('.request').forEach(li=>{
        if(before.has(li.dataset.req)&&before.get(li.dataset.req)!==li.dataset.state)li.classList.add('is-changed');
        if(focus===li.dataset.req)li.querySelector('button').focus({preventScroll:true});
      });
    }
    addEventListener('kino:requests',draw,{signal});
    const timer=setInterval(()=>{if(!document.hidden)refresh().catch(()=>{});},POLL);
    signal.addEventListener('abort',()=>clearInterval(timer));
    draw();
    live.notices.seen();
  }

  // ---------- The sheet ----------
  async function sheet(root,key,back,setAmbient,signal){
    const dialog=root.querySelector('.ask');
    let details=known.get(key),picked='all',asking=false,note='';
    if(!details||dialog.open)return;
    const request=()=>requestOf(key);
    function paint(focus){
      const t=asTitle(details),r=request(),owned=R.inLibrary(details),can=actions(details.kind,r,owned);
      const seasons=details.seasonList||[];
      const send=r?.status==='incomplete'||r?.status==='refused'?tr('Redemander'):owned?tr('Demander d’autres épisodes'):tr('Demander');
      dialog.innerHTML=`<div class="ask-art" aria-hidden="true" style="background-image:url('${esc(backdrop(t))}')"></div>
        <button class="round glass ask-close" type="button" data-close data-focus aria-label="${tr('Fermer')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        <div class="ask-body"><img class="ask-poster" src="${esc(poster(t))}" alt="" width="400" height="600"><div class="ask-copy">
          <p class="eyebrow">${[t.kind==='serie'?tr('Série'):tr('Film'),t.year,(details.genres||[]).slice(0,3).join(' · ')].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')}</p>
          <h2 class="ask-title" id="ask-title">${esc(t.title)}</h2>
          ${details.original?`<p class="detail-by">${esc(details.original)}</p>`:''}<p class="ask-line">${esc(t.line)}</p>
          ${r?`<p class="ask-state">${esc(STATES[r.status]||'')}${seasonsText(r)?' · '+esc(seasonsText(r)):''}</p>${r.reason?`<p class="ask-note">${esc(r.reason)}</p>`:''}`:''}
          ${can.ask&&seasons.length?`<p class="panel-label">${tr('Saisons')}</p><div class="filters ask-seasons" role="group" aria-label="${tr('Saisons')}">${chip('season','all',tr('Toute la série'),picked==='all')}${seasons.map(s=>chip('season',String(s.number),tr('Saison {number}',{number:s.number}),picked!=='all'&&picked.includes(s.number))).join('')}</div>`:''}
          <div class="actions">${can.open?`<a class="btn glass" data-focus href="#/titre/${owned.id}">${tr('Ouvrir la fiche')}</a>`:''}
            ${can.ask?`<button class="btn glass glass--prime ask-send" type="button" data-send ${asking||(details.kind==='tv'&&!details.seasonList)?'disabled':''}>${picked==='all'?send:picked.length>1?tr('Demander {length} saisons',{length:picked.length}):tr('Demander la saison {x}',{x:picked[0]})}</button>`:''}
            ${can.cancel?'<button class="btn glass" type="button" data-cancel>'+tr('Annuler la demande')+'</button>':''}
            ${r&&live.admin&&['pending','incomplete'].includes(r.status)?`<a class="btn glass glass--prime" data-focus href="#/serveur/requests/${encodeURIComponent(r.id)}">${tr('Choisir une source')}</a>`:''}
            ${r?'<a class="btn glass" data-focus href="#/souhaits/demandes">'+tr('Voir mes demandes')+'</a>':''}</div>
          <p class="ask-note" role="status">${esc(note)}</p></div></div>`;
      if(focus)(dialog.querySelector(focus)||dialog.querySelector('[data-close]')).focus({preventScroll:true});
    }
    async function act(job,done){
      if(asking)return;
      asking=true;note=tr('Un instant…');paint('[data-close]');
      try{await job();note=done;}
      catch(err){note=err.message||tr('La demande n’a pas pu être envoyée.');}
      asking=false;
      if(!signal.aborted&&dialog.open)paint(request()?'[data-cancel]':'[data-send]');
    }
    dialog.onclick=e=>{
      if(e.target===dialog||e.target.closest('[data-close],a'))return dialog.close();
      const season=e.target.closest('[data-season]');
      if(season){picked=season.dataset.season==='all'?'all':pickSeason(picked,Number(season.dataset.season));return paint('[data-season="'+season.dataset.season+'"]');}
      if(e.target.closest('[data-send]'))act(async()=>{
        const {request:made}=await R.ask(details.kind,details.tmdbId,details.kind==='tv'?picked:null);
        mine=[made,...mine.filter(r=>r.id!==made.id)];
        await refresh().catch(()=>{});
      },
        live.admin?tr('C’est noté. Choisis maintenant une source.'):tr('C’est demandé. L’administrateur va valider.'));
      if(e.target.closest('[data-cancel]'))act(async()=>{
        const {id}=request();
        await R.cancel(id);
        mine=mine.filter(r=>r.id!==id);
        await refresh().catch(()=>{});
      },tr('Ta demande est annulée.'));
    };
    dialog.onclose=()=>{if(back?.isConnected)back.focus({preventScroll:true});else root.querySelector('[data-ask="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});};
    paint();
    setAmbient(asTitle(details));
    dialog.showModal();
    try{
      const full=await R.title(details.kind,details.tmdbId);
      details={...full,seasonList:full.seasons||[]};   // a request's own `seasons` means something else
    }catch(err){note=err.message;}
    if(!signal.aborted&&dialog.open)paint(dialog.contains(document.activeElement)&&document.activeElement.matches('[data-close]')?'[data-close]':'[data-send]');
  }

  function page(view,key){
    const one=view==='plateforme',list=view==='demandes';
    const html=(one?'<header class="page-head"><a class="back-link" data-focus href="#/souhaits">'+tr('‹ Catalogue')+'</a><h1 class="page-title">'+tr('Plateforme')+'</h1></header>':
      `<header class="page-head wishes-head"><h1 class="page-title">${tr('Souhaits')}</h1><div class="segmented wishes-tabs" role="group" aria-label="${tr('Souhaits')}">${lens}
        <button type="button" data-goto="#/souhaits" data-focus aria-pressed="${!list}">Catalogue</button>
        <button type="button" data-goto="#/souhaits/demandes" data-focus aria-pressed="${list}">${tr('Mes demandes')} <span class="wishes-count">${mine.length}</span></button></div></header>`)+
      '<div data-body>'+pending(tr('Chargement…'))+'</div><dialog class="ask glass" aria-labelledby="ask-title"></dialog>';
    return {html,ambient:window.KinoData.titles[0],async mount(root,setAmbient,signal){
      const body=root.querySelector('[data-body]');
      root.querySelector('.wishes-tabs')?.addEventListener('click',e=>{
        const b=e.target.closest('[data-goto]');
        if(b&&b.getAttribute('aria-pressed')!=='true')location.hash=b.dataset.goto;
      });
      root.addEventListener('click',e=>{
        const b=e.target.closest('[data-ask]');
        if(b)sheet(root,b.dataset.ask,b,setAmbient,signal);
      },{signal});
      addEventListener('kino:requests',()=>{
        const count=root.querySelector('.wishes-count');
        if(count)count.textContent=mine.length;
        root.querySelectorAll('.card-ask').forEach(b=>{
          if(R.inLibrary(known.get(b.dataset.ask)))return;
          b.querySelector('.card-badge')?.remove();
          b.querySelector('.card-art').insertAdjacentHTML('beforeend',badge(requestOf(b.dataset.ask)));
        });
      },{signal});
      if(!await R.available()){
        if(!signal.aborted)body.innerHTML='<div class="library-empty"><p>'+(live.admin?
          tr('Les demandes ne sont pas encore activées. Ajoute la clé TMDb dans Clés et services.'):tr('Les demandes ne sont pas encore activées sur ce serveur. Demande à l’administrateur.'))+'</p>'+
          (live.admin?'<a class="btn glass" data-focus href="#/serveur/keys">'+tr('Ouvrir Clés et services')+'</a>':'')+'</div>';
        return;
      }
      try{
        await refresh();
        if(signal.aborted)return;
        if(list)follow(body,signal);
        else if(one)await platform(body,signal,key,root.querySelector('.page-title'));
        else{
          catalogue(body,signal,view==='recherche'?key:'');
          live.segmented(body);
          window.KinoDrag.enable(body,signal);
          const [,kind,id]=(view==='titre'&&/^(movie|tv)-(\d+)$/.exec(key))||[];
          if(id){   // « Demander d’autres épisodes » from a series page opens the sheet at once
            const full=await R.title(kind,id);
            if(signal.aborted)return;
            known.set(key,full);
            sheet(root,key,null,setAmbient,signal);
          }
        }
      }catch(err){
        if(signal.aborted)return;
        body.innerHTML=failed(err)+'<p class="library-empty"><button class="btn glass" type="button" data-focus>'+tr('Réessayer')+'</button></p>';
        body.querySelector('button').onclick=()=>dispatchEvent(new Event('kino:refreshed'));
      }
    }};
  }
  window.KinoWishes={page};
})();
