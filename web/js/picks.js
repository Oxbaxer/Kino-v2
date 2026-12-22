// Local-only ranking. The caller passes only titles allowed for the current profile.
(function () {
  'use strict';
  function rank(pool,{journal=[],started=[],seen=[],list=[],genres=[],off=false}) {
    const latest = new Map();
    for (const e of journal) {
      if (!latest.has(e.id) || latest.get(e.id).date < e.date) latest.set(e.id,e);
    }
    const skip = new Set([...started,...seen,...latest.keys()]);
    const liked = pool.filter(t=>latest.get(t.id)?.stars>=4);
    const saved = new Set(list);
    const candidates = pool.filter(t=>!skip.has(t.id)).map(t=>{
      let score=0, reason='';
      if (!off) {
        const match=t.genres.find(g=>genres.includes(g));
        const director=liked.find(o=>o.by && o.by===t.by && o.kind===t.kind);
        const similar=liked.filter(o=>o.genres.some(g=>g!=='Série' && t.genres.includes(g)));
        if (saved.has(t.id)) { score+=8; reason=tr('Dans ta liste'); }
        if (match) { score+=12; reason=tr('Dans tes genres favoris')+' · '+match; }
        if (director) { score+=6; reason ||= tr('Tu as aimé « {title} », également signé {by}',{title:director.title,by:t.by}); }
        if (similar.length) {
          score+=Math.min(4,similar.length);
          reason ||= tr('Comme « {title} »',{title:similar[0].title})+' · '+t.genres.find(g=>g!=='Série' && similar[0].genres.includes(g));
        }
      }
      return {t,score,reason};
    });
    // Prefer variety for equal scores, while keeping the same order on every visit.
    const result=[], used=new Set();
    candidates.sort((a,b)=>b.score-a.score || Number(!!a.t.demo)-Number(!!b.t.demo));
    while (candidates.length && result.length<5) {
      const first=candidates[0];
      const index=candidates.findIndex(x=>x.score===first.score && !used.has(x.t.genres[0]));
      const [pick]=candidates.splice(Math.max(0,index),1);
      used.add(pick.t.genres[0]);
      result.push(pick);
    }
    return result;
  }
  if (typeof window==='undefined') { module.exports={rank}; return; }

  const key='kino2.homeTastes';
  const read=()=>window.KinoStore.read(key,()=>({genres:[],off:false}));
  const {esc}=window.KinoArt;
  function picks(pool,resume) {
    const prefs=read();
    const available=pool.filter(t=>!t.demo);
    const journal=window.KinoJournal.entries();
    const seen=pool.filter(t=>window.KinoFilm.isSeen(t.id)).map(t=>t.id);
    const selection=rank(available,{...prefs,journal,seen,list:window.KinoMyList.ids(),started:resume.map(t=>t.id)});
    const options=[...new Set(available.flatMap(t=>t.genres))].filter(g=>g!=='Série').sort((a,b)=>a.localeCompare(b,'fr'));
    const dialog=`<dialog class="taste-dialog" aria-labelledby="taste-title">
      <h2 id="taste-title">${tr('Mon accueil')}</h2>
      <p>${tr('Choisis les genres que tu veux voir davantage. Ta liste et tes notes de 4 ou 5 étoiles comptent aussi.')}</p>
      <div class="taste-genres">${options.map(g=>`<button class="filter" type="button" data-genre-choice="${esc(g)}" aria-pressed="${prefs.genres.includes(g)}">${esc(g)}</button>`).join('')}</div>
      <button class="filter taste-off" type="button" data-off aria-pressed="${prefs.off}">${tr('Sans personnalisation')}</button>
      <p>${tr('Ces choix restent sur cet appareil, pour ce profil uniquement.')}</p>
      <div class="taste-buttons"><button class="btn glass" type="button" data-cancel>${tr('Annuler')}</button>
      <button class="btn glass glass--prime" type="button" data-apply>${tr('Appliquer')}</button></div></dialog>`;
    return {selection,dialog};
  }
  function mount(view,signal) {
    const dialog=view.querySelector('.taste-dialog');
    const trigger=view.querySelector('[data-tastes]');
    const off=dialog.querySelector('[data-off]');
    const buttons=[...dialog.querySelectorAll('[data-genre-choice]')];
    const pressed=b=>b.getAttribute('aria-pressed')==='true';
    const set=(b,on)=>b.setAttribute('aria-pressed',String(on));
    function paint() {
      dialog.querySelector('.taste-genres').classList.toggle('muted',pressed(off));
    }
    trigger.onclick=()=>{
      const prefs=read();
      set(off,prefs.off);
      buttons.forEach(b=>set(b,prefs.genres.includes(b.dataset.genreChoice)));
      paint();
      dialog.showModal();
    };
    buttons.forEach(b=>b.onclick=()=>{set(b,!pressed(b));set(off,false);paint();});
    off.onclick=()=>{set(off,!pressed(off));paint();};
    dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
    dialog.querySelector('[data-apply]').onclick=()=>{
      window.KinoStore.write(key,{off:pressed(off),genres:buttons.filter(pressed).map(b=>b.dataset.genreChoice)});
      dialog.close();
      window.dispatchEvent(new Event('kino:tastes'));
    };
    signal.addEventListener('abort',()=>dialog.close(),{once:true});
  }
  window.KinoPicks={rank,picks,mount};
})();
