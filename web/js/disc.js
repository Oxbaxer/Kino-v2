// Disc details and programmes use the same profile-filtered film pool as Explorer.
(function () {
  'use strict';
  const C = window.KinoCollection;
  const {esc,poster,still,backdrop} = window.KinoArt;
  const href = (mode,key) => window.KinoExplore.url(mode,key);
  const duration = m => m < 60 ? tr('{m} min',{m}) : tr('{x} h {x2}',{x:Math.floor(m/60),x2:String(m%60).padStart(2,'0')});

  function cuts(t) {
    const list = C.editions(t.id);
    if (!list.length) return '';
    return `<div class="cuts" role="group" aria-label="${tr('Choisir le montage')}">
      ${list.map((cut,i)=>`<button class="disc-choice" type="button" data-focus data-cut="${i}" aria-pressed="${cut===C.selected(t.id)}">
        <strong>${esc(cut.name)}</strong><span class="cut-time">${duration(cut.mins)}</span><small>${esc(cut.detail)}</small></button>`).join('')}</div>`;
  }
  const creditsHTML = (people,link) => people.length ? `<h2 class="shelf-title">${tr('Distribution')}</h2><div class="disc-row">${people.map(([name,role])=>{
        const inside=`${window.KinoPerson.face(name)}<span><strong>${esc(name)}</strong><small>${esc(role)}</small></span>`;
        return link ? `<a class="credit" data-focus href="${link(name)}">${inside}</a>` : `<div class="credit">${inside}</div>`;
      }).join('')}</div>` : '';
  /** The cast of a series: each name leads to the map of links, which knows series as well as films. */
  function cast(t) {
    const html = creditsHTML(C.credits(t.id), window.KinoRights.feature('map') ? name=>window.KinoLinks.url('personne',name) : null);
    return html && `<div class="disc">${html}</div>`;
  }
  function sections(t) {
    const group = C.groups(window.KinoData.titles.filter(window.KinoRights.allowed),'sagas').find(g=>g.items.includes(t));
    const people = C.credits(t.id);
    const extras = C.supplements(t.id);
    return `<div class="disc">
      ${group ? `<a class="disc-collection" data-focus href="${href('sagas',group.key)}">
        <span class="disc-stack">${group.items.map(o=>`<img alt="" src="${poster(o)}">`).join('')}</span>
        <span><small>${tr('Dans la collection')}</small><strong>${esc(group.title)} · ${tr('{length} films',{length:group.items.length})}</strong></span><span aria-hidden="true">→</span></a>` : ''}
      ${creditsHTML(people,name=>href('acteurs',name))}
      ${extras.length ? `<h2 class="shelf-title">${tr('Suppléments')} <small>· ${tr('Démonstration')}</small></h2>
        <div class="disc-row">${extras.map((item,i)=>`<button class="disc-extra" type="button" data-focus data-extra="${i}">
          <img alt="" loading="lazy" src="${still(t,1,i+5)}"><span><small>${esc(item.type)} · ${Math.floor(item.seconds/60)} min${item.seconds%60 ? ' '+String(item.seconds%60).padStart(2,'0')+' s' : ''}</small>
          <strong>▶ ${esc(item.title)}</strong></span></button>`).join('')}</div>` : ''}
      </div>`;
  }
  function mount(view,t,signal) {
    view.querySelectorAll('[data-cut]').forEach(button=>button.addEventListener('click',()=>{
      C.choose(t.id,Number(button.dataset.cut));
      view.querySelectorAll('[data-cut]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      const timing=view.querySelector('.timing');
      if(timing) timing.outerHTML=window.KinoFilm.timing(t);
      const runtime=view.querySelector('.detail-grid .eyebrow span:last-child');
      if(runtime) runtime.textContent=duration(t.mins);
    },{signal}));
    view.querySelectorAll('[data-extra]').forEach(button=>button.addEventListener('click',()=>{
      window.KinoPlayer.open(t.id,{extra:Number(button.dataset.extra)});
    },{signal}));
  }
  function program(g,mode) {
    const actor = mode==='acteurs';
    const story = !actor && location.hash.endsWith('/histoire');
    const items = C.ordered(g,story);
    const first = items[0];
    const label = actor ? tr('Interprètes') : 'Collections';
    const reorder = !actor && g.story.some((id,i)=>g.items[i].id!==id);
    const total = duration(items.reduce((sum,t)=>sum+t.mins,0));
    const path = href(mode,g.key);
    const count = items.length + (items.length===1 ? ' film' : ' films');
    const years = items.length>1 ? g.items[0].year+' – '+g.items.at(-1).year : first.year;
    const link = (suffix,text,active)=>`<a class="disc-choice" data-focus href="${path+suffix}" ${active?'aria-current="page"':''}>${text}</a>`;
    return {ambient:first,mount:actor?window.KinoPerson.mount:undefined,html:`<section class="film-group ${items.length===2 ? 'double-bill' : ''}">
      <header class="page-head library-head cycle-head">
        <div class="cycle-background" style="background-image:url('${backdrop(first)}')"></div>
        <a class="explore-all" data-focus href="${href(mode)}">‹ ${label}</a>
        <h1 class="page-title">${esc(g.title)}</h1>
        <p class="cycle-meta">${actor?tr('Dans ta collection')+' · ':''}${count} · ${years} · ${total}</p>
        ${actor&&window.KinoRights.feature('map')?`<a class="btn glass" data-focus href="${window.KinoLinks.url('personne',g.key)}">${tr('Carte des liens')}</a>`:''}
        ${actor?window.KinoPerson.card(g.key):''}
        ${first.demo?'<p class="fiction">'+tr('Univers fictif')+' · '+tr('Démonstration')+'</p>':''}
        ${reorder?`<nav class="disc-order" aria-label="${tr('Ordre de visionnage')}">${link('',tr('Ordre de sortie'),!story)}${link('/histoire',tr('Chronologie'),story)}</nav>`:''}
      </header>
      <ul class="grid cycle-films" role="list">${items.map((t,i)=>{
        const caption = actor ? tr('Rôle')+' · '+C.credits(t.id).find(([name])=>name===g.key)[1] : (i+1)+' · '+t.by;
        return window.KinoViews.card(t,true,caption);
      }).join('')}</ul></section>`};
  }
  function shelf(pool,nav) {
    const films=C.discs(pool);
    const cards=films.map(t=>{
      const n=C.supplements(t.id).length;
      const label=[C.editions(t.id).length ? '2 montages' : '',n ? n+' bonus' : ''].filter(Boolean).join(' · ');
      return window.KinoViews.card(t,true,label);
    }).join('');
    return {ambient:films[0], html:`<header class="page-head library-head explore-head">
      <h1 class="page-title">${tr('Explorer')}</h1><nav class="explore-modes" aria-label="${tr('Explorer les films')}">${nav}</nav>
      <p>${films.length?tr('Ouvre un film pour choisir son montage ou regarder ses suppléments.'):tr('Aucun montage ou supplément disponible pour ton profil.')}</p>
      </header><ul class="grid" role="list">${cards}</ul>`};
  }
  window.KinoDisc={cuts,sections,cast,mount,program,shelf};
})();
