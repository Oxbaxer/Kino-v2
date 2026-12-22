// The shield's light: when the server's health checks (Kino v1's admin/health.js, loaded on demand) find a point the
// administrator has not seen yet. « État du serveur » marks everything as seen, so a known warning does not stay lit.
// health.js calls window.KinoHealthAlert.acknowledge, requests.js calls .label.
(function(){
  'use strict';
  const say=(n,one,many)=>n?n+' '+(n>1?many:one):'';
  function label(pending,points){
    const what=[say(pending,tr('demande en attente'),tr('demandes en attente')),say(points,tr('point à regarder'),tr('points à regarder'))].filter(Boolean);
    return tr('Administration du serveur')+(what.length?tr(' : ')+what.join(', '):'');
  }
  if(typeof window==='undefined'){module.exports={label};return;}
  const live=window.KinoLive;
  if(!live)return;
  const EVERY=30*60000,TICK=60000,FIRST=5000;
  const key='kino2.health.'+live.uid;
  let checks=null,last=0,running=false,timer=0;
  const allowed=()=>live.ready&&live.admin&&!live.offline;
  function seen(){
    try{const list=JSON.parse(localStorage.getItem(key));return Array.isArray(list)?list:[];}catch{return [];}
  }
  const news=()=>checks&&allowed()?window.KinoHealthChecks.alertOf(checks,seen()):{level:null,count:0};
  function light(el,level){
    if(!el)return;
    el.querySelector('.health-light')?.remove();
    if(level)el.insertAdjacentHTML('beforeend','<i class="health-light" data-level="'+level+'" aria-hidden="true"></i>');
  }
  function paint(){
    const shield=document.querySelector('.dock [data-admin]'),{level,count}=news();
    light(shield,level);
    light(document.querySelector('.studio-menu [href="#/serveur/health"]'),level);
    const badge=shield?.querySelector('[data-pending-count]:not([hidden])');
    shield?.setAttribute('aria-label',label(Number(badge?.textContent)||0,count));
  }
  async function refresh(){
    if(running||!allowed())return;
    running=true;
    last=Date.now();
    try{
      await live.adminTools(['update-check','health-checks','health']);
      checks=await window.KinoHealth.run(window.KinoAdmin.api);
      paint();
    }catch{/* the next round tries again */}
    finally{running=false;}
  }
  function acknowledge(list){
    checks=list;
    last=Date.now();
    try{localStorage.setItem(key,JSON.stringify(window.KinoHealthChecks.seenKeys(list)));}catch{/* the light comes back */}
    paint();
  }
  addEventListener('kino:profile',()=>{
    paint();
    if(!last&&allowed()){clearTimeout(timer);timer=setTimeout(refresh,FIRST);}
  });
  setInterval(()=>{if(last&&!document.hidden&&Date.now()-last>EVERY)refresh();},TICK);
  window.KinoHealthAlert={acknowledge,paint,label:pending=>label(pending,news().count)};
})();
