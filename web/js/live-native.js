// Kino inside its Android app (phones, tablets, TV): films play in the app's own player, the pages stay these ones.
// The app gives window.KinoNative; it answers through window.__kinoNativeEvent and asks window.KinoSpatial.back() on Back.
// API: window.KinoNativePlayer = { takes(opts), open(t, ep, opts, back), active(), leave(), control(command) }
(function(){
  'use strict';
  /** The simpler form to ask the server for after a failure; null: the page's own player takes over. */
  function fallback(type,profile){
    if(profile==='native-hls')return null;
    return type==='no-audio'&&profile==='native'?'native-aac':'native-hls';
  }
  /** What the app's player shows: a film, an episode, a copy the app keeps. */
  const takes=o=>!o.web&&!o.group&&!o.together?.length&&!o.trailer&&o.extra==null&&(!o.copy||o.copy.store==='app');

  const rgb=hex=>/^#[0-9a-f]{6}$/i.test(hex||'')?[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)):null;
  const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  const light=([r,g,b])=>(.2126*r+.7152*g+.0722*b)/255;
  /** The film's own colours for the app's controls: an accent light enough to read, a shade almost black. */
  function tint(palette=[]){
    let accent=rgb(palette[1])||[243,226,205];
    while(light(accent)<.56)accent=accent.map(v=>v+(255-v)*.12+.5);
    return {id:'kino2',accent:hex(accent.map(v=>Math.min(255,v))),shade:hex((rgb(palette[0])||[20,16,14]).map(v=>v*.1))};
  }
  const SHORT={0:tr('Auto'),10:'1080p',4:'720p',1.5:tr('Éco')};
  function payload({title,eyebrow,byline,palette,info,settings,at,limit,prefs,chapters,segments,previews,hasNext,hasPrev,mini,headers}){
    const local=info.mode==='local';
    const {qualities}=typeof window==='undefined'?require('./live-media.js'):window.KinoLiveMedia;
    const {ranges}=typeof window==='undefined'?require('./skips.js'):window.KinoSkips;
    const list=local?[]:qualities(info.sourceWidth,limit).map(q=>({mbit:q.index/1e6,short:SHORT[q.index/1e6],label:q.label}));
    const quality=list.find(q=>q.mbit*1e6===settings.maxBitrate)||list[0]||{mbit:0,short:tr('Auto')};
    const audio=info.audioTracks.find(a=>a.index===settings.audioIndex)||info.audioTracks[0];
    const sub=info.subtitleTracks.find(s=>s.index===settings.subtitleIndex);
    const named=t=>({index:t.index,label:t.label,lang:t.lang||''});
    return {url:info.url,mimeType:info.mimeType||'',title,subtitle:eyebrow,eyebrow,byline,theme:tint(palette),
      subtitleStyle:{color:prefs.look==='yellow'?'yellow':'white',edge:prefs.look==='shadow'?'shadow':'outline',bg:prefs.bg,size:prefs.size,font:prefs.font,position:prefs.position},
      startMs:Math.round(at*1000),expectAudio:info.audioTracks.length>0,
      audioLang:audio?.lang||'',selectedAudioIndex:audio?.index??-1,audioTracks:info.audioTracks.map(named),
      subLang:sub?.lang||'',selectedSubIndex:sub?.index??-1,subForced:/forc/i.test(sub?.label||''),subDisabled:!sub,
      allSubtitles:info.subtitleTracks.map(named),
      subtitles:info.subtitleTracks.filter(s=>s.isExternal&&s.vttUrl).map(s=>({...named(s),url:s.vttUrl,selected:s===sub})),
      chapters:chapters.map(c=>({name:c.name,startMs:Math.round(c.at*1000)})),
      skips:ranges(chapters,info.durationTicks/1e7||Infinity,!!hasNext,segments).map(r=>({kind:r.kind,label:r.label,startMs:Math.round(r.from*1000),endMs:Math.round(r.to*1000)})),
      previews:previews||null,
      qualities:list,selectedQualityMbit:quality.mbit,selectedQualityShort:quality.short,
      hasNext:!!hasNext,hasPrev:!!hasPrev,mini:!!mini,headers};
  }
  /** The list the app shows for « Diffuser ». An « info » line only explains. */
  function castChoices(kinos,chromecasts,google,other){
    const hint=label=>({kind:'info',id:'',name:'',label});
    return [
      ...(kinos.length?kinos.map(k=>({kind:'cast-plus',id:k.sessionId,name:k.name,label:k.name+' · '+tr('qualité d’origine')})):other?[]:[hint(tr('Ouvre Kino sur ta télé pour l’envoyer là-bas'))]),
      ...(chromecasts.length?chromecasts.map(c=>({kind:'cast-classic',id:c.id,name:c.name,label:c.name+' · Chromecast'})):google?[hint(tr('Aucun Chromecast trouvé sur ce Wi-Fi'))]:[])];
  }
  /**
   * What the Chromecast went through since the last word from it, perhaps with the phone asleep.
   * at, pos: the title it was on, and where; lengths: of every title sent; skipped: the viewer asked for the next one.
   * done: [title, where it stopped]; over: nothing plays there any more.
   */
  function castStep({at,pos,lengths,skipped},ev){
    const now=Math.min(Math.max(at,ev.index),lengths.length-1),done=[];
    for(let i=at;i<now;i++)done.push([i,skipped&&i===at?pos:lengths[i]]);
    const over=!['playing','paused'].includes(ev.state);
    const last=ev.state==='ended'?lengths[now]:Math.max(0,ev.positionMs/1000)||(now===at?pos:0);
    if(over)done.push([now,last]);
    return {done,at:now,pos:last,over};
  }
  /** What the Back button does now. locked: the sign-in pages, which have nothing behind them. */
  function backStep({saver,dialog,layer,route,pages,locked}){
    if(saver)return 'saver';
    if(dialog)return 'dialog';
    if(layer)return 'layer';
    if(locked||/^#?\/?$/.test(route||''))return 'leave';
    return pages>1?'page':'home';
  }
  if(typeof window==='undefined'){module.exports={fallback,takes,tint,payload,castChoices,castStep,backStep};return;}

  const app=window.KinoNative,html=document.documentElement;
  if(!app)return;
  html.classList.add('in-app');
  /** Asked by the app. False: nothing to close and nothing behind, the app may leave. */
  function back(){
    const dialogs=document.querySelectorAll('dialog[open]'),dialog=dialogs[dialogs.length-1];
    const layer=document.querySelector('#player:not([hidden], .is-corner), .ambiance:not([hidden])');
    const step=backStep({saver:document.querySelector('#saver:not([hidden])'),dialog,layer,route:location.hash,pages:history.length,
      locked:html.classList.contains('account-only')});
    if(step==='saver')window.KinoSaver.hide();
    if(step==='dialog'&&dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
    if(step==='saver'||step==='dialog')return true;
    // Panels, menus and the page's player already answer to Escape.
    const free=(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    if(!free||step==='layer')return true;
    if(step==='page')history.back();
    if(step==='home')location.hash='#/';
    return step!=='leave';
  }
  window.KinoSpatial={back};

  const live=window.KinoLive;
  if(!live||!app.isNativePlayerAvailable?.())return;
  const PB=window.KinoPlayback,M=window.KinoLiveMedia,plus=window.KinoCastPlus;
  const {esc}=window.KinoArt;
  const ignore=()=>{};
  let session=null,seq=0;
  const front=()=>html.classList.toggle('player-open',!!session&&!session.mini);   // the page behind rests

  async function open(t,ep,opts,back){
    const id=++seq,item=ep||t,copy=opts.copy;
    // Asked again for what plays in the corner: it comes back full size where it was.
    if(session?.mini&&!opts.corner&&!opts.restart&&opts.startAt==null&&session.item.id===item.id)opts={...opts,startAt:session.pos};
    let stream;
    try{stream=copy?await window.KinoCopies.local(copy):await M.prepare(t,ep,opts.restart,{...opts,profile:opts.profile||'native'});}
    catch(e){
      if(id!==seq)return;
      live.say(e?.far||tr('Ce titre est indisponible. Réessaie dans un instant.'));
      if(session){home();app.stop();}
      return;
    }
    const {info}=stream;
    if(id!==seq){M.stop(info);return;}
    if(session)finish();
    const settings=copy?{subtitleIndex:stream.preferred}:{...M.options(t),...stream.tracks};
    settings.audioIndex??=(info.audioTracks.find(a=>a.isDefault)||info.audioTracks[0])?.index;
    settings.subtitleIndex??=-1;
    const S=window.KinoSeries,queue=opts.queue;
    let after=null,before=null;
    if(copy)after=window.KinoCopies.next(copy);
    else if(queue){after=queue.list[queue.at+1]||null;before=queue.list[queue.at-1]||null;}
    else if(ep){after=S.next(t,ep.season,ep.ep);before=S.previous(t,ep.season,ep.ep);}
    const at=opts.startAt??stream.pos;
    session={t,ep,item,info,settings,opts,back,after,before,copy,profile:opts.profile||'native',pos:at,dur:info.durationTicks/1e7||item.seconds||0,mini:!!opts.corner,started:false};
    const token=window.KinoServer.current()?.token;
    app.play(JSON.stringify(payload({
      title:ep?ep.title:t.title,eyebrow:ep?t.title+' · '+(ep.season?'S'+ep.season+' ·'+tr(' É')+ep.ep:tr('Bonus {ep}',{ep:ep.ep}))+(queue?' · '+tr('Lecture aléatoire'):''):copy?t.by:String(t.year||''),
      byline:!ep&&!copy&&t.by?tr('Un film de {by}',{by:t.by}):'',palette:t.palette,info,settings,at,limit:PB.allowedWidth(),prefs:window.KinoPrefs.read(),
      chapters:stream.chapters,segments:stream.segments,previews:stream.previews,hasNext:after,hasPrev:before,mini:opts.corner,
      headers:token&&!copy?{Authorization:PB.authHeader(token)}:{}})));
    front();
  }
  /** The film stops here: the server, the copy and the journal know where. Resolves once the server does. */
  function finish(ended=false){
    const s=session;
    if(!s)return Promise.resolve();
    session=null;
    front();
    const pos=ended?s.dur||s.pos:s.pos;
    if(s.copy){window.KinoDownloads.savePosition(s.item.id,ended?0:pos);return Promise.resolve();}
    const done=s.started?PB.reportStopped(s.info,PB.secondsToTicks(pos)).catch(ignore):Promise.resolve();
    M.stop(s.info);
    if(s.started&&!s.ep){
      if(!s.t.other)window.KinoStore.write('kino2.stop.'+s.t.id,{pos,until:Date.now()+86400000});
      if(s.dur&&pos/s.dur>=.9)live.journal.watched(s.t);
    }
    return done;
  }
  /** Back to the page: what was seen shows there, unless the viewer is already reading further down. */
  function home(ended){
    const {mini,back,copy}=session;
    finish(ended).then(()=>copy?null:live.load()).then(()=>{
      if(!copy&&!session&&!(mini&&scrollY>0))dispatchEvent(new Event('kino:refreshed'));
    }).catch(ignore);
    if(!mini&&back?.isConnected)back.focus({preventScroll:true});
  }
  function leave(){
    if(!session)return;
    finish();
    app.stop();
  }
  const place=s=>s.ep?{season:s.ep.season,ep:s.ep.ep}:{};
  /** The same title again from the same place, after a choice made in the app or a failure. */
  function again(change){
    const s=session;
    const opts={...s.opts,...place(s),restart:false,startAt:s.pos,corner:s.mini,profile:s.profile,audioIndex:s.settings.audioIndex,subtitleIndex:s.settings.subtitleIndex,...change};
    if(opts.web){leave();window.KinoPlayer.open(s.t.id,{...opts,back:s.back,profile:undefined,random:false});return;}
    open(s.t,s.ep,opts,s.back);
  }
  function jump(by){
    const s=session,to=by>0?s.after:s.before;
    if(!to)return false;
    const common={back:s.back,corner:s.mini};
    if(s.copy)window.KinoPlayer.open(to.filmId,{...common,copy:to});
    else window.KinoPlayer.open(s.t.id,{...common,season:to[0],ep:to[1],restart:true,queue:s.opts.queue&&{...s.opts.queue,at:s.opts.queue.at+by}});
    return true;
  }
  function failed(type){
    const s=session;
    if(s.copy){
      finish();
      app.stop();
      window.KinoDownloads.markBroken(s.item.id,tr('Cette copie ne se lit pas. Retire-la, puis télécharge-la à nouveau.'));
      location.hash='#/telecharges';
      return;
    }
    const profile=fallback(type,s.profile);
    again(profile?{profile}:{web:true});
  }
  async function screens(){
    const allowed=window.KinoSharing.flags().cast;
    const other=session?.t.other;   // a television asks our own server for its films
    const kinos=allowed&&!other?await plus.listTargets():[];
    let chromecasts=[];
    try{chromecasts=JSON.parse(app.getCastDevices?.()||'[]');}catch{/* none */}
    if(session)app.showCastChoices(JSON.stringify(allowed?castChoices(kinos,chromecasts,app.isClassicCastAvailable?.(),other):
      [{kind:'info',id:'',name:'',label:tr('La diffusion n’est pas permise sur ce profil')}]));
  }
  /** The film goes on on another screen; a small bar over the pages stays its remote control. */
  async function send(kind,id,name){
    const s=session,{audioIndex,subtitleIndex}=s.settings,startTicks=PB.secondsToTicks(s.pos);
    const title=s.ep?s.t.title+' · '+s.ep.title:s.t.title;
    home();
    app.stop();
    try{
      if(kind==='cast-plus'){
        await plus.sendPlay(id,{itemId:s.item.id,startTicks,audioIndex,subtitleIndex});
        remote(name,title,command=>plus.sendCommand(id,{pause:tr('Pause'),play:'Unpause',stop:'Stop'}[command]));
      }else{
        const info=await PB.getPlaybackInfo(s.item.id,{...M.options(s.t),audioIndex,subtitleIndex,startTicks,profile:'cast'});
        const list=[{t:s.t,ep:s.ep,info,title},...(app.castsQueue?.()&&!s.copy&&!s.t.other&&s.ep&&window.KinoPrefs.read().autoNext?await following(s):[])];
        const media=x=>({url:x.info.url,mimeType:x.info.mimeType||'video/mp4',title:x.title,subtitle:'',image:x.t.poster||''});
        endCast();
        const run=Date.now();
        app.startClassicCast(JSON.stringify({...media(list[0]),routeId:id,startMs:Math.round(s.pos*1000),run,next:list.slice(1).map(media)}));
        const bar=remote(name,title,async command=>{
          if(command==='stop')endCast();
          if(command==='next'&&cast)cast.skipped=true;
          app.controlClassicCast(command);
        },list.length>1);
        if(app.castsQueue?.())cast={run,list,at:0,pos:s.pos,started:false,skipped:false,bar};
      }
    }catch{live.say(tr('Cet écran ne répond pas. Vérifie sa connexion.'));}
  }
  const QUEUED=20,TOGETHER=5;
  /** The episodes after this one, ready for the Chromecast to play by itself. It stops at the first one that is not. */
  async function following(s){
    const S=window.KinoSeries,places=[];
    if(s.opts.queue)places.push(...s.opts.queue.list.slice(s.opts.queue.at+1,s.opts.queue.at+1+QUEUED));
    else for(let to=s.after;to&&places.length<QUEUED;to=S.next(s.t,to[0],to[1]))places.push(to);
    const out=[];
    for(let i=0;i<places.length;i+=TOGETHER){
      const got=await Promise.all(places.slice(i,i+TOGETHER).map(async([season,n])=>{
        const ep=S.episode(s.t,season,n);
        const {info,tracks}=await M.prepare(s.t,ep,true,{profile:'cast'});
        const chosen=tracks.subtitleIndex>=0?await PB.getPlaybackInfo(ep.id,{...M.options(s.t),...tracks,startTicks:0,profile:'cast'}):info;
        return {t:s.t,ep,info:chosen,title:s.t.title+' · '+ep.title};
      }).map(p=>p.catch(()=>null)));
      const bad=got.indexOf(null);
      out.push(...(bad<0?got:got.slice(0,bad)));
      if(bad>=0)break;
    }
    return out;
  }
  let cast=null;   // what plays on the Chromecast: the titles sent, the one it is on, where
  const castEnd=(x,pos)=>PB.reportStopped(x.info,PB.secondsToTicks(pos)).catch(ignore);
  /** The film leaves the Chromecast: the server knows where, and the pages show it. */
  function endCast(done=cast?.started?[[cast.at,cast.pos]]:[]){
    if(!cast)return;
    const {list,bar}=cast;
    cast=null;
    bar.remove();
    Promise.all(done.map(([i,pos])=>castEnd(list[i],pos))).then(()=>live.load()).then(()=>{
      if(!session&&!(scrollY>0))dispatchEvent(new Event('kino:refreshed'));
    }).catch(ignore);
  }
  function onCast(ev){
    const c=cast;
    if(!c||ev.run!==c.run)return;
    const step=castStep({at:c.at,pos:c.pos,skipped:c.skipped,lengths:c.list.map(x=>x.info.durationTicks/1e7||(x.ep||x.t).seconds||0)},ev);
    if(ev.state==='error')live.say(tr('Cet écran ne répond pas. Vérifie sa connexion.'));
    if(step.over){endCast(step.done);return;}
    for(const [i,pos] of step.done)castEnd(c.list[i],pos);
    const at=PB.secondsToTicks(step.pos),{info,title}=c.list[step.at];
    if(!c.started||step.at!==c.at){
      PB.reportStart(info,at).catch(ignore);
      c.bar.querySelector('b').textContent=title;
      c.bar.querySelector('[data-next]')?.toggleAttribute('hidden',step.at===c.list.length-1);
    }else PB.reportProgress(info,{positionTicks:at,isPaused:ev.state==='paused'}).catch(ignore);
    Object.assign(c,{at:step.at,pos:step.pos,started:true,skipped:c.skipped&&step.at===c.at});
    c.bar.paused(ev.state==='paused');
  }
  function remote(name,title,command,next){
    document.querySelector('.screen-remote')?.remove();
    const bar=document.createElement('section');
    bar.className='screen-remote glass';
    bar.setAttribute('aria-label',tr('Télécommande'));
    bar.innerHTML='<p><small>'+tr('Sur {name}',{name:esc(name)})+'</small><b>'+esc(title)+'</b></p><button type="button" class="btn glass" data-focus data-toggle>'+tr('Pause')+'</button>'+(next?'<button type="button" class="btn glass" data-focus data-next aria-label="'+tr('Épisode suivant')+'">'+tr('Suivant')+'</button>':'')+'<button type="button" class="btn glass" data-focus data-stop>'+tr('Arrêter')+'</button>';
    let paused=false;
    const toggle=bar.querySelector('[data-toggle]');
    const failed=()=>live.say(tr('Cet écran ne répond pas. Vérifie sa connexion.'));
    bar.paused=on=>{paused=on;toggle.textContent=paused?tr('Reprendre'):tr('Pause');};
    toggle.onclick=()=>command(paused?'play':'pause').then(()=>bar.paused(!paused)).catch(failed);
    if(next)bar.querySelector('[data-next]').onclick=()=>command('next').catch(failed);
    bar.querySelector('[data-stop]').onclick=()=>{bar.remove();command('stop').catch(failed);};
    document.body.append(bar);
    return bar;
  }

  window.__kinoNativeEvent=ev=>{
    if(ev?.type==='cast'){onCast(ev);return;}
    const s=session;
    if(!s||!ev)return;
    s.mini=!!ev.mini;
    s.pos=Math.max(0,(Number(ev.positionMs)||0)/1000)||(s.started?0:s.pos);
    s.dur=(Number(ev.durationMs)||0)/1000||s.dur;
    front();
    const positionTicks=PB.secondsToTicks(s.pos);
    switch(ev.type){
      case 'start':
        if(s.started)return;
        s.started=true;
        if(!s.copy)PB.reportStart(s.info,positionTicks).catch(ignore);
        break;
      case 'progress':case 'pause':case 'playing':
        if(s.copy)window.KinoDownloads.savePosition(s.item.id,s.pos);
        else if(s.started)PB.reportProgress(s.info,{positionTicks,isPaused:!!ev.paused,audioIndex:s.settings.audioIndex,subtitleIndex:s.settings.subtitleIndex}).catch(ignore);
        break;
      case 'error':case 'no-audio':failed(ev.type);break;
      case 'switch-tracks':{
        const audioIndex=ev.audioIndex>=0?ev.audioIndex:s.settings.audioIndex,subtitleIndex=Number.isInteger(ev.subIndex)?ev.subIndex:-1;
        if(!s.copy)M.save(s.t,{...s.settings,audioIndex,subtitleIndex});
        again({audioIndex,subtitleIndex});
        break;
      }
      case 'switch-quality':
        M.save(s.t,{...s.settings,maxBitrate:Number(ev.qualityMbit)*1e6||undefined});
        again();
        break;
      case 'subtitle-pos':if(ev.position)window.KinoPrefs.set({position:ev.position});break;
      case 'next':jump(1);break;
      case 'prev':jump(-1);break;
      case 'ended':
        s.pos=s.dur||s.pos;
        if(!(window.KinoPrefs.read().autoNext&&jump(1)))home(true);
        break;
      case 'open-cast':screens();break;
      case 'cast-plus':case 'cast-classic':if(ev.id)send(ev.type,String(ev.id),String(ev.name||tr('l’autre écran')));break;
      case 'closed':seq++;home();break;
    }
  };
  /** A command from another Kino (Cast+). True when the app's player took it. */
  function control({command,seekTicks}){
    if(!session)return false;
    app.controlPlayer(command,Math.round((seekTicks||0)/1e4));
    return true;
  }
  window.KinoNativePlayer={takes,open,active:()=>!!session,leave,control};
})();
