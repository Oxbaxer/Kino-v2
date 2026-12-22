// The journal on the server, in the same place and format as Kino v1: one custom preference per viewing
// ("kino.log.<id>") in the user's "kino-journal" display preferences. journal.js draws it and calls entries() / save().
(function(){
  'use strict';
  const PREFIX='kino.log.';
  const WHERE={kino:tr('Sur Kino'),disc:tr('Blu-ray ou DVD'),cinema:tr('Au cinéma'),other:tr('Ailleurs')};
  const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&!Number.isNaN(Date.parse(v));
  /** Every readable viewing in the preferences; a broken one is left alone on the server. */
  function read(prefs){
    return Object.entries(prefs||{}).filter(([k])=>k.startsWith(PREFIX)).map(([,v])=>{
      try{const e=JSON.parse(v);return e?.id&&e.title&&day(e.date)?e:null;}catch{return null;}
    }).filter(Boolean);
  }
  const toEntry=e=>({key:e.id,id:e.filmId||'',date:e.date,stars:e.rating||0,note:e.note||'',where:e.where||'other',
    title:e.title,year:e.year||'',mins:e.runtime||0,by:e.dirName||'',added:e.addedAt||''});
  function build(entry,t,key){
    return {where:'kino',...entry,key,title:t.title,year:t.year,mins:t.kind==='serie'?0:t.mins||0,by:t.by||'',byId:t.byId||'',added:new Date().toISOString()};
  }
  /** The preferences with some viewings written and others removed; everything else goes back untouched. */
  function apply(prefs,{put,drop}){
    const next=Object.fromEntries(Object.entries(prefs||{}).filter(([k,v])=>v!==null&&!drop.some(id=>k===PREFIX+id)));
    for(const e of put){
      let old={};
      try{old=JSON.parse(next[PREFIX+e.key]||'{}');}catch{}
      next[PREFIX+e.key]=JSON.stringify({
        id:e.key,filmId:e.id||'',title:e.title,year:Number(e.year)||null,runtime:e.mins||0,dirId:e.byId||'',dirName:e.by||'',addedAt:e.added||'',
        ...old,date:e.date,rating:e.stars||0,where:e.where||'other',note:(e.note||'').slice(0,1000)});
    }
    return next;
  }
  function diff(before,after){
    const old=new Map(before.map(e=>[e.key,JSON.stringify(e)]));
    const keep=new Set(after.map(e=>e.key));
    return {put:after.filter(e=>old.get(e.key)!==JSON.stringify(e)),drop:before.filter(e=>!keep.has(e.key)).map(e=>e.key)};
  }
  if(typeof window==='undefined'){module.exports={read,toEntry,build,apply,diff};return;}
  const live=window.KinoLive;
  if(!live)return;
  const api=(...a)=>window.KinoServer.api(...a);
  const path=()=>'/DisplayPreferences/kino-journal?userId='+encodeURIComponent(live.uid)+'&client=kino';
  const newKey=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  let list=[],queue=Promise.resolve();
  const journal=live.journal={WHERE,failed:false,entries:()=>list,save};
  async function fetchEntries(){
    try{list=read((await api(path())).CustomPrefs).map(toEntry);journal.failed=false;}
    catch{journal.failed=true;}
  }
  /** Shown at once, then written; on a refusal the server's version comes back and the viewer is told. */
  function save(next){
    const after=next.map(e=>{
      if(e.key)return e;
      const t=window.KinoData.byId(e.id)||e;
      return build(e,t,newKey());
    });
    const change=diff(list,after);
    list=after;
    if(!change.put.length&&!change.drop.length)return Promise.resolve(true);
    queue=queue.then(async()=>{
      const prefs=await api(path());   // read again: another device may have written in the meantime
      await api(path(),{method:'POST',body:{...prefs,CustomPrefs:apply(prefs.CustomPrefs,change)}});
      return true;
    }).catch(async()=>{
      await fetchEntries();
      live.say(tr('Ton journal n’a pas pu être enregistré. Réessaie dans un instant.'));
      dispatchEvent(new Event('kino:refreshed'));
      return false;
    });
    return queue;
  }
  /** Viewings kept on this device by an earlier version of the lab go to the server once. */
  async function adopt(){
    const S=window.KinoStore;
    const local=S.read('kino2.journal',()=>[]);
    if(journal.failed||!live.access.journal||!Array.isArray(local)||!local.length)return;
    const fresh=local.filter(e=>window.KinoData.byId(e.id)&&!list.some(x=>x.id===e.id&&x.date===e.date))
      .map(({id,date,stars,note})=>({id,date,stars,note}));
    if(!fresh.length||await save([...fresh,...list]))S.write('kino2.journal',[]);
  }
  /** A film watched to its end goes in by itself, unless the server's owner switched that off. */
  journal.watched=t=>{
    if(!live.access.journal||window.KinoFeatures.option('journalAuto')===false||t.kind==='serie')return;
    window.KinoJournal.add(t.id);
  };
  /** Films marked as seen on the server, with their date, that the journal does not hold yet. */
  journal.past=()=>{
    const known=new Set(list.map(e=>e.id));
    return window.KinoData.titles.filter(t=>t.kind==='film'&&t.played&&t.lastPlayed&&!known.has(t.id));
  };
  journal.importPast=()=>save([...journal.past().map(t=>({id:t.id,date:window.KinoJournal.iso(new Date(t.lastPlayed)),stars:0,note:''})),...list]);
  journal.load=async()=>{await queue;if(live.access.journal)await fetchEntries();};   // never read over a change still being written
  journal.adopt=adopt;
})();
