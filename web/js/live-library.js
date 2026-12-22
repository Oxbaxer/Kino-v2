// What the real library adds to the pages: the room's colours from the posters, IMDb / Rotten Tomatoes ratings,
// home shelves, « À suivre » and the server's collections as sagas. Pure functions; live.js calls them.
(function(){
  'use strict';
  const FAMILY=/^(FR-)?(U|TP|T|TOUS PUBLICS|0|6|G|PG|TV-Y7?|TV-G|TV-PG)$/i;
  const SHELF=14,MIN=3,SHORT=90,GOOD=7.5;
  const tint=(hex,to,k)=>'#'+[1,3,5].map(i=>{
    const a=parseInt(hex.slice(i,i+2),16),b=parseInt(to.slice(i,i+2),16);
    return Math.round(a+(b-a)*k).toString(16).padStart(2,'0');
  }).join('');
  /** Average colour of a BlurHash (its first component), as #rrggbb; null when there is none. */
  function average(hash){
    if(!/^[\w#$%*+,\-.:;=?@[\]^{|}~]{6,}$/.test(hash||''))return null;
    const set='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~';
    const n=[...hash.slice(2,6)].reduce((v,c)=>v*83+set.indexOf(c),0);
    return '#'+Math.min(n,0xffffff).toString(16).padStart(6,'0');
  }
  /** The picture in plain words, and whether « 4K HDR » is true of it. */
  function picture(v){
    if(!v)return {text:tr('Non renseignée'),hdr:false};
    const w=v.Width||0;
    const size=w>=3200?'4K':w>=1800?'Full HD':w>=1200?'HD':v.Height?v.Height+'p':'';
    const range=/DOVI|Dolby/i.test(v.VideoRangeType||'')?'Dolby Vision':/HDR|HLG/i.test((v.VideoRangeType||'')+(v.VideoRange||''))?'HDR':'';
    return {text:[size,range].filter(Boolean).join(' · ')||v.DisplayTitle||tr('Non renseignée'),hdr:size==='4K'&&!!range};
  }
  /** [main, accent, deep] for a title, from its poster's average colour. */
  function palette(color,series){
    if(!/^#[0-9a-f]{6}$/i.test(color||''))return series?['#245961','#9be2db','#10212d']:['#984936','#ffc782','#261a27'];
    return [tint(color,'#ffffff',.12),tint(color,'#fff2dc',.68),tint(color,'#0b0c12',.74)];
  }
  function ratingText(r){
    return [r?.imdb!=null&&'IMDb '+r.imdb.toFixed(1).replace('.',tr(',')),r?.rt!=null&&tr('Rotten Tomatoes {rt} %',{rt:r.rt})].filter(Boolean);
  }
  /** Between two episodes: something was seen, nothing is half-way, and something is left. */
  function upNext(t){
    if(t.kind!=='serie'||!t.at||t.at[2]>0)return false;
    const next=t.episodeList.find(e=>e.season===t.at[0]&&e.ep===t.at[1]);
    return next?.seen===0&&t.episodeList.some(e=>e.seen===1);
  }
  /** The home shelves. The titles come newest first; a shelf with fewer than three titles is not shown. */
  function shelves(titles,now=Date.now()){
    const films=titles.filter(t=>t.kind==='film');
    const fresh=t=>!t.played&&!t.progress;
    const by=(list,key)=>[...list].sort((a,b)=>key(b)-key(a));
    const week=titles.filter(t=>t.added&&now-t.added<7*864e5);
    const optional=[
      {id:'week',title:tr('Ajoutés cette semaine'),items:week.length<titles.length?week:[]},
      {id:'best',title:tr('Les mieux notés'),items:by(titles.filter(t=>t.rating?.imdb>=GOOD),t=>t.rating.imdb)},
      {id:'again',title:tr('Les plus vus'),items:by(titles.filter(t=>t.plays>1),t=>t.plays)},
      {id:'never',title:tr('Jamais vus'),items:films.filter(fresh).reverse()},
      {id:'short',title:tr('Moins de 1 h 30'),items:films.filter(t=>t.mins<SHORT)},
      {id:'family',title:tr('En famille'),items:titles.filter(t=>FAMILY.test(t.cert||''))}
    ].filter(r=>r.items.length>=MIN);
    const names=[...new Set(titles.map(t=>t.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr'));
    // A category was chosen by the owner: two titles are enough for its shelf.
    const categories=names.map(n=>({id:'category-'+n,title:tr(n),items:titles.filter(t=>t.category===n)})).filter(r=>r.items.length>1);
    return [{id:'recent',title:tr('Ajoutés récemment'),items:titles},...optional,...categories,
      {id:'series',title:tr('Séries'),items:titles.filter(t=>t.kind==='serie')}].map(r=>({...r,items:r.items.slice(0,SHELF)}));
  }
  /** The server's collections, with the films this profile can see, in release order. */
  function sagas(sets,pool){
    return sets.map(s=>({key:s.key,title:s.title,note:s.note||'',
      items:pool.filter(t=>t.kind==='film'&&s.ids.includes(t.id)).sort((a,b)=>a.year-b.year)}))
      .filter(g=>g.items.length>1).map(g=>({...g,story:g.items.map(t=>t.id)}));
  }
  const ORDINARY=/^(films?|movies?|cin[ée]ma|s[ée]ries?|(tv )?shows?)$/i;
  /**
   * The category a library stands for: « Animés » for « Animés — Films »; its own name when the server has several libraries of that
   * kind; '' for the ordinary « Films » and « Séries », and for what holds neither.
   */
  function categoryOf(view,views){
    if(!['movies','tvshows'].includes(view.CollectionType))return '';
    const name=String(view.Name||'').trim(),at=name.indexOf(' — ');
    if(at>0)return name.slice(0,at);
    return ORDINARY.test(name)||views.filter(v=>v.CollectionType===view.CollectionType).length<2?'':name;
  }
  const api={categoryOf,average,picture,palette,ratingText,upNext,shelves,sagas};
  if(typeof window==='undefined')module.exports=api;
  else window.KinoLibraryFacts=api;
})();
