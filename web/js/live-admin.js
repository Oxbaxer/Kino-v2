// The mockup owns routing, layout, focus and presentation. Only admin modules are loaded.
(function(){
  'use strict';
  const modules='admin-ui admin-dialogs overview computer-folders move-disk fast-disk openings libraries users-policy users-invites users settings settings-playback settings-system ratings features keys update-check update programs backup after-restore health-checks health options federation requests categories sources downloads-list downloads'.split(' ');
  const route=hash=>hash.replace(/^#\/admin(?=\/|$)/,'#/serveur');
  const groups={
    'Au quotidien':['overview','health','users','libraries','activity','tasks'],
    'Ma collection':['requests','downloads','sources','categories','ratings','playback'],
    'Réglages':['options','federation','general','features','devices','network','keys','apikeys'],
    'Maintenance':['backup','update','programs','plugins','logs']
  };
  function adminArg(hash){
    const value=hash.split('/').slice(3).join('/');
    try{return decodeURIComponent(value);}catch{return value;}
  }
  if(typeof window==='undefined'){module.exports={modules,route,adminArg,groups};return;}
  if(!window.KinoLive)return;
  // HTTP contract from Kino admin. Preserve status, text logs and repeated query keys.


  class ApiError extends Error {
    /** @param {string} message French, shown to the user  @param {number} status  @param {'network'|'auth'|'forbidden'|'server'} kind */
    constructor(message, status = 0, kind = 'server') {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.kind = kind;
    }
  }

  function errorFor(status) {
    if (status === 401) return new ApiError(tr('Ta session a expiré : reconnecte-toi au serveur.'), status, 'auth');
    if (status === 403) return new ApiError(tr('Ton profil n’a pas les droits d’administration nécessaires pour cette action.'), status, 'forbidden');
    if (status === 404) return new ApiError(tr('Le serveur ne trouve pas cet élément : il a peut-être été supprimé entre-temps.'), status, 'server');
    if (status === 400) return new ApiError(tr('Le serveur a refusé ces valeurs. Vérifie ce que tu as saisi.'), status, 'server');
    if (status === 503) return new ApiError(tr('Le serveur est momentanément indisponible (il redémarre peut-être). Réessaie dans un instant.'), status, 'server');
    return new ApiError(tr('Le serveur a rencontré une erreur ({status}). Réessaie dans un instant.', { status }), status, 'server');
  }

  /** "?a=1&b=x" from { a: 1, b: 'x' }; null / undefined are skipped, arrays repeat the key. */
  function queryString(query, path) {
    if (!query) return '';
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      (Array.isArray(value) ? value : [value]).forEach((v) => params.append(key, String(v)));
    });
    const qs = params.toString();
    return qs ? `${path.includes('?') ? '&' : '?'}${qs}` : '';
  }

  /** JSON → parsed value, empty → null, anything else (text/plain logs…) → the text itself. */
  async function parseBody(res) {
    if (res.status === 204) return null;
    const text = await res.text();
    if (!text) return null;
    if (!/json/i.test(res.headers.get('content-type') || '')) return text;
    try { return JSON.parse(text); } catch {
      throw new ApiError(tr('Le serveur a envoyé une réponse illisible.'), res.status, 'server');
    }
  }

  /** HTTP call to the signed-in server with the session's auth header. Throws ApiError. */
  async function api(path, { method = 'GET', body, query } = {}) {
    const server = window.KinoServer;
    const session = server?.current();
    if (!session) throw new ApiError(tr('Tu n’es connecté à aucun serveur : reconnecte-toi.'), 0, 'auth');
    const headers = { Authorization: server.authorization(), Accept: 'application/json, text/plain;q=0.9, */*;q=0.5' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(`${session.url}${path}${queryString(query, path)}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(tr('Impossible de joindre le serveur. Vérifie qu’il est bien démarré et que ta connexion fonctionne.'), 0, 'network');
    }
    if (!res.ok) throw errorFor(res.status);
    return parseBody(res);
  }

  
  const sections=new Map();
  let ready;
  const files=new Map();
  /** One of Kino v1's scripts, loaded once; one that failed can be asked again. */
  function script(file){
    if(!files.has(file))files.set(file,fetchScript(file).catch(err=>{files.delete(file);throw err;}));
    return files.get(file);
  }
  function fetchScript(file){
    return new Promise((resolve,reject)=>{
      const el=document.createElement('script');
      el.async=false;
      el.src='/gestion/'+file+'.js';
      el.onload=resolve;
      el.onerror=reject;
      document.head.append(el);
    });
  }
  window.KinoLive.script=script;
  let base;
  const kit=()=>base??=prepare().catch(err=>{base=null;throw err;});
  async function prepare(){
    Object.assign(window.KinoStore,{
      isServer:()=>!!window.KinoServer.current()&&!window.KinoLive.offline,
      nav:{route:()=>location.reload()}
    });
    const shared=[['ratings','KinoRatings'],['requests','KinoRequests']].filter(([,name])=>!window[name]).map(([file])=>file);
    await Promise.all([...shared,'admin/'+modules[0]].map(script));
    Object.assign(window.KinoAdmin,{register:s=>sections.set(s.id,s),api,ApiError,ui:window.KinoAdminUI});
  }
  /** A few of the admin modules without the whole administration (the shield's light, live-health.js). */
  window.KinoLive.adminTools=async names=>{await kit();await Promise.all(names.map(name=>script('admin/'+name)));};
  async function load(){
    await window.KinoLive.adminTools(modules.slice(1));
    if(Object.values(groups).flat().some(id=>!sections.has(id)))throw Error('Missing admin module');
    await window.KinoFeatures.load().catch(()=>{});
  }
  const go=hash=>{location.hash=route(hash);};
  function directory(id,esc){
    return Object.entries(groups).map(([group,ids])=>{
      const list=ids.map(key=>sections.get(key));
      return '<section class="admin-card glass"><h2>'+esc(tr(group))+'</h2>'+list.map(s=>
        '<a data-focus href="#/serveur/'+s.id+'" '+(id===s.id?'aria-current="page"':'')+'>'+(s.icon||'')+esc(s.label)+'</a>').join('')+'</section>';
    }).join('');
  }
  function style(el){
    if(el.matches('a[href="#/connect"]'))el.href='#/connexion';
    if(el.matches('.adm-card'))el.classList.add('glass','admin-card');
    if(el.matches('.adm-btn,.adm-tab'))el.classList.add('glass');
    if(el.matches('.adm-btn--primary'))el.classList.add('glass--prime');
    if(el.matches('a[href^="#/admin"]'))el.setAttribute('href',route(el.getAttribute('href')));
    if(el.matches('button,a[href],input,select,textarea,summary'))el.setAttribute('data-focus','');
  }
  function decorate(el){
    if(!(el instanceof Element))return;
    style(el);
    el.querySelectorAll('.adm-card,button,a[href],input,select,textarea,summary').forEach(style);
  }
  window.KinoLive.page=(key,arg=adminArg(location.hash))=>{
    if(!window.KinoLive.admin)return window.KinoAdmin.locked();
    const id=key==='personnes'?'users':key==='reglages'?'general':key||'overview';
    const tab=id==='overview'?'':id==='users'?'personnes':id==='general'?'reglages':'other';
    const html=`<header class="page-head admin-head"><h1 class="page-title">${tr('Serveur')}</h1>
      ${window.KinoAdminPeople.tabs(tab)}
      <button class="btn glass studio-open" data-focus aria-expanded="false" aria-controls="studio-menu">${tr('Toutes les rubriques')} <span aria-hidden="true">⌄</span></button></header>
      <nav id="studio-menu" class="studio-menu" aria-label="${tr('Administration')}" hidden></nav>
      <div class="studio" id="adm-view" tabindex="-1" aria-busy="true">${tr('Ouverture…')}</div>`;
    return {html,async mount(view,_set,signal){
      const pane=view.querySelector('.studio'),menu=view.querySelector('.studio-menu'),open=view.querySelector('.studio-open');
      const isCurrent=()=>!signal.aborted&&pane.isConnected&&window.KinoLive.admin;
      const toggle=show=>{
        menu.hidden=!show;
        open.setAttribute('aria-expanded',String(show));
        pane.hidden=show;
        if(show)(menu.querySelector('[aria-current]')||menu.querySelector('a'))?.focus();
        else open.focus();
      };
      try{
        await (ready??=load());
      }catch{
        if(isCurrent())pane.innerHTML='<p>'+tr('Impossible de charger les outils du serveur.')+'</p><button class="btn glass" data-focus onclick="location.reload()">'+tr('Réessayer')+'</button>';
        return;
      }
      if(!isCurrent())return;
      const {ui}=window.KinoAdmin;
      menu.innerHTML=directory(id,ui.esc);
      window.KinoHealthAlert.paint();
      open.onclick=()=>toggle(menu.hidden);
      view.querySelector('.admin-tabs').addEventListener('click',()=>{if(!menu.hidden)toggle(false);},{signal});
      menu.onclick=e=>{if(e.target.closest('[aria-current]')&&!arg){e.preventDefault();toggle(false);}};
      document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation();toggle(false);}
        if(e.target.closest('.adm-dialog')&&/^Arrow/.test(e.key)&&!e.target.matches('input,select,textarea')){
          if(window.KinoFocus.move(e.key.slice(5).toLowerCase()))e.preventDefault();
        }else if(e.target.matches('.adm-dialog input')&&document.documentElement.dataset.screen==='tv'&&/Up|Down/.test(e.key)){
          // the remote has no Tab key: up and down leave a field, in the order of the dialog
          const list=[...e.target.closest('.adm-dialog').querySelectorAll('[data-focus],.btn')].filter(el=>el.offsetParent);
          list[list.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]?.focus();
          e.preventDefault();
        }
      },{capture:true,signal});
      const observer=new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(decorate)));
      observer.observe(pane,{childList:true,subtree:true});
      signal.addEventListener('abort',()=>{observer.disconnect();ui.closeDialogs?.();},{once:true});
      window.KinoRequests.pendingCount().then(n=>{
        if(!isCurrent()||!n)return;
        const count=document.createElement('span');
        count.className='admin-tag';
        count.textContent=n;
        menu.querySelector('[href="#/serveur/requests"]').append(count);
      }).catch(()=>{});
      const section=sections.get(id);
      if(!section){pane.textContent=tr('Rubrique introuvable.');toggle(true);return;}
      pane.dataset.section=id;
      if(tab==='other'||arg){
        const header=view.querySelector('.admin-tabs');
        header.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed','false'));
        header.querySelector('.segmented-lens').hidden=true;
      }
      const lab=location.port==='18765';
      if(lab&&['update','programs','downloads','sources','requests','categories','ratings','plugins','backup','health'].includes(id)){
        const note=document.createElement('p');
        note.className='studio-note';
        note.textContent=['update','programs'].includes(id)?
          tr('Laboratoire')+' · '+tr('Les mises à jour et les retours en arrière sont désactivés pour protéger ton installation.'):
          id==='backup'?tr('Laboratoire')+' · '+tr('Les sauvegardes concernent uniquement les données de test.'):
          tr('Laboratoire')+' · '+tr('Les services externes sont déconnectés. Certaines informations peuvent manquer.');
        pane.before(note);
      }
      if(document.documentElement.dataset.screen==='tv'&&document.activeElement===view)open.focus();
      pane.addEventListener('click',e=>{
        if(e.target.closest('.adm-error [data-adm-action="retry"]'))dispatchEvent(new Event('kino:refreshed'));
      });
      pane.innerHTML=ui.loading();
      try{await section.render(pane,{arg,api,ui,go,isCurrent});}
      catch(err){if(isCurrent())pane.innerHTML=ui.error(err);}
      finally{
        if(lab&&id==='programs'&&pane.querySelector('.adm-error')){
          pane.innerHTML=ui.header({title:tr('Programmes')})+ui.card({title:tr('Installation protégée'),body:tr('Le serveur de test ne peut ni consulter ni modifier les programmes de ton installation.')});
        }
        pane.removeAttribute('aria-busy');
      }
    }};
  };
})();
