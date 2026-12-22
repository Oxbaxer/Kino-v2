// The people of the collection: their photo wherever a name is shown, and on their own page the years, the country and
// the biography the server knows. Without a server (the mockup) or without a photo, the initials stay.
// API: window.KinoPerson = { face(name), card(name), mount(view, set, signal) }
(function(){
  'use strict';
  /** { id, image } of a person among these titles; null when the server says nothing of them. */
  function find(name,pool,credits){
    let known=null;
    for(const t of pool){
      const who=t.by===name&&t.byId?{id:t.byId,image:t.byImage||''}:credits(t).find(c=>c[0]===name&&c[2]?.id)?.[2];
      if(who?.image)return who;
      known??=who||null;
    }
    return known;
  }
  function life(info){
    const {born,died,country}=info||{};
    return [born&&died?born+' – '+died:born?tr('Naissance en {born}',{born}):died?tr('Mort en {died}',{died}):'',country].filter(Boolean).join(' · ');
  }
  if(typeof window==='undefined'){module.exports={find,life};return;}
  const LONG=420;   // characters of a biography shown before « Lire la suite »
  const {esc}=window.KinoArt;
  const facts=new Map();
  const initials=s=>esc(s.split(/\s+/).filter(Boolean).map(w=>w[0]).slice(0,2).join(''));
  const who=name=>window.KinoLive?find(name,window.KinoData.titles.filter(window.KinoRights.allowed),t=>window.KinoCollection.credits(t.id)):null;
  const picture=p=>p?.image?`<img src="${esc(p.image)}" alt="" loading="lazy">`:'';
  const face=name=>`<span class="monogram" aria-hidden="true">${initials(name)}${picture(who(name))}</span>`;
  // A photo that does not come leaves the initials underneath.
  document.addEventListener('error',e=>{if(e.target.matches?.('.monogram img'))e.target.remove();},true);
  /** The card at the top of a person's page. */
  function card(name){
    const p=who(name);
    if(!p)return '';
    return `<section class="portrait" data-portrait="${esc(p.id)}" aria-label="${esc(name)}">${face(name)}
      <div class="portrait-text"><p class="portrait-life"></p><p class="portrait-bio" id="portrait-bio"></p></div></section>`;
  }
  async function mount(view,_set,signal){
    const el=view.querySelector('[data-portrait]');
    if(!el)return;
    const id=el.dataset.portrait;
    try{
      if(!facts.has(id))facts.set(id,await window.KinoServer.loadPerson(id));
    }catch{return;}   // the titles are the page: it stays as it is
    if(signal?.aborted||!el.isConnected)return;
    const info=facts.get(id),bio=el.querySelector('.portrait-bio');
    el.querySelector('.portrait-life').textContent=life(info);
    bio.textContent=info.bio;
    if(info.bio.length<=LONG)return;
    bio.classList.add('is-short');
    bio.insertAdjacentHTML('afterend','<button type="button" class="link-btn" data-focus aria-expanded="false" aria-controls="portrait-bio">'+tr('Lire la suite')+'</button>');
    const more=bio.nextElementSibling;
    more.addEventListener('click',()=>{
      const open=!bio.classList.toggle('is-short');
      more.setAttribute('aria-expanded',String(open));
      more.textContent=open?tr('Réduire'):tr('Lire la suite');
    },{signal});
  }
  window.KinoPerson={face,card,mount};
})();
