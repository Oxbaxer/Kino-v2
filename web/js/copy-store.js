// Profile-specific web copies. Share Kino's encoding profiles, metadata and Android queue.
(function(){
  'use strict';
  function mp4(header){
    return String.fromCharCode(...header.slice(4,8))==='ftyp';
  }
  if(typeof window==='undefined'){module.exports={mp4};return;}
  if(!window.KinoLive)return;
  const D=window.KinoDownloads,PB=window.KinoPlayback;
  if(D.inApp()||!window.FileSystemFileHandle?.prototype.createWritable)return;
  const uid=window.KinoLive.uid;
  const key='kino2.copies.'+uid;
  const jobs=new Map(),listeners=new Set(),posters=new Map();   // posters: film id -> address of the stored picture
  let queue=Promise.resolve();
  const notify=()=>listeners.forEach(fn=>fn());
  function records(){
    try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}
  }
  function save(id,r){
    const all=records();
    if(r)all[id]=D.cleanRecord(r);else delete all[id];
    localStorage.setItem(key,JSON.stringify(all));notify();
  }
  const get=id=>D.cleanRecord(records()[id])||D.get(id);
  function list(){
    const all=records();
    const mine=Object.values(all).map(D.cleanRecord).filter(Boolean).map(r=>{
      const job=jobs.get(r.filmId);
      if(job)return {...r,bytes:job.bytes};
      if(['queued','downloading'].includes(r.status))return {...r,status:'failed',error:tr('Téléchargement interrompu.')};
      return r;
    });
    return [...mine.reverse(),...D.list().filter(r=>!all[r.filmId])];
  }
  async function folder(){
    const root=await navigator.storage.getDirectory();
    return root.getDirectoryHandle('kino2-'+uid,{create:true});
  }
  async function write(dir,url,file,job,video){
    const res=await fetch(url,{signal:job.signal,cache:'no-store',redirect:'error'});
    if(!res.ok||!res.body)throw Error();
    const handle=await dir.getFileHandle(file,{create:true});
    const output=await handle.createWritable();
    let last=0;
    const meter=new TransformStream({transform(chunk,controller){
      controller.enqueue(chunk);
      if(!video)return;
      job.bytes+=chunk.length;
      if(Date.now()-last>450){last=Date.now();notify();}
    }});
    await res.body.pipeThrough(meter).pipeTo(output,{signal:job.signal});
    if(video){
      const blob=await handle.getFile();
      if(blob.size!==job.bytes||!mp4(new Uint8Array(await blob.slice(0,8).arrayBuffer())))throw Error();
    }
  }
  async function erase(r){
    const dir=await folder();
    for(const name of [r.filmId+'.mp4',r.poster,...r.subtitles.map(t=>t.file)].filter(Boolean)){
      try{await dir.removeEntry(name);}catch(e){if(e.name!=='NotFoundError')throw e;}
    }
  }
  async function run(r,job){
    const id=r.filmId;
    try{
      job.signal.throwIfAborted();
      save(id,{...r,status:'downloading'});
      const dir=await folder();
      const base='/Videos/'+encodeURIComponent(id);
      if(r.poster){
        // A small picture is enough for the list. Without it the cover is drawn: the film matters more.
        await write(dir,r.film.poster.replace(/maxWidth=\d+/,'maxWidth=320'),r.poster,job,false).catch(()=>{r={...r,poster:''};});
        job.signal.throwIfAborted();
      }
      for(const s of r.subtitles)await write(dir,PB.absoluteUrl(base+'/'+encodeURIComponent(r.mediaSourceId)+'/Subtitles/'+s.index+'/0/Stream.vtt'),s.file,job,false);
      const params=D.streamParams({quality:r.quality,mediaSourceId:r.mediaSourceId,audioIndex:r.audio?.index,
        burnIndex:r.burned?.index,deviceId:PB.deviceId(),playSessionId:r.playSessionId});
      await write(dir,PB.absoluteUrl(base+'/stream.mp4?'+new URLSearchParams(params)),id+'.mp4',job,true);
      job.signal.throwIfAborted();
      save(id,{...r,status:'done',bytes:job.bytes,doneAt:new Date().toISOString()});
    }catch(err){
      await erase(r).catch(()=>{});
      if(!job.signal.aborted)save(id,{...r,status:'failed',error:err.name==='QuotaExceededError'?tr('Espace insuffisant.'):tr('Copie impossible. Vérifie la connexion et les pistes choisies.')});
    }finally{jobs.delete(id);notify();awake();}
  }
  /** The screen stays on while films are coming: a phone that sleeps cuts them. */
  let lock=null;
  async function awake(){
    if(!jobs.size){lock?.release().catch(()=>{});lock=null;return;}
    if(lock&&!lock.released||document.hidden)return;
    try{lock=await navigator.wakeLock?.request('screen');}catch{/* not allowed: fine */}
    if(!jobs.size)awake();
  }
  document.addEventListener('visibilitychange',awake);
  function record({film,info,choice,series=null},addedAt){
    const id=film.id;
    const quality=D.capQuality(choice.quality,window.KinoFeatures.option('downloadsMaxQuality'));
    const expected=D.estimateBytes(quality,film.runtime);
    const sub=info.subtitleTracks.find(t=>t.index===choice.subtitleIndex);
    const r=D.cleanRecord({filmId:id,film,quality,series,expected,status:'queued',addedAt,poster:film.poster?id+'.jpg':'',
      audio:info.audioTracks.find(t=>t.index===choice.audioIndex)||info.audioTracks[0],
      subtitles:info.subtitleTracks.filter(t=>t.isExternal&&t.vttUrl&&!t.needsBurnIn).map(t=>({...t,file:id+'.s'+t.index+'.vtt'})),
      preferredSub:choice.subtitleIndex,burned:sub?.needsBurnIn?sub:null,mediaSourceId:info.mediaSourceId,
      playSessionId:'kino2-'+crypto.randomUUID(),durationTicks:info.durationTicks,chapters:info.chapters});
    if(!r)throw Error(tr('Ce titre ne peut pas être téléchargé.'));
    return r;
  }
  function enqueue(r){
    const job=Object.assign(new AbortController(),{bytes:0});
    jobs.set(r.filmId,job);
    save(r.filmId,r);
    job.done=queue=queue.catch(()=>{}).then(()=>run(r,job));
  }
  /** Several titles at once (a season), one after the other in this order. */
  async function startAll(entries){
    const base=Date.now();
    const list=entries.filter(e=>!jobs.has(e.film.id)&&get(e.film.id)?.status!=='done')
      .map((e,i)=>record(e,new Date(base+i).toISOString()));
    const space=await D.freeSpace();
    if(space!=null&&space<list.reduce((n,r)=>n+r.expected,0)*1.1)throw Error(tr('Espace insuffisant pour cette qualité.'));
    list.forEach(enqueue);
    awake();
    return list.length;
  }
  const start=(film,info,choice,{series=null}={})=>startAll([{film,info,choice,series}]);
  async function remove(id){
    if(!records()[id])return D.remove(id);
    const r=get(id),job=jobs.get(id);
    if(job){job.abort();PB.stopTranscode(r.playSessionId).catch(()=>{});await job.done;}
    await erase(r);
    URL.revokeObjectURL(posters.get(id));posters.delete(id);
    save(id,null);
  }
  /** film id -> address of the picture kept with each copy. */
  async function posterUrls(list){
    const all=records(),out=await D.posterUrls(list.filter(r=>!all[r.filmId]));
    const own=list.filter(r=>all[r.filmId]&&r.poster&&r.status==='done');
    const dir=own.length?await folder().catch(()=>null):null;
    if(dir)await Promise.all(own.map(async r=>{
      try{
        if(!posters.has(r.filmId))posters.set(r.filmId,URL.createObjectURL(await (await dir.getFileHandle(r.poster)).getFile()));
        out[r.filmId]=posters.get(r.filmId);
      }catch{/* no picture: the cover is drawn */}
    }));
    return out;
  }
  async function openLocal(r){
    if(!records()[r.filmId])return D.openLocal(r);
    const dir=await folder(),urls=[];
    const revoke=()=>urls.forEach(url=>URL.revokeObjectURL(url));
    async function read(name){
      const file=await (await dir.getFileHandle(name)).getFile();
      const url=URL.createObjectURL(file);urls.push(url);return url;
    }
    try{
      const url=await read(r.filmId+'.mp4'),subtitles=[];
      for(const s of r.subtitles)subtitles.push({...s,url:await read(s.file)});
      return {url,subtitles,revoke};
    }catch(err){revoke();throw err;}
  }
  window.KinoCopyStore={...D,get,list,start,startAll,remove,openLocal,posterUrls,
    supported:()=>!!navigator.storage?.getDirectory,
    retry:(id,film,info)=>{
      const r=get(id);
      return start(film,info,{quality:r.quality,audioIndex:r.audio?.index,subtitleIndex:r.burned?.index??r.preferredSub},{series:r.series});
    },
    savePosition(id,position){
      if(records()[id])save(id,{...get(id),position});else D.savePosition(id,position);
    },
    onChange(fn){listeners.add(fn);const off=D.onChange(fn);return ()=>{off();listeners.delete(fn);};}
  };
})();