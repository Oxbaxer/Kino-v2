// Kino as an app: its icon on the home screen or the desktop, opened without the browser's bars.
// The card sits in « Mes préférences »; it says how when the browser has no button for it (iPhone, Firefox).
// Inside the Android app the card gives its version, its update and its server; a browser is offered the app when the server has it.
// API: window.KinoInstall = { card(), mount(view, signal) }
(function(){
  'use strict';
  /** What to offer: 'button', 'ios', 'menu' (the browser's own menu), 'done' (already an app) or 'none'. */
  function way({standalone,app,tv,insecure,prompt,ios}){
    if(app||tv)return 'none';
    if(standalone)return 'done';
    if(prompt)return 'button';
    if(ios)return 'ios';
    return insecure?'none':'menu';
  }
  /** The Android app: 'app' or 'tv-app' inside it, 'download' where it can be fetched, or 'none'. */
  function offer({app,tv,apk,ios}){
    if(app)return tv?'tv-app':'app';
    return apk&&/^\/tv\/[\w.-]+\.apk$/.test(apk)&&!ios?'download':'none';
  }
  if(typeof window==='undefined'){module.exports={way,offer};return;}
  let asked=null;   // the browser's own install question, kept for our button
  const now=()=>way({
    standalone:matchMedia('(display-mode: standalone)').matches||navigator.standalone===true,
    app:!!window.KinoNative,tv:document.documentElement.dataset.screen==='tv',insecure:!window.isSecureContext,prompt:asked,
    ios:/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)});
  const TEXT={
    button:tr('Son icône rejoint tes autres applications, et Kino s’ouvre en plein écran.'),
    ios:tr('Dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ».'),
    menu:tr('Ouvre le menu de ton navigateur, puis choisis « Installer » ou « Ajouter à l’écran d’accueil ». S’il ne le propose pas, essaie avec Chrome ou Edge.'),
    done:tr('Kino est installé sur cet appareil.')
  };
  function inside(){
    const kind=now();
    return '<h2 id="pr-install">'+tr('Kino sur cet appareil')+'</h2><p class="admin-sub setting-note" role="status">'+TEXT[kind]+'</p>'+(kind==='button'?'<button type="button" class="btn glass glass--prime" data-focus data-install>'+tr('Installer Kino')+'</button>':'');
  }
  const {esc}=window.KinoArt,native=window.KinoNative;
  function appCard(){
    if(!native)return '<section class="admin-card glass prefs-card" data-app-card aria-labelledby="pr-app" hidden></section>';
    const tv=offer({app:true,tv:native.isTv?.()})==='tv-app';
    return '<section class="admin-card glass prefs-card" aria-labelledby="pr-app"><h2 id="pr-app">'+tr('Application Kino')+'</h2><p class="admin-sub setting-note">Version '+esc(native.getAppVersion?.()||tr('inconnue'))+'.'+(tv?' '+tr('Pour changer de serveur, appuie sur la touche Menu de la télécommande.'):'')+'</p><div class="app-actions"><button type="button" class="btn glass glass--prime" data-focus data-app-update>'+tr('Vérifier la mise à jour')+'</button>'+(tv?'':'<button type="button" class="btn glass" data-focus data-app-server>'+tr('Changer de serveur')+'</button>')+'</div></section>';
  }
  /** A browser: the app shows only when this server has it to give. */
  async function findApp(view){
    const el=view.querySelector('[data-app-card]');
    if(!el||!window.KinoLive||window.KinoLive.offline)return;
    const info=await fetch('/tv/version.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
    if(!el.isConnected||offer({apk:info?.apk,ios:/iPhone|iPad|iPod/.test(navigator.userAgent)})!=='download')return;
    el.innerHTML='<h2 id="pr-app">'+tr('Application Android et télé')+'</h2><p class="admin-sub setting-note">'+tr('Pour un téléphone, une tablette ou une télé Android : l’image passe par le lecteur de l’appareil, plus fluide. Sur la télé, ouvre cette adresse :')+' <b>'+esc(location.host+info.apk)+'</b></p><a class="btn glass" data-focus download href="'+esc(info.apk)+'">'+tr('Télécharger l’application')+'</a>';
    el.hidden=false;
  }
  const card=()=>appCard()+(now()==='none'?'':'<section class="admin-card glass prefs-card" data-install-card aria-labelledby="pr-install">'+inside()+'</section>');
  const repaint=()=>{const el=document.querySelector('[data-install-card]');if(el&&now()!=='none')el.innerHTML=inside();};
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();asked=e;repaint();});
  addEventListener('appinstalled',()=>{
    asked=null;
    const el=document.querySelector('[data-install-card] [role=status]');
    if(el){el.textContent=TEXT.done;el.parentElement.querySelector('[data-install]')?.remove();}
  });
  function mount(view,signal){
    findApp(view);
    view.querySelector('[data-app-update]')?.addEventListener('click',()=>native.checkUpdate());
    view.querySelector('[data-app-server]')?.addEventListener('click',()=>native.openServerSetup());
    view.addEventListener('click',async e=>{
      if(!asked||!e.target.closest('[data-install]'))return;
      const question=asked;
      asked=null;   // it can be asked only once
      await question.prompt();
      if((await question.userChoice).outcome!=='accepted')repaint();
    },{signal});
  }
  window.KinoInstall={card,mount};
})();
