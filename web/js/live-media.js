// Transport for the mockup's player. No second player shell.
(function(){
  'use strict';
  function chapters(list){
    const K=typeof window==='undefined'?require('./skips.js'):window.KinoSkips;
    return list.map((c,i)=>{
      const kind=K.kind(c.name);
      return {n:i+1,name:K.label(c.name)||tr('Chapitre {x}',{x:i+1}),at:c.startTicks/1e7,...(kind?{kind}:{})};
    });
  }
  async function change(settings,field,value,request){
    const next={...settings,[field]:value};
    const result=await request(next);
    settings[field]=value;
    return result;
  }
  const RETRIES=3,RETRY_MS=5000;
  const NAMES=[[3000,'4K',2160],[1800,'1080p',1080],[1200,'720p',720],[1,'SD',480]];
  /** The choices of the quality menu: only what is below the file's own picture, or the owner's limit. */
  function qualities(width,limit=0){
    const seen=limit&&(!width||width>limit)?limit:width;
    const [,name,height]=NAMES.find(([min])=>seen>=min)||[0,'',Infinity];
    return [{index:0,label:tr('Automatique')+(name?' · '+name:'')},
      {index:10000000,label:tr('Haute')+' · 1080p',height:1080},{index:4000000,label:tr('Moyenne')+' · 720p',height:720},
      {index:1500000,label:tr('Économie')+' · '+tr('petit écran'),height:0}].filter(q=>!q.index||q.height<height);
  }
  /** What a playback error calls for. code: the browser's MediaError code. */
  function problem({code,tries,reachable,local}){
    if(local)return 'copy';
    if(code!==2&&reachable)return 'unreadable';
    return tries<RETRIES?'retry':'lost';
  }
  if(typeof window==='undefined'){module.exports={chapters,change,qualities,problem};return;}
  const PB=window.KinoPlayback;
  const {esc}=window.KinoArt;
  const ignore=()=>{};
  const key=t=>'kino2.tracks.'+t.id;
  const prefs=t=>window.KinoStore.read(key(t),()=>({}));
  function options(t){
    const v=window.KinoStore.read('kino2.version',()=>({}))[t.id]||0;
    return {...prefs(t),mediaSourceId:t.versions?.[v]?.id};
  }
  const save=(t,s)=>window.KinoStore.write(key(t),{audioIndex:s.audioIndex,subtitleIndex:s.subtitleIndex,maxBitrate:s.maxBitrate});
  async function prepare(t,ep,restart,opts={}){
    const pos=ep?ep.seen:t.progress;
    const at=opts.startAt??(restart||pos>=1?0:pos*(ep||t).seconds);
    const tracks={};
    for(const k of ['audioIndex','subtitleIndex'])if(Number.isInteger(opts[k]))tracks[k]=opts[k];
    const ask=()=>PB.getPlaybackInfo(ep?.id||t.id,{...options(t),...tracks,startTicks:PB.secondsToTicks(at),profile:opts.profile});
    let info=await ask();
    // The profile's own choice of sound and subtitles, unless this title already has one.
    const own={...options(t),...tracks};
    // The app also shows the text subtitles inside the file, which have no address of their own.
    const subs=opts.profile?info.subtitleTracks.map(s=>s.needsBurnIn?s:{...s,vttUrl:s.vttUrl||'inside'}):info.subtitleTracks;
    const wish=window.KinoPrefs.pickTracks(window.KinoPrefs.read(),info.audioTracks,subs);
    if(own.audioIndex==null&&own.subtitleIndex==null){
      tracks.subtitleIndex=wish.subtitleIndex;
      const main=(info.audioTracks.find(a=>a.isDefault)||info.audioTracks[0])?.index;
      if(wish.audioIndex!=null&&wish.audioIndex!==main){
        tracks.audioIndex=wish.audioIndex;
        info=await ask();
      }
    }
    const previews=window.KinoPreviews.of(info.trickplay,info.mediaSourceId,width=>PB.absoluteUrl(
      '/Videos/'+encodeURIComponent(info.itemId)+'/Trickplay/'+width+'/0.jpg?mediaSourceId='+encodeURIComponent(info.mediaSourceId)));
    return {info,tracks,pos:at,chapters:chapters(info.chapters),previews,segments:info.segments};
  }
  function stop(info){
    info?.revoke?.();
    if(info?.far){window.KinoFar.release(info);return;}
    if(info?.isHls||info?.mode==='transcode') PB.stopTranscode(info.playSessionId).catch(ignore);
  }
  function mount(root,state,wake,render){
    const video=root.querySelector('video');
    const sheet=root.querySelector('.sheet');
    const subtitle=root.querySelector('.subtitle');
    const status=root.querySelector('.stream-status');
    const {t,ep}=state;
    const item=ep||t;
    let info=state.stream.info,started=false,closed=false,hls,track,offset=0,serial=0,lastSub=-1,tries=0,retry=0,lastPos=state.pos,wanted=true;
    const local=info.mode==='local',sync=state.sync;
    const settings=local?{subtitleIndex:state.stream.preferred}:Object.assign(options(t),state.stream.tracks);
    const cast=state.send?window.KinoScreens.mount(root,state,video,settings,()=>info,wake):null;
    const saved=()=>!local&&save(t,settings);
    const place=()=>cast?.position()??(video.error?lastPos:video.currentTime);   // a broken stream may be back at zero
    const ticks=()=>PB.secondsToTicks(place());
    const report=()=>{
      if(local){if(started)(window.KinoCopyStore||window.KinoDownloads).savePosition(item.id,video.currentTime);return;}
      const away=cast?.position()!=null;
      if(started&&(away||!cast?.active()))PB.reportProgress(info,{positionTicks:ticks(),isPaused:away?!state.playing:video.paused,audioIndex:settings.audioIndex,subtitleIndex:settings.subtitleIndex}).catch(ignore);
    };
    const finish=()=>{
      const pending=started&&!local?PB.reportStopped(info,ticks()).catch(ignore):Promise.resolve();
      started=false;
      stop(info);
      hls?.destroy();
      hls=null;
      return pending;
    };
    const SAID={
      copy:[tr('Cette copie ne peut plus être lue. Retire-la de tes téléchargements, puis télécharge-la à nouveau.')],
      unreadable:[tr('Cet appareil n’arrive pas à lire ce fichier. Une autre qualité peut marcher.'),'sheet',tr('Choisir une qualité')],
      lost:[t.other?tr('L’autre Kino ne répond plus.'):tr('La connexion au serveur est perdue.'),'retry',tr('Réessayer')],
      gone:[tr('Ce titre n’est plus partagé.')],
      auth:[tr('Ta session a expiré. Reconnecte-toi, puis relance la lecture.')]
    };
    function tell(kind){
      if(closed)return;
      window.KinoPlayer.expand();
      const [text,act,label]=SAID[kind];
      status.textContent=text;
      if(act&&!(sync&&act==='retry'))status.insertAdjacentHTML('beforeend','<button type="button" class="btn glass" data-focus data-p="'+act+'">'+label+'</button>');
      status.querySelector('button')?.focus({preventScroll:true});
      wake();
    }
    /** Something stopped the film: a lost connection is tried again from the same place, the rest is explained. */
    async function fail(code){
      if(closed||retry)return;
      const id=serial;
      const reachable=!local&&await fetch('/server/System/Ping',{cache:'no-store'}).then(r=>r.ok,()=>false);
      const gone=reachable&&info.far&&await window.KinoFar.gone(info);
      if(closed||retry||id!==serial)return;
      if(gone){tell('gone');return;}
      const kind=problem({code,tries:sync?RETRIES:tries,reachable,local});
      if(kind!=='retry'){tell(kind);return;}
      status.textContent=tr('Connexion perdue. Nouvel essai…');
      retry=setTimeout(reload,tries++?RETRY_MS:800);
    }
    async function reload(){
      retry=0;
      if(closed)return;
      const id=++serial;
      try{
        const next=await PB.getPlaybackInfo(item.id,{...settings,startTicks:PB.secondsToTicks(lastPos)});
        if(closed||id!==serial){stop(next);return;}
        finish();
        info=next;
        await attach(lastPos,wanted);
      }catch(e){if(id===serial)e?.kind==='auth'?tell('auth'):fail(2);}
    }
    const play=()=>video.play().catch(e=>{if(e.name!=='AbortError'&&!closed){status.textContent=tr('Appuie sur Lecture pour démarrer.');wake();}});
    const showSubs=()=>{
      track?.remove();
      track=null;
      subtitle.textContent='';
      const chosen=info.subtitleTracks.find(s=>s.index===settings.subtitleIndex);
      if(!chosen?.vttUrl)return;
      const el=document.createElement('track');
      track=el;
      el.kind='subtitles';
      el.src=chosen.vttUrl;
      el.onerror=()=>{if(track===el)status.textContent=tr('Cette piste de sous-titres est indisponible.');};
      el.onload=()=>{
        if(el!==track)return;
        for(const c of Array.from(el.track.cues||[])){
          c.startTime=Math.max(0,c.startTime+offset); c.endTime=Math.max(0,c.endTime+offset);
        }
      };
      el.oncuechange=()=>{
        if(track!==el)return;
        subtitle.textContent=Array.from(el.track.activeCues||[]).map(c=>c.getCueAsHTML().textContent).join('\n');
      };
      video.appendChild(el);
      el.track.mode='hidden';
    };
    const group=(title,field,list,selected)=>`<div><p class="ambiance-title">${title}</p><div class="sheet-list" data-field="${field}">${list.map(o=>`<button data-focus data-choice="${o.index}" aria-pressed="${selected===o.index}">${esc(o.label)}</button>`).join('')}</div></div>`;
    function paint(){
      const audio=info.audioTracks;
      const sub=info.subtitleTracks;
      sheet.innerHTML=group(tr('Audio'),'audioIndex',audio,settings.audioIndex)+
        group(tr('Sous-titres'),'subtitleIndex',[{index:-1,label:tr('Aucun')},...sub],settings.subtitleIndex)+
        (local||sync?'':group(tr('Qualité'),'maxBitrate',qualities(info.sourceWidth,PB.allowedWidth()),settings.maxBitrate||0))+
        (settings.subtitleIndex>=0?group(tr('Décalage')+' · '+offset+' s','offset',[{index:-1,label:'− 0,5 s'},{index:0,label:tr('Réinitialiser')},{index:1,label:'+ 0,5 s'}],null)+
        group(tr('Position'),'lift',[{index:0,label:tr('En bas')},{index:1,label:tr('Plus haut')},{index:2,label:tr('Très haut')}],Number(subtitle.dataset.lift||0)):'');
    }
    async function attach(at,autoplay){
      const id=serial;
      const source=info;
      video.onloadedmetadata=()=>{
        if(id!==serial)return;
        if(at>0)video.currentTime=at;
        showSubs();
        if(sync){
          status.textContent='';
          sync.loaded({
            position:()=>video.currentTime,isPaused:()=>video.paused,
            seek:at=>{video.currentTime=at;},play:()=>video.play(),pause:()=>video.pause(),
            close:()=>window.KinoPlayer.close(),announce:text=>{status.textContent=text;wake();},
            setBadge:text=>{root.querySelector('.sync-state').textContent=text;}
          });
        }else if(autoplay)play();
      };
      if(PB.needsHlsLibrary(source,video)){
        const Hls=await PB.loadHlsLibrary();
        if(closed||serial!==id)return;
        hls=new Hls();
        let repaired=false;
        hls.on(Hls.Events.ERROR,(_,data)=>{
          if(!data.fatal||id!==serial)return;
          if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&!repaired){repaired=true;hls.recoverMediaError();return;}
          fail(data.type===Hls.ErrorTypes.NETWORK_ERROR?2:3);
        });
        hls.loadSource(source.url);
        hls.attachMedia(video);
      }else video.src=source.url;
    }
    sheet.onclick=async e=>{
      const b=e.target.closest('[data-choice]');
      if(!b||sheet.inert)return;
      const field=b.parentElement.dataset.field;
      if(local&&field==='audioIndex')return;
      const index=Number(b.dataset.choice);
      const old=info.subtitleTracks.find(s=>s.index===settings.subtitleIndex);
      if(field==='offset'){offset=index?offset+index*.5:0;showSubs();}
      else if(field==='lift'){subtitle.dataset.lift=index;window.KinoPrefs.set({position:window.KinoPrefs.LIFT[index]});}
      else{
        const value=field==='maxBitrate' && !index ? undefined : index;
        const sub=info.subtitleTracks.find(s=>s.index===index);
        if(field==='subtitleIndex'&&!old?.needsBurnIn&&(index<0||sub?.vttUrl)){
          settings[field]=index;
          showSubs();
          saved();
        }
        else{
          const at=lastPos,autoplay=wanted;
          const id=++serial;
          clearTimeout(retry);retry=0;tries=0;
          sheet.inert=true;
          video.pause();
          try{
            const replacement=await change(settings,field,value,draft=>
              PB.getPlaybackInfo(item.id,{...draft,startTicks:PB.secondsToTicks(at)}));
            if(closed||serial!==id){stop(replacement);return;}
            finish();
            info=replacement;
            await attach(at,autoplay);
            if(!closed&&serial===id)saved();
          }catch{
            if(!closed){
              if(autoplay && video.paused)play();
              status.textContent=tr('Ce réglage est indisponible. Essaie une autre option.');
              wake();
            }
          }
          finally{sheet.inert=false;}
        }
      }
      paint();
      sheet.querySelector('[data-field="'+field+'"] [data-choice="'+index+'"]')?.focus({preventScroll:true});
    };
    video.onerror=()=>{if(!hls&&video.getAttribute('src'))fail(video.error?.code);};
    video.ontimeupdate=()=>{if(video.readyState>1){lastPos=video.currentTime;tries=0;}};
    video.onplaying=()=>{
      if(!started){started=true;if(!local)PB.reportStart(info,ticks()).catch(ignore);}
      status.textContent='';
      wake();
    };
    video.onpause=()=>{if(!video.error&&!retry)wanted=false;report();wake();};
    video.onplay=()=>{wanted=true;};
    video.onseeked=report;
    video.oncanplay=()=>{sync?.buffering(false);if(status.textContent===tr('Chargement…'))status.textContent='';};
    video.onwaiting=()=>{sync?.buffering(true);if(!retry)status.textContent=tr('Chargement…');};
    settings.audioIndex??=(info.audioTracks.find(a=>a.isDefault)||info.audioTracks[0])?.index;
    settings.subtitleIndex??=-1;
    paint();
    if(cast?.active()){started=true;PB.reportStart(info,ticks()).catch(ignore);}   // goes on on the Chromecast
    attach(state.pos,!sync&&!cast?.active()).catch(()=>fail(2));
    const timer=setInterval(report,10000);
    /** next: the following episode comes right after, on the same screen. */
    function close({next}={}){
      if(closed)return;
      closed=true;serial++;
      clearInterval(timer);clearTimeout(retry);
      removeEventListener('pagehide',close);
      cast?.close(next);
      sync?.closed();
      if(local)report();
      if(started && !ep&&!local&&!t.other)window.KinoStore.write('kino2.stop.'+t.id,{pos:place(),until:Date.now()+86400000});
      // Watched to its end (nine tenths, credits aside): it goes in the journal by itself.
      if(started&&!ep&&!local&&video.duration&&video.currentTime/video.duration>=.9)window.KinoLive.journal.watched(t);
      const pending=finish();
      video.pause();
      video.removeAttribute('src');video.load();
      return pending;
    }
    addEventListener('pagehide',close);
    /** C: subtitles off, or back to the last track (else the first one that can be shown). */
    function subtitles(){
      const on=settings.subtitleIndex>=0;
      const old=info.subtitleTracks.find(s=>s.index===settings.subtitleIndex);
      if(on&&old?.needsBurnIn){sheet.querySelector('[data-field=subtitleIndex] [data-choice="-1"]')?.click();return tr('Sans sous-titres');}
      const pick=on?null:info.subtitleTracks.find(s=>s.index===lastSub&&s.vttUrl)||info.subtitleTracks.find(s=>s.vttUrl);
      if(!on&&!pick)return tr('Aucun sous-titre');
      if(on)lastSub=settings.subtitleIndex;
      settings.subtitleIndex=on?-1:pick.index;
      showSubs();paint();saved();
      return on?tr('Sans sous-titres'):/^(Sous-titres|Subtitles)/.test(pick.label)?pick.label:tr('Sous-titres : {label}',{label:pick.label});
    }
    /** G and H: the subtitles come earlier or later. */
    function shift(by){
      if(!(settings.subtitleIndex>=0))return tr('Aucun sous-titre');
      offset+=by;
      showSubs();paint();
      return tr('Sous-titres {x}{x2} s',{x:offset>0?'+':'',x2:String(offset).replace('.',tr(','))});
    }
    return {video,close,subtitles,shift,retry(){tries=0;wanted=true;reload();},casting:()=>!!cast?.active(),chromecast:()=>cast?.position()!=null,canShrink:()=>!sync,remote:now=>cast?.tick(now),
      toggle:()=>sync?sync.request(video.paused?'play':'pause'):cast?.active()?cast.toggle():video.paused?play():video.pause(),
      seek:pos=>{if(sync)return sync.request("seek",pos);if(cast?.active())return cast.seek(pos);if(video.readyState)video.currentTime=pos;render();}};
  }
  window.KinoLiveMedia={mount,prepare,chapters,stop,options,save,qualities};
})();
