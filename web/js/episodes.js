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
  /** One series filed in two folders: known by the same number on TheTVDB, TMDb or IMDb, or by name when a number is missing. */
  function sameSeries(a,b){
    const shared=['Tvdb','Tmdb','Imdb'].filter(k=>a.ProviderIds?.[k]&&b.ProviderIds?.[k]);
    if(shared.length)return shared.some(k=>a.ProviderIds[k]===b.ProviderIds[k]);
    return !!a.Name&&a.Name===b.Name&&(!a.ProductionYear||!b.ProductionYear||a.ProductionYear===b.ProductionYear);
  }
  /**
   * The server's episodes by series of the library. It lists a series filed in two folders once, but each episode belongs to
   * the series of its own folder: `twins` are those the library does not list. { episodes: id → items, home: twin id → id }.
   */
  function gather(library,items,twins=[]){
    const series=library.filter(i=>i.Type==='Series'),shown=new Set(series.map(s=>s.Id)),folders=new Map();
    for(const i of items){
      if(!folders.has(i.SeriesId))folders.set(i.SeriesId,[]);
      folders.get(i.SeriesId).push(i);
    }
    const episodes=new Map(),home=new Map();
    for(const s of series)if(folders.has(s.Id))episodes.set(s.Id,sortBonus(folders.get(s.Id),s.Path));
    for(const [id,list] of folders){
      if(shown.has(id))continue;
      const twin=twins.find(t=>t.Id===id)||{Id:id,Name:list[0].SeriesName};
      const main=series.find(s=>sameSeries(s,twin));
      if(!main)continue;
      home.set(id,main.Id);
      const there=episodes.get(main.Id)||[],key=e=>e.ParentIndexNumber>0&&e.IndexNumber!=null?e.ParentIndexNumber+'-'+e.IndexNumber:e.Id;
      const known=new Set(there.map(key));
      episodes.set(main.Id,[...there,...sortBonus(list,twin.Path).filter(e=>!known.has(key(e)))]);
    }
    return {episodes,home};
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
  /** The name on a small button: the number alone, unless the season has a name of its own. */
  const seasonShort=(number,name)=>number!==BONUS&&name===seasonName(number)?String(number):name;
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
  const api={sortBonus,gather,ordered,regular,upNext,seasonName,seasonShort,seasonCount,shuffled,queue,mark};
  if(typeof window==='undefined')module.exports=api;
  else window.KinoEpisodes=api;
})();
