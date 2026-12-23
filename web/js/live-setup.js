// The first installation of a brand-new server: the main account, the folders, then the work, step by step. A step that
// fails can be tried again without starting over. Kino v1's setup.js gives the rules (what a folder holds, a valid account)
// and admin/libraries.js creates the libraries; both are loaded only here. The server accepts these calls without an
// account until « La fin de l'installation ».
// Then the home of a library still empty: how many titles the server has found, until there is something to open.
// API: window.KinoLive.setup(paint, view), called by live-account.js; window.KinoLive.waiting(), a page for home.js.
(function(){
  'use strict';
  /** Runs what is not done yet, in order: { done, failed, error }. */
  async function run(steps,done,onStep){
    for(const [id,,work] of steps){
      if(done.includes(id))continue;
      onStep(id,done);
      try{await work();}catch(error){return {done,failed:id,error};}
      done=[...done,id];
    }
    return {done};
  }
  /** Going back to correct the account sends it to the server again. */
  const forget=(done,before,after)=>before.name===after.name&&before.password===after.password?done:done.filter(id=>id!=='account');
  const libraryId=lib=>'library:'+JSON.stringify([lib.type,lib.path,lib.name]);
  /** The libraries already made that the folders chosen since no longer ask for: [{ id, name }]. */
  const stale=(done,wanted)=>done.filter(id=>id.startsWith('library:')&&!wanted.includes(id)).map(id=>({id,name:JSON.parse(id.slice(8))[2]}));
  /** Titles were found and no more came since the last look. */
  const settled=(before,now)=>now>0&&now===before;
  if(typeof window==='undefined'){module.exports={run,forget,stale,settled};return;}
  const live=window.KinoLive;
  if(!live)return;
  const MEDIA='/media',address=location.origin+'/server';
  const HIDDEN=/^(telechargements|téléchargements|downloads?|\..*|@eadir|#recycle|lost\+found)$/i;   // never films to file
  const KINDS=[['movies',tr('Films')],['tvshows',tr('Séries')],['',tr('Ne pas ajouter')]];
  const NEXT=[['#/serveur/users/invite',tr('Inviter ta famille'),tr('Un compte par personne : chacun garde ses films en cours.')],
    ['#/serveur/keys',tr('Ajouter les clés des services'),tr('Pour les notes et la recherche de nouveaux films. Facultatif.')],
    ['#/serveur/health',tr('Vérifier l’état du serveur'),tr('Tout ce qui fait marcher Kino, d’un coup d’œil.')]];
  const {esc}=window.KinoArt,server=window.KinoServer;
  const call=(path,{method='GET',query,body}={})=>server.requestAt(address,query?path+'?'+new URLSearchParams(query):path,{method,body});
  const button=(act,label,prime)=>'<button type="button" class="btn glass'+(prime?' glass--prime':'')+'" data-focus data-act="'+act+'">'+label+'</button>';
  const at=n=>'<ol class="setup-track" aria-label="'+tr('Étape {n} sur 3',{n})+'">'+[1,2,3].map(i=>'<li'+(i<=n?' data-on':'')+'></li>').join('')+'</ol>';

  const LOOK_EVERY=10000;
  live.waiting=()=>({
    html:'<section class="profiles waiting"><h1 class="profiles-title">'+(live.admin?tr('Tes films arrivent'):tr('Rien à regarder pour l’instant'))+'</h1><p data-found role="status">'+(live.admin?tr('Kino analyse tes dossiers. Cette page s’ouvre toute seule dès que tes films sont là.'):tr('Aucun titre n’est ouvert à ton profil. Demande à la personne qui s’occupe de Kino.'))+'</p><a class="btn glass glass--prime" data-focus data-open href="/" hidden>'+tr('Ouvrir ma bibliothèque')+'</a>'+(live.admin?'<p>'+tr('Rien après quelques minutes ? Vérifie tes dossiers.')+'</p><a class="btn glass" data-focus href="#/serveur/libraries">'+tr('Voir les médiathèques')+'</a>':'')+'</section>',
    mount(view,_ambient,signal){
      let before=0;
      const look=async()=>{
        if(document.hidden)return;
        let now;
        try{now=(await server.api('/Items?'+new URLSearchParams({userId:live.uid,Recursive:true,IncludeItemTypes:'Movie,Series',Limit:1}))).TotalRecordCount||0;}
        catch{return;}   // looked at again in a moment
        if(signal.aborted||!now)return;
        if(settled(before,now)){location.reload();return;}
        before=now;
        view.querySelector('[data-found]').textContent=now===1?tr('1 titre trouvé, Kino cherche encore…'):tr('{now} titres trouvés, Kino cherche encore…',{now});
        view.querySelector('[data-open]').hidden=false;
      };
      const timer=setInterval(look,LOOK_EVERY);
      signal.addEventListener('abort',()=>clearInterval(timer));
    }
  });

  live.setup=(paint,view)=>{
    let rules,account={name:'',password:''},choices=null,done=[];
    const on=(act,fn)=>view.querySelectorAll('[data-act="'+act+'"]').forEach(b=>b.onclick=()=>fn(b));
    async function tools(){
      if(rules)return;
      await live.adminTools(['libraries']);
      await live.script('setup');
      rules=window.KinoSetup;
    }
    function trouble(error,again){
      paint(tr('Un souci'),error?.kind?error.message:tr('Kino n’a pas pu charger l’installation.'),
        '<p>'+tr('Vérifie que le serveur tourne (Docker Desktop lancé), puis réessaie.')+'</p>'+button('again',tr('Réessayer'),true));
      on('again',again);
    }
    function welcome(){
      paint(tr('Bienvenue dans Kino'),tr('Ton serveur est prêt à être installé : ton compte, tes dossiers de films et de séries, et ta vidéothèque s’ouvre.'),button('start',tr('Commencer'),true));
      on('start',async b=>{
        b.disabled=true;
        try{await tools();person();}catch(e){trouble(e,welcome);}
      });
    }
    function person(){
      const secret=(label,key)=>'<label>'+label+'<input data-focus type="password" name="'+key+'" autocomplete="new-password"></label>';
      paint(tr('Ton compte'),tr('C’est le compte principal : il peut tout régler. Note bien son nom et son mot de passe.'),`${at(1)}<form class="account-form" method="post" novalidate>
          <label>${tr('Ton nom')}<input data-focus name="username" autocomplete="username" autocapitalize="words" spellcheck="false" maxlength="40" value="${esc(account.name)}"></label>
          ${secret(tr('Mot de passe'),'pw')}${secret(tr('Le même mot de passe, encore une fois'),'pw2')}
          <p role="alert" hidden></p><button type="submit" class="btn glass glass--prime" data-focus>${tr('Continuer')}</button></form>`);
      const f=view.querySelector('form');
      f.onsubmit=e=>{
        e.preventDefault();
        const typed={name:f.elements.username.value.trim(),password:f.elements.pw.value};
        const problem=rules.checkAccount({...typed,again:f.elements.pw2.value}),alert=f.querySelector('[role=alert]');
        alert.hidden=!problem;
        alert.textContent=problem;
        if(problem)return;
        done=forget(done,account,typed);
        account=typed;
        folders();
      };
    }
    async function folders(){
      paint(tr('Tes films et séries'),tr('Kino regarde ce qu’il y a dans ta bibliothèque…'),at(2));
      let found;
      try{
        found=(await call('/Environment/DirectoryContents',{query:{path:MEDIA,includeDirectories:true,includeFiles:false}})||[])
          .filter(f=>typeof f?.Path==='string'&&!HIDDEN.test(f.Name||''))
          .map(f=>({name:String(f.Name||f.Path),path:f.Path}));
      }catch(e){trouble(e,folders);return;}
      choices=found.map(f=>({...f,kind:choices?.find(c=>c.path===f.path)?.kind??rules.guessKind(f.name)}));
      if(!choices.length){
        paint(tr('Où sont tes films ?'),tr('Tu vas pouvoir les montrer à Kino juste après, en choisissant leur dossier sur cet ordinateur. Terminons d’abord l’installation.'),
          at(2)+'<div class="account-actions">'+button('install',tr('Continuer'),true)+button('look',tr('Regarder à nouveau'))+button('back',tr('Retour'))+'</div>');
        on('look',folders);
      }else{
        paint(tr('Tes films et séries'),tr('Que contient chaque dossier ? Kino a deviné d’après leur nom. Tout se change plus tard.'),at(2)+
          '<ul class="setup-folders">'+choices.map((c,i)=>'<li role="group" aria-label="'+esc(c.name)+'"><strong>'+esc(c.name)+'</strong><div class="filters">'+KINDS.map(([kind,label])=>
            '<button type="button" class="filter" data-focus data-act="kind" data-folder="'+i+'" data-kind="'+kind+'" aria-pressed="'+(c.kind===kind)+'">'+label+'</button>').join('')+'</div></li>').join('')+'</ul>'+
          '<div class="account-actions">'+button('install','',true)+button('back',tr('Retour'))+'</div>');
        const name=()=>{view.querySelector('[data-act=install]').textContent=choices.some(c=>c.kind)?tr('Installer'):tr('Continuer sans films');};
        name();
        view.querySelector('[data-act=install]').focus({preventScroll:true});
        on('kind',b=>{
          const i=Number(b.dataset.folder);
          choices=choices.map((c,j)=>j===i?{...c,kind:b.dataset.kind}:c);
          b.parentElement.querySelectorAll('button').forEach(o=>o.setAttribute('aria-pressed',String(o===b)));
          name();
        });
      }
      on('install',install);
      on('back',person);
    }
    /** A library, unless one of that name is there already (a second try after a half-done one). */
    async function addLibrary(lib){
      const there=await call('/Library/VirtualFolders')||[];
      if(!there.some(l=>l.Name===lib.name))await window.KinoAdminLibraries.createForCategory({api:call},lib);
    }
    const post=(path,body)=>call(path,{method:'POST',body});
    function work(){
      const {name,password}=account,english=window.KinoI18n.lang==='en';
      const libraries=rules.libraryPlan(choices);
      return [
        ['language',tr('La langue du serveur'),()=>post('/Startup/Configuration',english?{UICulture:'en-GB',MetadataCountryCode:'GB',PreferredMetadataLanguage:'en'}:{UICulture:'fr-FR',MetadataCountryCode:'FR',PreferredMetadataLanguage:'fr'})],
        ['account',tr('Ton compte « {name} »',{name}),async()=>{await call('/Startup/User');await post('/Startup/User',{Name:name,Password:password});}],
        ...stale(done,libraries.map(libraryId)).map(old=>['undo:'+old.id,tr('Retirer la bibliothèque « {name} »',{name:old.name}),async()=>{
          await call('/Library/VirtualFolders',{method:'DELETE',query:{name:old.name,refreshLibrary:false}});
        }]),
        ...libraries.map(lib=>[libraryId(lib),tr('La bibliothèque « {name} »',{name:lib.name}),()=>addLibrary(lib)]),
        ['remote',tr('Les connexions des autres écrans'),()=>post('/Startup/RemoteAccess',{EnableRemoteAccess:true,EnableAutomaticPortMapping:false})],
        ['complete',tr('La fin de l’installation'),()=>post('/Startup/Complete')],
        ['signin',tr('Ta connexion'),()=>server.signIn(address,name,password)],
        ['space',tr('Peu de place pour les fichiers de lecture'),async()=>{
          const now=await server.api('/System/Configuration/encoding');
          await server.api('/System/Configuration/encoding',{method:'POST',body:{...now,...rules.LIGHT_ENCODING}});
        }],
        ['memory',tr('Peu de mémoire pour préparer les affiches'),async()=>{   // counts from the server's next start
          const now=await server.api('/System/Configuration');
          await server.api('/System/Configuration',{method:'POST',body:{...now,ParallelImageEncodingLimit:rules.IMAGES_AT_ONCE}});
        }],
        ['scan',tr('Le début de l’analyse de tes films'),()=>server.api('/Library/Refresh',{method:'POST'}).catch(()=>null)],   // the server also scans by itself
        ['backups',tr('Une sauvegarde automatique chaque semaine'),weekly]
      ];
    }
    /** Backups on from the first day. Not worth stopping the installation: État du serveur says when there is none. */
    async function weekly(){
      const ask=(url,method,body)=>fetch(url,{method,headers:{'Content-Type':'application/json','X-Kino-Token':server.current()?.token||''},body:JSON.stringify(body)}).catch(()=>null);
      await ask('/keys-api/keys/kino/create','POST',{});
      await ask('/backup-api/backup','PUT',{enabled:true});
    }
    async function install(){
      const steps=work();
      const list=(now,kept)=>at(3)+'<ul class="setup-steps">'+steps.map(([id,label])=>{
        const state=kept.includes(id)?'done':id===now?'now':'todo';
        return '<li data-state="'+state+'"><i aria-hidden="true">'+(state==='done'?'✓':'')+'</i><span>'+esc(label)+(state==='done'?'<span class="setup-said"> '+tr(': fait')+'</span>':'')+'</span></li>';
      }).join('')+'</ul>';
      const result=await run(steps,done,(id,kept)=>paint(tr('On installe'),tr('Quelques instants, garde cette page ouverte.'),list(id,kept)));
      // A library taken away counts as never made: choosing its folder again makes it again.
      done=result.done.filter(id=>!id.startsWith('undo:')&&!result.done.includes('undo:'+id));
      if(!result.failed){ready();return;}
      // Once the server is set up, its account exists: only the end is left to try again.
      const closed=done.includes('complete');
      paint(tr('L’installation s’est arrêtée'),tr('{x} Vérifie que le serveur tourne, puis réessaie.',{x:result.error?.kind?result.error.message:tr('Cette étape a échoué.')}),
        list('',done)+'<div class="account-actions">'+button('again',tr('Réessayer'),true)+(closed?'':button('back',tr('Retour')))+'</div>');
      view.querySelector('.setup-steps [data-state=todo]').dataset.state='failed';
      on('again',install);
      on('back',folders);
    }
    function ready(){
      account={name:account.name,password:''};
      const films=choices.some(c=>c.kind);
      paint(tr('C’est prêt !'),films?tr('Kino analyse tes films en arrière-plan : ils apparaissent petit à petit. Pour une grosse collection, compte une heure.'):tr('Il ne reste qu’à montrer à Kino où sont tes films et tes séries.'),
        (films?'':button('go:#/serveur/libraries/dossier',tr('Choisir mes films'),true))+button('go:#/',tr('Découvrir Kino'),films)+'<h2 class="setup-title">'+tr('Ensuite, quand tu veux')+'</h2><ul class="setup-next">'+NEXT.map(([hash,label,why])=>'<li>'+button('go:'+hash,label)+'<small>'+why+'</small></li>').join('')+'</ul><p>'+tr('Pour regarder sur la télé ou le téléphone, ouvre la même adresse sur l’autre écran.')+'</p>');
      view.querySelectorAll('[data-act^="go:"]').forEach(b=>b.onclick=()=>{
        history.replaceState(null,'',b.dataset.act.slice(3));
        location.reload();
      });
    }
    welcome();
  };
})();
