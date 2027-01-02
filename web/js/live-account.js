// Account boundaries for the connected mockup. No password or invitation is cached here.
(function(){
  'use strict';
  function rights(p={},on=()=>true){
    const active=!p.IsDisabled;
    const together=active&&on('together')&&p.SyncPlayAccess!=='None';
    return {cast:active&&on("cast"),admin:active&&p.IsAdministrator===true,play:active&&p.EnableMediaPlayback!==false,
      ask:active&&on('requests'),journal:active&&on('journal'),
      download:active&&on('downloads')&&p.EnableContentDownloading!==false,
      away:active&&p.EnableRemoteAccess!==false,together,
      create:together&&(!p.SyncPlayAccess||p.SyncPlayAccess==='CreateAndJoinGroups')};
  }
  function publicProfiles(list){
    return list.filter(u=>u?.Name?.trim()&&!u.Policy?.IsHidden&&!u.Policy?.IsDisabled)
      .map(u=>({name:u.Name,letter:Array.from(u.Name)[0].toUpperCase(),
        image:u.PrimaryImageTag&&u.Id?'/server/UserImage?userId='+encodeURIComponent(u.Id)+'&maxWidth=256&tag='+encodeURIComponent(u.PrimaryImageTag):''}));
  }
  function entry(hash,active){
    if(/^#\/federation(?:\/|$)/.test(hash))return 'link';
    if(/^#\/invitation(?:\/|$)/.test(hash))return active?'occupied':'invite';
    if(hash==='#/connexion'||hash==='#/connect')return active?'switch':'login';
    return active?'app':'login';
  }
  async function accept(create,signIn){
    const made=await create();
    try{await signIn(made.name);return 'signed';}catch{return 'created';}
  }
  /** A server still starting answers with an error, or with other spellings (« startupWizardCompleted ») for a few seconds. */
  const phase=info=>typeof info?.Id!=='string'?'starting':info.StartupWizardCompleted===false?'new':'ready';
  if(typeof window==='undefined'){module.exports={phase,rights,publicProfiles,accept,entry};return;}
  const live=window.KinoLive;
  if(!live)return;
  const server=window.KinoServer;
  const {esc}=window.KinoArt;
  const invite=window.KinoInvitation;
  const address=location.origin+'/server';
  const START_WAIT=2000,START_LONG=20;   // tries before saying that it takes longer than usual
  let screen=0;
  function apply(me){
    if(!me||me.Id!==live.uid||me.Policy?.IsDisabled){
      live.admin=false;
      live.access=rights({IsDisabled:true});
      live.ready=false;
      live.person=null;
      throw Error('auth');
    }
    const settings=window.KinoFeatures.all();
    live.policyStamp=JSON.stringify([me.Name,me.PrimaryImageTag,me.Policy,settings]);
    live.access=rights(me.Policy,id=>settings[id]!==false);
    live.admin=live.access.admin;
    if(!live.access.download||!live.access.play)window.KinoCopies?.remember();
    live.person=publicProfiles([{Name:me.Name,Id:me.Id,PrimaryImageTag:me.PrimaryImageTag}])[0];
    document.documentElement.classList.toggle('no-play',!live.access.play);
    for(const [path,allowed] of Object.entries({souhaits:live.access.ask,journal:live.access.journal,telecharges:live.access.download})){
      document.documentElement.classList.toggle('no-'+path,!allowed);
    }
  }
  async function request(code,body){
    const res=await fetch('/keys-api/invitation/'+code,{method:body?'POST':'GET',cache:'no-store',
      headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const result=await res.json();
    if(!res.ok||!result.ok)throw Object.assign(Error(),{notice:res.status===404?invite.closedText('unknown'):KinoI18n.heard(result.error)});
    return KinoI18n.heardIn(result.data);
  }
  const link=(url,label)=>'<a class="btn glass" data-focus href="'+url+'">'+label+'</a>';
  const badge=p=>'<span class="profile-face">'+(p.image?'<img alt="" src="'+esc(p.image)+'">':'')+'<span>'+esc(p.letter)+'</span></span>';
  function bindImages(root){
    root.querySelectorAll('.profile-face img').forEach(img=>{img.onerror=()=>img.remove();});
  }
  async function show(view,mode){
    const seq=++screen;
    const active=()=>screen===seq;
    document.documentElement.classList.add('account-only');
    document.querySelector('.dock').inert=true;
    const paint=(title,text,body='')=>{
      if(!active())return;
      view.innerHTML=`<section class="account-stage" aria-labelledby="entry-title">
        <div class="account-panel glass"><span class="account-brand">kino</span>
        <h1 class="profiles-title" id="entry-title">${esc(title)}</h1>
        <p>${esc(text)}</p>${body}</div></section>`;
      bindImages(view);
      const first=view.querySelector('[data-focus]');
      (first||view).focus({preventScroll:true});
    };
    const home=link('#/',tr('Retour à l’accueil'));
    const login=link('#/connexion',tr('Se connecter'));
    if(mode==='link'){
      paint(tr('Un lien entre deux Kino'),tr('Ce lien relie des Kino entre eux. Copie-le en entier, ouvre ton propre Kino, puis colle-le dans Administration › Fédération › Rejoindre avec un lien.'),
        '<div class="account-actions"><button type="button" class="btn glass glass--prime" data-focus data-copy-link>'+tr('Copier le lien')+'</button>'+home+'</div><p role="status"></p>');
      view.querySelector('[data-copy-link]').onclick=async()=>{
        const said=view.querySelector('[role=status]');
        try{await navigator.clipboard.writeText(location.href);said.textContent=tr('Lien copié.');}catch{said.textContent=tr('Copie l’adresse affichée en haut du navigateur.');}
      };
      return;
    }
    if(mode==='occupied'||mode==='switch'){
      const occupied=mode==='occupied';
      paint(occupied?tr('Invitation reçue'):tr('Changer de profil'),occupied?
        tr('Tu es déjà connecté. Pour créer un autre profil, ouvre ce lien dans une fenêtre privée ou déconnecte-toi.'):
        tr('Tu vas quitter le profil de {name}. Pour y revenir, tu devras te reconnecter.',{name:live.person.name}),
        '<div class="account-actions">'+home+'<button type="button" class="btn glass glass--prime" data-focus data-logout>'+tr('Se déconnecter')+'</button></div>');
      view.querySelector('[data-logout]').onclick=async e=>{
        e.currentTarget.disabled=true;
        document.body.inert=true;
        await server.signOut();
        location.reload();
      };
      return;
    }
    const creating=mode==='invite';
    const code=creating?invite.codeOf(location.hash.slice('#/invitation/'.length)):'';
    function form(name='',note=''){
      const password=(label,key)=>`<label>${label}<input data-focus type="password" name="${key}" autocomplete="${creating?'new-password':'current-password'}" ${creating?'required minlength="8"':''}></label>`;
      paint(creating?(note?tr('Bienvenue, {note} !',{note}):tr('Bienvenue dans Kino')):name?tr('Bonjour, {name}',{name}):tr('Connexion'),
        creating?tr('Choisis ton nom et un mot de passe de 8 caractères minimum.'):tr('Utilise ton compte sur ce serveur Kino.'),
        `<form class="account-form" method="post">
          <label>${tr('Nom du profil')}<input data-focus required name="username" autocomplete="username" autocapitalize="none" spellcheck="false" ${creating?'maxlength="40"':''} value="${esc(name)}"></label>
          ${password(tr('Mot de passe'),'pw')}${creating?password(tr('Confirme ton mot de passe'),'pw2'):''}
          <p role="alert" hidden></p>
          <button type="submit" class="btn glass glass--prime" data-focus>${creating?tr('Créer mon profil'):tr('Se connecter')}</button>
        </form>${creating?login:'<button type="button" class="btn glass" data-focus data-back>'+tr('Autres profils')+'</button>'}`);
      const f=view.querySelector('form');
      if(name)f.elements.pw.focus();
      const back=view.querySelector('[data-back]');
      if(back)back.onclick=()=>show(view,'login');
      f.onsubmit=async e=>{
        e.preventDefault();
        if(f.getAttribute('aria-busy')==='true')return;
        const values={name:f.elements.username.value.trim(),pw:f.elements.pw.value,pw2:f.elements.pw2?.value};
        const alert=f.querySelector('[role=alert]');
        const error=message=>{alert.hidden=false;alert.textContent=message;};
        const problem=creating?invite.checkForm(values):!values.name?tr('Indique le nom de ton profil.'):'';
        if(problem)return error(problem);
        alert.hidden=true;
        f.setAttribute('aria-busy','true');
        f.querySelector('button').disabled=true;
        if(back)back.disabled=true;
        const signIn=user=>server.signIn(address,user||values.name,values.pw);
        try{
          if(creating){
            const result=await accept(()=>request(code,{name:values.name,password:values.pw}),signIn);
            if(result==='created'){paint(tr('Ton profil est créé'),tr('Connecte-toi avec le nom et le mot de passe que tu viens de choisir.'),login);return;}
          }else await signIn();
          if(creating||entry(location.hash,true)==='switch')history.replaceState(null,'','#/');
          location.reload();
        }catch(err){
          error(err.notice||(err.kind?err.message:tr('Impossible de joindre Kino. Vérifie ta connexion et réessaie.')));
          f.removeAttribute('aria-busy');
          f.querySelector('button').disabled=false;
          if(back)back.disabled=false;
        }
      };
    }
    if(creating){
      if(!code){paint(tr('Lien inutilisable'),invite.closedText('unknown'),login);return;}
      paint('Invitation',tr('Vérification de ton invitation…'));
      try{
        const data=await request(code);
        if(!active())return;
        if(data.state!=='open')paint(tr('Lien inutilisable'),invite.closedText(data.state),login);
        else form('',data.note);
      }catch(err){paint(tr('Invitation indisponible'),err.notice||tr('Impossible de vérifier le lien pour le moment.'),login);}
      return;
    }
    paint(tr('Bienvenue dans Kino'),tr('Recherche des profils…'));
    for(let tries=0;;tries++){
      let state='starting';
      try{
        const info=await fetch('/server/System/Info/Public',{cache:'no-store',signal:AbortSignal.timeout(3500)});
        if(info.ok)state=phase(await info.json());
      }catch{}   // not answering yet
      if(!active())return;
      if(state==='new'){live.setup(paint,view);return;}
      if(state==='ready')break;
      if(!tries)paint(tr('Kino démarre'),tr('Le serveur se prépare. Cette page continue toute seule.'));
      if(tries===START_LONG)paint(tr('Kino démarre'),tr('C’est plus long que d’habitude. Vérifie que Docker tourne sur le serveur. Cette page continue toute seule.'));
      await new Promise(r=>setTimeout(r,START_WAIT));
      if(!active())return;
    }
    let profiles=[];
    try{
      const response=await fetch('/server/Users/Public',{cache:'no-store',signal:AbortSignal.timeout(4500)});
      if(response.ok)profiles=publicProfiles(await response.json());
    }catch{}
    if(!active())return;
    if(!profiles.length){form();view.querySelector('[data-back]').remove();return;}
    paint(tr('Qui regarde ?'),tr('Choisis ton profil pour te connecter.'),
      '<div class="account-people">'+profiles.map((p,i)=>`<button class="profile" type="button" data-focus data-index="${i}">${badge(p)}<span class="profile-name">${esc(p.name)}</span></button>`).join('')+'</div><button data-focus class="btn glass" type="button" data-other>'+tr('Autre profil')+'</button>');
    view.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>form(profiles[Number(b.dataset.index)].name));
    view.querySelector('[data-other]').onclick=()=>form();
  }
  function profile(){
    const a=live.access,p=live.person;
    const lines=[[tr('Lecture|droits'),a.play],[tr('Téléchargements'),a.download],[tr('Accès à distance'),a.away],[tr('Séance commune'),a.together?(a.create?tr('Créer et rejoindre'):tr('Rejoindre')):false],[tr('Administration'),a.admin]];
    return {html:`<section class="account-stage account-profile"><div class="account-panel glass">
      ${badge(p)}<h1 class="profiles-title">${esc(p.name)}</h1>
      <p>${a.admin?tr('Administrateur'):tr('Profil personnel')} · ${tr('Accès définis par ton serveur')}</p>
      <button type="button" class="btn glass" data-focus data-avatar>${tr('Changer mon image')}</button>
      <dl>${lines.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+(v===true?tr('Autorisé'):v||tr('Non autorisé'))+'</dd></div>').join('')}</dl>
      <div class="account-actions">${link('#/preferences',tr('Mes préférences'))}${a.journal?link('#/journal',tr('Mon journal')):''}
      ${a.admin?link('#/serveur/users',tr('Gérer les profils')):''}${a.admin?link('#/serveur/users/invite',tr('Inviter quelqu’un')):''}
      ${link('#/connexion',tr('Changer de profil ou se déconnecter'))}</div>
    </div></section>`,mount(view){
      bindImages(view);
      view.querySelector('[data-avatar]').onclick=e=>window.KinoLive.avatar(e.currentTarget);
    }};
  }
  // A role or library may have changed in another account since this tab became hidden.
  async function checkPolicy(){
    if(!live.ready||document.hidden||document.documentElement.classList.contains('account-only'))return;
    try{
      const me=await server.api('/Users/Me');
      const settings=await window.KinoFeatures.load();
      if(me.Id!==live.uid||JSON.stringify([me.Name,me.PrimaryImageTag,me.Policy,settings])!==live.policyStamp)location.reload();
    }catch(err){if(err.kind==='auth')location.reload();}
  }
  document.addEventListener('visibilitychange',checkPolicy);
  window.KinoAccount={apply,entry,show,profile};
})();
