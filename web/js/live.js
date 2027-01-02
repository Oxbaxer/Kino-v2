// Data adapter only. The same index, views and player run with or without Jellyfin.
(function(){
  'use strict';
  const EP=typeof window==='undefined'?require('./episodes.js'):window.KinoEpisodes;
  const ticks=1e7;
  const seconds=item=>Math.max(1,Math.round((item.RunTimeTicks||0)/ticks));
  const progress=item=>{
    const pos=item.UserData?.PlaybackPositionTicks;
    return pos>0 && pos<item.RunTimeTicks ? pos/item.RunTimeTicks : 0;
  };
  function resume(item,stop){
    const duration=item.RunTimeTicks/ticks;
    return progress(item)||(stop?.until>Date.now() && stop.pos>=5 && stop.pos<duration*.95 ? stop.pos/duration : 0);
  }
  /** Where the viewer is in a series: [season, episode, how much of it was seen]; null without episodes. */
  function place(list){
    const e=EP.upNext(list);
    return e?[e.season,e.ep,e.seen===1?0:e.seen]:null;
  }
  function episode(item,i=0){
    return {id:item.Id,season:item.ParentIndexNumber??1,ep:item.IndexNumber??i+1,
      title:item.Name||tr('Épisode {x}',{x:i+1}),seconds:seconds(item),mins:Math.ceil(seconds(item)/60),
      seen:progress(item)||(item.UserData?.Played?1:0),lastPlayed:Date.parse(item.UserData?.LastPlayedDate)||0,
      line:item.Overview||'',seasonName:item.SeasonName||'',image:image(item)};
  }
  function image(item){
    return item.ImageTags?.Primary?'/server/Items/'+encodeURIComponent(item.Id)+'/Images/Primary?maxWidth=640&quality=90':'';
  }
  const face=p=>p.Id&&p.PrimaryImageTag?'/server/Items/'+encodeURIComponent(p.Id)+'/Images/Primary?maxWidth=400&quality=90&tag='+encodeURIComponent(p.PrimaryImageTag):'';
  if(typeof window==='undefined'){module.exports={episode,resume,place};return;}
  const server=window.KinoServer;
  const session=server.loadSession();
  const live=window.KinoLive={uid:session?.userId||'guest',ready:false,admin:false,place};
  const titles=[],rows=[];
  const byId=id=>titles.find(t=>t.id===id)||window.KinoOthers?.title(id);
  window.KinoData={titles,rows,byId,progressOf:t=>t?.progress||0};
  const account=()=>new URLSearchParams({userId:live.uid});
  async function items(type,fields){
    const all=[];
    for(;;){
      const params=account();
      for(const [k,v] of Object.entries({Recursive:true,IncludeItemTypes:type,Fields:fields,SortBy:'DateCreated',SortOrder:'Descending',StartIndex:all.length,Limit:200}))params.set(k,v);
      const page=await server.api('/Items?'+params);
      all.push(...page.Items);
      if(!page.Items.length||all.length>=page.TotalRecordCount||page.Items.length<200)return all;
    }
  }
  function title(item,eps){
    const series=item.Type==='Series';
    const episodes=EP.ordered(eps);
    const current=EP.upNext(episodes);
    const seasons=[...new Set(episodes.map(e=>e.season))];
    const media=item.MediaSources?.[0]?.MediaStreams||item.MediaStreams||[];
    const video=media.find(m=>m.Type==='Video');
    const F=window.KinoLibraryFacts,look=F.picture(video);
    const director=item.People?.find(p=>p.Type==='Director');
    const names=type=>[...new Set(media.filter(m=>m.Type===type).map(m=>m.DisplayTitle||m.Language||m.Codec))].join(', ');
    const facts={picture:look.text,sound:names(tr('Audio'))||tr('Non renseigné'),audio:'',subs:names('Subtitle')||tr('Aucun')};
    return {live:true,id:item.Id,title:item.Name,original:item.OriginalTitle||'',year:item.ProductionYear||'',kind:series?'serie':'film',
      by:director?.Name||'',byId:director?.Id||'',byImage:director?face(director):'',genres:item.Genres||[],line:item.Overview||'',
      credits:(item.People||[]).filter(p=>p.Type==='Actor').map(p=>[p.Name,p.Role||'',{id:p.Id,image:face(p)}]),
      imdbId:item.ProviderIds?.Imdb||'',tmdbId:item.ProviderIds?.Tmdb||'',cert:item.OfficialRating||'',
      added:Date.parse(item.DateCreated)||0,plays:item.UserData?.PlayCount||0,lastPlayed:Date.parse(item.UserData?.LastPlayedDate)||0,
      hdr:look.hdr,tech:[video?.DisplayTitle,names(tr('Audio'))].filter(Boolean),facts,
      poster:image(item),backdrop:item.BackdropImageTags?.length?'/server/Items/'+item.Id+'/Images/Backdrop/0?maxWidth=1920':'',
      seconds:seconds(item),mins:series?current?.mins||1:Math.ceil(seconds(item)/60),
      progress:series?0:resume(item,window.KinoStore.read("kino2.stop."+item.Id,()=>null)),played:!!item.UserData?.Played,favorite:!!item.UserData?.IsFavorite,
      versions:window.KinoVersions.toVersions(item).map(v=>({id:v.id,label:v.label,detail:v.details})),
      chapters:item.Chapters,episodeList:episodes,seasonNumbers:seasons,seasons:seasons.filter(Boolean).length||seasons.length,
      episodes:seasons.map(s=>episodes.filter(e=>e.season===s).length),
      at:place(episodes),
      palette:F.palette(F.average(item.ImageBlurHashes?.Primary?.[item.ImageTags?.Primary]),series),motif:series?'arch':'sun'};
  }
  /** The server's collections and what is in them. Without them the library still opens. */
  async function collections(){
    if(!window.KinoFeatures.on('sagas'))return [];
    try{
      const sets=await items('BoxSet','Overview'),out=[];
      for(let i=0;i<sets.length;i+=8)out.push(...await Promise.all(sets.slice(i,i+8).map(async s=>{
        const params=account();
        params.set('ParentId',s.Id);
        return {key:s.Id,title:s.Name,note:s.Overview||'',ids:(await server.api('/Items?'+params)).Items.map(x=>x.Id)};
      })));
      return out;
    }catch{return live.sagas||[];}
  }
  /** The category of each title kept in a library of its own (« Animés — Films »): item id → « Animés ». */
  async function categories(){
    const found=new Map();
    try{
      const views=(await server.api('/UserViews?'+account())).Items||[];
      await Promise.all(views.map(async view=>{
        const name=window.KinoLibraryFacts.categoryOf(view,views);
        if(!name)return;
        const params=account();
        for(const [k,v] of Object.entries({ParentId:view.Id,Recursive:true,IncludeItemTypes:'Movie,Series',EnableImages:false,EnableUserData:false}))params.set(k,v);
        for(const item of (await server.api('/Items?'+params)).Items||[])found.set(item.Id,name);
      }));
    }catch{/* the library opens without its categories */}
    return found;
  }
  /** The series whose episodes are there but which the library does not list: the same series in another folder. */
  async function twins(library,episodes){
    const shown=new Set(library.map(i=>i.Id)),ids=[...new Set(episodes.map(e=>e.SeriesId))].filter(id=>id&&!shown.has(id)),out=[];
    // One by one: asked together, the server would again keep one of each series.
    for(let i=0;i<ids.length;i+=8)out.push(...await Promise.all(ids.slice(i,i+8).map(id=>server.api('/Items/'+encodeURIComponent(id)+'?'+account()).catch(()=>null))));
    return out.filter(Boolean);
  }
  async function ratings(){
    if(!window.KinoRatings||!window.KinoFeatures.on('ratings'))return ()=>null;
    await window.KinoRatings.load();
    return window.KinoRatings.get;
  }
  /** A short message over the page, for what could not be saved. */
  live.say=text=>{
    document.querySelector('.live-message')?.remove();
    const p=document.createElement('p');
    p.className='live-message btn glass';
    p.setAttribute('role','alert');
    p.textContent=text;
    document.body.append(p);
    setTimeout(()=>p.remove(),6000);
  };
  live.load=async({identityOnly=false}={})=>{
    if(!session||session.url!==location.origin+'/server')throw Error('auth');
    const me=await server.api('/Users/Me');
    await window.KinoFeatures.load();
    window.KinoAccount.apply(me);
    if(identityOnly)return;
    window.KinoProfiles.all.splice(0,window.KinoProfiles.all.length,{id:me.Id,name:me.Name,letter:Array.from(me.Name)[0].toUpperCase(),colour:'#e9ae82',image:live.person?.image});
    const [library,episodes,sets,rate,category]=await Promise.all([items('Movie,Series','Overview,OriginalTitle,Genres,People,MediaSources,MediaStreams,ProviderIds,DateCreated,Path'),items('Episode','ParentIndexNumber,Overview,Path'),
      collections(),ratings(),categories(),live.list.load(),live.journal.load()]);
    const {episodes:grouped,home}=EP.gather(library,episodes,await twins(library,episodes));
    live.list.adopt(home);
    titles.splice(0,titles.length,...library.map(i=>title(i,(grouped.get(i.Id)||[]).map(episode))));
    for(const t of titles){t.rating=rate(t.imdbId);t.category=category.get(t.id)||'';}
    live.sagas=sets;
    rows.splice(0,rows.length,...window.KinoLibraryFacts.shelves(titles));
    live.ready=true;
    dispatchEvent(new Event('kino:profile'));
    live.journal.adopt();
  };
  addEventListener('storage',e=>{if(!e.key||e.key==='kino-server')location.reload();});
  addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
})();
