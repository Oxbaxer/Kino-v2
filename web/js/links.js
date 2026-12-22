// « Carte des liens »: what ties a title, or a person, to the rest of the collection. A title or a face at the
// centre, its strongest links around it, and every link explained in words below. Choosing a node re-centres the map.
// API: window.KinoLinks = { page(kind, key), url(kind, key) }
(function(){
  'use strict';
  const RING=10,LEADS=3;
  /** Everyone on a title: [{ name, job: 'by' | 'actor', role, rank }]. */
  function people(t){
    return [...(t.by?[{name:t.by,job:'by',role:'',rank:0}]:[]),...(t.credits||[]).map(([name,role],rank)=>({name,job:'actor',role:role||'',rank}))];
  }
  const weight=p=>p.job==='by'?6:p.rank<LEADS?3:1;
  function reason(a,b){
    if(a.job==='by'&&b.job==='by')return tr('Même réalisation : {name}',{name:a.name});
    if(a.job===b.job)return tr('{name} joue dans les deux',{name:a.name});
    return a.name+(a.job==='by'?' '+tr('réalise ici, joue là'):' '+tr('joue ici, réalise là'));
  }
  /** Titles linked to `t`, strongest first: [{ t, score, why: [text] }]. */
  function film(t,pool,sagas=[]){
    const mine=new Map();
    for(const p of people(t))if(!mine.has(p.name))mine.set(p.name,p);
    return pool.filter(o=>o.id!==t.id).map(o=>{
      const why=[],done=new Set();
      for(const s of sagas)if(s.items.some(x=>x.id===t.id)&&s.items.some(x=>x.id===o.id))why.push({text:tr('Même saga : {title}',{title:s.title}),w:5});
      for(const p of people(o)){
        const m=mine.get(p.name);
        if(!m||done.has(p.name))continue;
        done.add(p.name);
        why.push({text:reason(m,p),w:Math.max(weight(m),weight(p))});
      }
      why.sort((a,b)=>b.w-a.w);
      return {t:o,score:why.reduce((n,x)=>n+x.w,0),why:why.map(x=>x.text)};
    }).filter(l=>l.score).sort((a,b)=>b.score-a.score||a.t.year-b.t.year);
  }
  /** A person's titles here and the people met at least twice with them; null when unknown. */
  function person(name,pool){
    const films=[],met=new Map();
    for(const t of pool){
      const all=people(t),own=all.filter(p=>p.name===name);
      if(!own.length)continue;
      films.push({t,why:[own.map(p=>p.job==='by'?tr('Réalisation'):p.role?tr('Joue {role}',{role:p.role}):tr('Joue dans ce titre')).join(' · ')]});
      for(const other of new Set(all.map(p=>p.name)))if(other!==name)met.set(other,(met.get(other)||0)+1);
    }
    if(!films.length)return null;
    films.sort((a,b)=>a.t.year-b.t.year);
    const partners=[...met].filter(([,n])=>n>1).map(([n,count])=>({name:n,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fr'));
    return {name,films,partners};
  }
  if(typeof window==='undefined'){module.exports={film,person,people};return;}

  const {esc,poster}=window.KinoArt;
  const url=(kind,key)=>'#/liens/'+kind+'/'+encodeURIComponent(key);
  const pool=()=>window.KinoData.titles.filter(window.KinoRights.allowed)
    .map(t=>t.credits?t:{...t,credits:window.KinoCollection.credits(t.id)});
  const {face}=window.KinoPerson;
  const picture=t=>`<img src="${poster(t)}" alt="" width="400" height="600" loading="lazy">`;
  const filmNode=l=>({href:url('titre',l.t.id),name:l.t.title,sub:l.t.year,art:picture(l.t),why:l.why,open:'#/titre/'+l.t.id,score:l.score||3});
  const personNode=p=>({href:url('personne',p.name),name:p.name,sub:'',art:face(p.name),why:[tr('Ensemble dans {count} titres',{count:p.count})],score:p.count});
  function empty(text){
    return {html:`<header class="page-head"><h1 class="page-title">${tr('Carte des liens')}</h1><p class="admin-sub">${text}</p><a class="btn glass" data-focus href="#/films">${tr('Voir les films')}</a></header>`};
  }
  function draw({center,title,intro,nodes,back,ambient,about='',mount}){
    const ring=nodes.slice(0,RING);
    const place=i=>{const a=-Math.PI/2+i*2*Math.PI/ring.length;return [50+40*Math.cos(a),50+38*Math.sin(a)];};
    const top=Math.max(1,...ring.map(n=>n.score));
    return {ambient,mount,html:`<header class="page-head">
        <a class="back-link" data-focus href="${back[0]}">‹ ${esc(back[1])}</a>
        <h1 class="page-title">${esc(title)}</h1><p class="admin-sub">${esc(intro)}</p></header>${about}
      ${ring.length?`<div class="links-map" role="group" aria-label="${tr('Carte : {title} au centre',{title:esc(title)})}">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ring.map((n,i)=>{const [x,y]=place(i);return `<line x1="50" y1="50" x2="${x}" y2="${y}" style="stroke-width:${(1+2.5*n.score/top).toFixed(1)}px"/>`;}).join('')}</svg>
        <div class="links-center">${center}</div>
        ${ring.map((n,i)=>{const [x,y]=place(i);return `<a class="links-node" data-focus href="${n.href}" style="left:${x}%;top:${y}%;--i:${i}">${n.art}<b>${esc(n.name)}</b><small>${esc(n.why[0])}</small></a>`;}).join('')}
      </div>
      <section class="links-why" aria-labelledby="links-why"><h2 class="shelf-title" id="links-why">${tr('Pourquoi ces liens')}</h2>
        <ul role="list">${nodes.map(n=>`<li class="links-row">${n.art}<div><a data-focus href="${n.href}">${esc(n.name)}</a> <small>${esc(n.sub)}</small>
          <p>${n.why.map(esc).join('<br>')}</p></div>${n.open?`<a class="btn glass" data-focus href="${n.open}" aria-label="${tr('Fiche de {name}',{name:esc(n.name)})}">${tr('Fiche')}</a>`:''}</li>`).join('')}</ul></section>`
      :'<p class="library-empty">'+tr('Aucun autre titre de ta collection ne partage encore de personne ou de saga avec celui-ci.')+'</p>'}`};
  }
  function page(kind,key){
    if(window.KinoLive&&!window.KinoFeatures.on('map'))return empty(tr('La carte des liens est désactivée sur ce serveur.'));
    const all=pool();
    if(kind==='personne'){
      const p=person(key,all);
      if(!p)return empty(tr('Cette personne n’apparaît pas dans ta collection.'));
      return draw({center:face(p.name)+'<b>'+esc(p.name)+'</b>',title:p.name,about:window.KinoPerson.card(p.name),mount:window.KinoPerson.mount,ambient:p.films[0].t,back:['#/films',tr('Films')],
        intro:tr('{x} dans ta collection',{x:p.films.length+(p.films.length>1?' titres':' titre')}),nodes:[...p.films.map(filmNode),...p.partners.map(personNode)]});
    }
    const t=all.find(x=>x.id===key);
    if(!t)return empty(tr('Ce titre n’est pas dans ta collection.'));
    const links=film(t,all,window.KinoCollection.groups(all,'sagas'));
    return draw({center:picture(t),title:t.title,ambient:t,back:['#/titre/'+t.id,tr('Retour à la fiche')],nodes:links.map(filmNode),
      intro:tr('{x} dans ta collection. Choisis une affiche pour la mettre au centre.',{x:links.length+(links.length>1?' '+tr('titres liés'):' '+tr('titre lié'))})});
  }
  window.KinoLinks={page,url};
})();
