// The existing player remains the remote. Jellyfin sessions and browser pickers only.
(function(){
  'use strict';
  if(!window.KinoLive)return;
  const plus=window.KinoCastPlus,classic=window.KinoGoogle;
  const {esc}=window.KinoArt;
  const {flags,resolve}=window.KinoSharing;
  let binding,carry=null;   // carry: the series whose next episode goes on on the same Chromecast
  function mount(root,state,video,settings,currentInfo,wake){
    let target=null,remote=null,devices=[],closed=false,seq=0,timer;
    const sheet=root.querySelector('.cast-sheet'),button=root.querySelector('[data-p=cast]');
    const note=root.querySelector('.cast-notice');
    const on=root.querySelector('.cast-on');
    function message(text){
      if(closed)return;
      note.textContent=text;note.classList.add('is-on');
      clearTimeout(timer);timer=setTimeout(()=>note.classList.remove('is-on'),4000);
    }
    const fail=()=>message(tr('Cet écran ne répond pas. Vérifie sa connexion.'));
    const command=(name,pos)=>plus.sendCommand(target.sessionId,name,Math.round((pos||0)*1e7));
    function paint(){
      root.classList.toggle('is-casting',!!target);
      button?.classList.toggle('is-on',!!target);
      on.hidden=!target;
      if(target)on.querySelector('.cast-name').textContent=target.name;
      for(const b of root.querySelectorAll('[data-p=sheet],[data-p=pip]'))b.hidden=!!target;
      for(const b of root.querySelectorAll('[data-p=next],[data-p=prev]'))b.hidden=!!target&&!remote;
      wake();
    }
    function here(stop=true){
      if(!target)return;
      const pos=!remote||remote.ended?state.pos:remote.currentTime;
      if(remote)remote.release({stop});
      else if(stop)command('Stop').catch(fail);
      target=null;remote=null;
      video.currentTime=pos;   // the server is told where the other screen was
      if(!closed){
        if(state.playing)video.play().catch(fail);
        paint();
      }
    }
    function tick(now){
      if(!target)return false;
      if(remote){
        state.pos=remote.ended?state.dur:remote.currentTime||0;
        state.playing=!remote.paused;
      }else if(state.playing)state.pos=Math.min(state.dur,state.pos+(now-state.last)/1000);
      if(state.pos>=state.dur)state.playing=false;
      return true;
    }
    const unwatch=classic.onChange(s=>{if(remote&&s!=='connected')here(false);});
    function hide(){
      seq++;sheet.hidden=true;button?.setAttribute('aria-expanded','false');
      button?.focus({preventScroll:true});
    }
    async function toggle(force){
      if(force===false||!sheet.hidden){hide();return;}
      if(!flags().cast||!button)return;
      const id=++seq;
      sheet.hidden=false;button.setAttribute('aria-expanded','true');
      sheet.innerHTML='<p class="cast-search">'+tr('Recherche des écrans…')+'</p>';
      classic.init();
      const other=state.t.other;   // a television asks our own server for its films
      devices=other?[]:await plus.listTargets();
      if(id!==seq||closed)return;
      const row=(id,label,hint)=>'<button type="button" class="cast-device" data-focus data-cast="'+id+'"><span class="cast-text"><b>'+esc(label)+'</b><span>'+esc(hint)+'</span></span></button>';
      const google=classic.secureSetup()&&!['unsupported','insecure'].includes(classic.state());
      const air=classic.airplaySupported()&&typeof video.webkitShowPlaybackTargetPicker==='function';
      sheet.innerHTML='<p class="ambiance-title">'+tr('Diffuser sur un écran')+'</p><div class="cast-list">'+(target?row('here',tr('Cet appareil'),tr('Arrêter sur {name} et reprendre ici',{name:target.name})):
        devices.map((d,i)=>row(i,d.name,d.isKinoTv?'Kino TV · Cast+':d.client||'Cast+')).join('')+
        (air?row('air','AirPlay',tr('Choisir un écran')):google?row('google','Google Cast',tr('Choisir un Chromecast')):
          video.remote?.prompt&&location.protocol==='https:'?row('browser',tr('Autres écrans'),tr('Choisir un écran compatible')):'')+
        (!devices.length&&!other?'<p class="admin-sub">'+tr('Aucun écran Kino disponible. {x}',{x:location.port==='18765'&&/^(localhost|127\.)/.test(location.hostname)?tr('Le laboratoire est limité à cet ordinateur.'):tr('Ouvre Kino sur ta télévision.')})+'</p>':'')+
        row('refresh',tr('Actualiser'),tr('Rechercher les appareils')))+'</div>';
      sheet.querySelector('button')?.focus();
    }
    /** Sends this title to the connected Chromecast. */
    function google(at){
      remote=classic.createRemoteVideo();
      if(!remote)return false;
      const info=currentInfo();
      remote.prepare({startAt:at,mimeType:info.mimeType,meta:{title:state.t.title,subtitle:state.ep?.title},
        tracks:info.subtitleTracks.filter(x=>x.vttUrl).map(x=>({...x,url:x.vttUrl}))});
      remote.showText(settings.subtitleIndex);
      remote.addEventListener('error',()=>{here();fail();});
      remote.addEventListener('ended',()=>{if(target){tick();video.dispatchEvent(new Event('ended'));}});
      remote.src=info.url;
      remote.play();
      target={name:classic.deviceName()||'Google Cast'};
      return true;
    }
    async function choose(key){
      hide();
      if(key==='refresh')return toggle();
      if(key==='here')return here();
      if(target||!flags().cast)return;
      const id=seq;
      try{
        if(key==='air')return classic.pickAirPlay(video);
        if(key==='browser')return await video.remote.prompt();
        if(key==='google'){
          const result=await classic.request();
          if(!result.ok){if(result.reason!=='cancel')fail();return;}
          if(closed||seq!==id)return;
          if(!google(video.currentTime))throw Error();
        }else{
          const d=devices[key];
          if(!d)return;
          await plus.sendPlay(d.sessionId,{itemId:(state.ep||state.t).id,startTicks:Math.round(video.currentTime*1e7),
            audioIndex:settings.audioIndex,subtitleIndex:settings.subtitleIndex});
          if(closed||seq!==id){plus.sendCommand(d.sessionId,'Stop').catch(()=>{});return;}
          target=d;
        }
        video.pause();state.playing=true;paint();
      }catch{fail();}
    }
    binding={toggle,choose};
    const follows=carry===state.t.id;
    carry=null;
    if(follows&&flags().cast&&classic.state()==='connected'&&google(state.pos)){
      state.playing=true;
      queueMicrotask(()=>{if(!closed)paint();});   // the player is drawn right after this
    }
    return {tick,active:()=>!!target,
      /** Where the Chromecast is; null for a Kino television, which tells the server itself and starts the next episode. */
      position:()=>remote?state.pos:null,
      toggle(){
        if(remote){if(remote.paused)remote.play();else remote.pause();return;}
        command('PlayPause').then(()=>{if(target)state.playing=!state.playing;}).catch(fail);
      },
      seek(pos){if(remote)remote.currentTime=pos;else command('Seek',pos).catch(fail);},
      close(next){closed=true;seq++;if(next&&remote)carry=state.t.id;here(!carry);clearTimeout(timer);unwatch();binding=null;root.classList.remove('is-casting');}};
  }
  // TV receiver follows this profile's visible catalogue. No remote session is advertised on a phone.
  let receiver,heartbeat,retry;
  function receive(){
    if(!flags().cast||document.documentElement.dataset.screen!=='tv'){
      if(receiver){
        clearInterval(heartbeat);clearTimeout(retry);
        receiver.onclose=null;receiver.close();receiver=null;
        window.KinoServer.api('/Sessions/Capabilities/Full',{method:'POST',body:{SupportsMediaControl:false,SupportedCommands:[]}}).catch(()=>{});
      }
      return;
    }
    if(receiver)return;
    const srv=window.KinoServer;
    const s=srv.current();
    const url=new URL(s.url+'/socket');
    url.protocol=location.protocol==='https:'?'wss:':'ws:';
    url.searchParams.set('ApiKey',s.token);
    url.searchParams.set('deviceId',srv.deviceId());
    const socket=receiver=new WebSocket(url);
    socket.onopen=()=>{
      srv.api('/Sessions/Capabilities/Full',{method:'POST',body:{PlayableMediaTypes:['Video'],SupportedCommands:['PlayState','Play','Seek'],SupportsMediaControl:true,SupportsPersistentIdentifier:true}}).catch(()=>{});
      heartbeat=setInterval(()=>{if(socket.readyState===1)socket.send(JSON.stringify({MessageType:'KeepAlive'}));},25000);
    };
    socket.onmessage=e=>{
      if(document.querySelector('dialog[open]')||!flags().cast||window.KinoSync.active()||document.documentElement.dataset.screen!=='tv')return;
      const cmd=plus.parseSocketCommand(e.data);
      if(cmd?.type==='play'&&resolve(cmd.itemId))window.KinoPlayer.open({id:cmd.itemId},{startAt:cmd.startTicks/1e7,audioIndex:cmd.audioIndex,subtitleIndex:cmd.subtitleIndex});
      else if(cmd?.type==='playstate')window.KinoPlayer.control(cmd);
    };
    socket.onclose=()=>{clearInterval(heartbeat);receiver=null;retry=setTimeout(receive,8000);};
  }
  addEventListener('kino:profile',receive);
  addEventListener('resize',()=>{if(window.KinoLive.ready)receive();});
  addEventListener('pagehide',()=>{clearTimeout(retry);clearInterval(heartbeat);if(receiver){receiver.onclose=null;receiver.close();}});
  window.KinoScreens={mount,toggle:force=>binding?.toggle(force),choose:id=>binding?.choose(id)};
})();