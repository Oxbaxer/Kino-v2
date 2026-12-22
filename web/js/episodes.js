// The rules of a series, without a page: the order of its episodes, what to watch now, the names of the seasons,
// random play. Pure functions; live.js, series.js and player.js use them. API: window.KinoEpisodes.
(function(){
  'use strict';
  const BONUS=0;   // the server's season 0
  const GENERIC=/^(season|saison|staffel|temporada|stagione)\s*\d+$/i;
  const rank=e=>e.season===BONUS?Infinity:e.season;
  const order=(a,b)=>(rank(a)===rank(b)?0:rank(a)-rank(b))||a.ep-b.ep;
  /** Seasons in order, bonus videos last. */
  const ordered=list=>[...list].sort(order);
  /** The episodes of the story; the bonus videos only when there is nothing else. */
  function regular(list){
    const story=list.filter(e=>e.season!==BONUS);
    return ordered(story.length?story:list);
  }
  const halfway=e=>e.seen>0&&e.seen<1;
  /** What to watch now: the episode left half-way, else the one after the last watched; null without episodes. */
  function upNext(list){
    const story=regular(list);
    const last=story.filter(e=>e.lastPlayed||e.seen).sort((a,b)=>(b.lastPlayed||0)-(a.lastPlayed||0)||order(b,a))[0];
    if(!last)return story[0]||null;
    if(last.seen<1)return last;
    const left=e=>e.seen<1;
    return story.slice(story.indexOf(last)+1).find(left)||story.find(left)||story[0];
  }
  function seasonName(number,name){
    if(number===BONUS)return tr('Bonus');
    return name&&!GENERIC.test(name.trim())?name:tr('Saison {number}',{number});
  }
  function seasonCount(list){
    const seen=list.filter(e=>e.seen>=1).length;
    if(list.length&&seen===list.length)return tr('Tout est vu');
    return seen?trn(seen,'{n} sur {length} vu','{n} sur {length} vus',{length:list.length}):trn(list.length,'{n} épisode','{n} épisodes');
  }
  function shuffled(list,random=Math.random){
    const out=[...list];
    for(let i=out.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [out[i],out[j]]=[out[j],out[i]];
    }
    return out;
  }
  /** Every episode once, in a random order: { list: [[season, episode]], at }. */
  const queue=(list,random)=>({list:shuffled(regular(list),random).map(e=>[e.season,e.ep]),at:0});
  /** The same episodes with some marked as seen, or not seen any more. */
  const mark=(list,ids,on,now=Date.now())=>list.map(e=>ids.includes(e.id)?{...e,seen:on?1:0,lastPlayed:on?now:0}:e);
  const api={ordered,regular,upNext,seasonName,seasonCount,shuffled,queue,mark};
  if(typeof window==='undefined')module.exports=api;
  else window.KinoEpisodes=api;
})();
