// Offline fallback only. Never intercept media, accounts or service requests.
(function(){
  const asset=p=>p==='/'||p==='/manifest.webmanifest'||/^\/(js|css|icons)\/[\w.-]+\.(js|css|png)$/.test(p)||
    /^\/gestion\/i18n\/(load|en-[\w-]+)\.js$/.test(p)||/^\/gestion\/(jellyfin|playback|features|versions|invitation|downloads-app|downloads|cast-plus|player-cast|together|ratings|requests)\.js$/.test(p);
  if(typeof self==='undefined'){module.exports={asset};return;}
  const name='kino-v2-shell-6';
  async function prepare(){
    const cache=await caches.open(name);
    const shell=await fetch('/',{cache:'reload'});
    if(!shell.ok)throw Error('Missing shell');
    const html=await shell.clone().text();
    if(!html.includes('js/live-sharing.js'))throw Error('Wrong shell');
    const paths=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>new URL(m[1],location.origin))
      .filter(u=>u.origin===location.origin&&!u.search&&!u.hash&&u.pathname!=='/'&&asset(u.pathname)).map(u=>u.pathname);
    // English is added by the page itself, so index.html does not list it.
    paths.push('/js/lang-en.js',...['shell','player','pages','requests','account'].map(n=>'/gestion/i18n/en-'+n+'.js'));
    await cache.addAll([...new Set(paths)]);
    await cache.put('/',shell);
  }
  self.addEventListener('install',e=>e.waitUntil(prepare().then(()=>self.skipWaiting())));
  self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),...[1,2,3,4,5].map(n=>caches.delete('kino-v2-shell-'+n))])));
  self.addEventListener('fetch',e=>{
    const u=new URL(e.request.url);
    if(e.request.method!=='GET'||u.origin!==location.origin||!asset(u.pathname+u.search))return;
    // The network first, and what it gives replaces the copy: an updated Kino is never mixed with an old one offline.
    e.respondWith(fetch(e.request).then(res=>{
      if(res.ok&&res.type==='basic'&&!res.redirected){
        const copy=res.clone();
        e.waitUntil(caches.open(name).then(cache=>cache.put(u.pathname,copy)).catch(()=>{}));
      }
      return res;
    }).catch(async err=>{
      const hit=await (await caches.open(name)).match(u.pathname);
      if(hit)return hit;
      throw err;
    }));
  });
})();