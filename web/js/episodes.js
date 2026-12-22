// The rules of a series, without a page: the order of its episodes, what to watch now, the names of the seasons,
// random play. Pure functions; live.js, series.js and player.js use them. API: window.KinoEpisodes.
(function(){
  'use strict';
  const BONUS=0;   // the server's season 0
  const GENERIC=/^(season|saison|staffel|temporada|stagione)\s*\d+$/i;
  // Folders of bonus videos inside a series: « Bonus », « Extras », « Suppléments »… The server only knows a few English names.
  const BONUS_FOLDER=/^(bonus|extras?|suppl[ée]ments?|featurettes?|b[êe]tisiers?|bandes?[ ._-]annonces?|trailers?|interviews?|coulisses|making[ ._-]?of|behind the scenes|deleted scenes)(?![a-zà-ÿ])/i;
  const parts=path=>String(path||'').split(/[\\/]+/);
  /** The file is in a bonus folder of its series. The series' own folder does not count: a series can be called « Extras ». */
  function inBonusFolder(path,seriesPath){
    if(!path||!seriesPath)return false;
    const root=parts(seriesPath).filter(Boolean).length,folders=parts(path).filter(Boolean).slice(root,-1);
    return folders.some(f=>BONUS_FOLDER.test(f.trim()));
  }
  const fileTitle=path=>parts(path).pop().replace(/\.[a-z0-9]{2,4}$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim();
  /**
   * The server's episodes, with the bonus videos taken out of the seasons: the server reads « Pilote 01 » as episode 1 of the
   * season, title and picture included, and gives no season to « Bêtisier ». They become season 0, named after their files.
   */
  function sortBonus(items,seriesPath){
    const folder=new Set(items.filter(i=>i.ParentIndexNumber!==BONUS&&inBonusFolder(i.Path,seriesPath)));
    const numbered=items.some(i=>!folder.has(i)&&i.ParentIndexNumber>0);
    const stray=i=>folder.has(i)||(numbered&&i.ParentIndexNumber==null);
    const extras=items.filter(stray);
    if(!extras.length||extras.length===items.length)return items;
    const rest=items.filter(i=>!stray(i));
    let n=Math.max(0,...rest.filter(i=>i.ParentIndexNumber===BONUS).map(i=>i.IndexNumber||0));
    const by=(a,b)=>String(a.Path||a.Name||'').localeCompare(String(b.Path||b.Name||''),'fr',{numeric:true});
    return [...rest,...extras.sort(by).map(i=>({...i,ParentIndexNumber:BONUS,IndexNumber:++n,SeasonName:'',
      // A number read in the file's name brought the title, summary and picture of a real episode.
      ...(folder.has(i)&&i.IndexNumber!=null?{Name:fileTitle(i.Path),Overview:'',ImageTags:{}}:{})}))];
  }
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
  const api={sortBonus,ordered,regular,upNext,seasonName,seasonCount,shuffled,queue,mark};
  if(typeof window==='undefined')module.exports=api;
  else window.KinoEpisodes=api;
})();
