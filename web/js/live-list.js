// « Ma liste » is the server's private playlist « À voir », the one Kino v1 uses. The server says what is in it;
// the order chosen by dragging stays on this device (mylist.js).
(function(){
  'use strict';
  const NAME=tr('À voir');
  /** The order kept here, without what left the server's list, then what was added elsewhere. */
  function merge(order,server){
    const kept=order.filter(id=>server.includes(id));
    return [...kept,...server.filter(id=>!kept.includes(id))];
  }
  const changes=(before,after)=>({add:after.filter(id=>!before.includes(id)),remove:before.filter(id=>!after.includes(id))});
  /** Title id → its playlist entries. A series is stored as its episodes. */
  function owners(items,home=new Map()){
    const map=new Map();
    for(const i of items){
      const own=i.SeriesId||i.Id,id=home.get(own)||own;
      map.set(id,[...(map.get(id)||[]),i.PlaylistItemId].filter(Boolean));
    }
    return map;
  }
  if(typeof window==='undefined'){module.exports={merge,changes,owners};return;}
  const live=window.KinoLive;
  if(!live)return;
  const q=encodeURIComponent;
  const api=(...a)=>window.KinoServer.api(...a);
  let known=[],ready=false,home=new Map(),queue=Promise.resolve();
  const items=async id=>(await api('/Playlists/'+q(id)+'/Items?userId='+q(live.uid)))?.Items||[];
  /** The user's own « À voir »: someone else's public list may carry the same name. */
  async function playlist(){
    const found=(await api('/Items?userId='+q(live.uid)+'&IncludeItemTypes=Playlist&Recursive=true'))?.Items||[];
    for(const p of found.filter(p=>p.Name===NAME)){
      const mine=await api('/Playlists/'+q(p.Id)+'/Users/'+q(live.uid)).catch(()=>null);
      if(mine?.CanEdit===true)return p.Id;
    }
    return null;
  }
  async function load(){
    await queue;   // never read over a change still being written
    await fetchList();
  }
  async function fetchList(){
    try{
      const id=await playlist();
      known=id?[...owners(await items(id),home).keys()]:[];
      ready=true;
    }catch{ready=false;}
  }
  async function push({add,remove}){
    let id=await playlist();
    if(remove.length&&id){
      const map=owners(await items(id),home);
      const entries=remove.flatMap(t=>map.get(t)||[]);
      if(entries.length)await api('/Playlists/'+q(id)+'/Items?entryIds='+entries.map(q).join(','),{method:'DELETE'});
    }
    if(!add.length)return;
    if(!id){
      await api('/Playlists',{method:'POST',body:{Name:NAME,Ids:add,UserId:live.uid,MediaType:'Video',IsPublic:false}});
      return;
    }
    const there=owners(await items(id),home);
    const missing=add.filter(t=>!there.has(t));
    if(missing.length)await api('/Playlists/'+q(id)+'/Items?ids='+missing.map(q).join(',')+'&userId='+q(live.uid),{method:'POST'});
  }
  /** The list on screen changed: tell the server what came in or went out, one change after the other. */
  function sync(before,after){
    const change=changes(before,after);
    if(!change.add.length&&!change.remove.length)return;
    known=[...after];
    queue=queue.then(()=>push(change)).catch(async()=>{
      await fetchList();
      live.say(tr('Ta liste n’a pas pu être enregistrée sur le serveur. Réessaie dans un instant.'));
      dispatchEvent(new Event('kino:list'));
      dispatchEvent(new Event('kino:refreshed'));
    });
  }
  /** The list to show, from the order kept on this device. The first time, titles only known here are sent. */
  function start(order){
    if(!ready)return order;
    const S=window.KinoStore;
    const first=!S.read('kino2.list.shared',()=>false);
    if(first){
      const local=order.filter(id=>window.KinoData.byId(id));
      const all=merge([...local],[...local,...known.filter(id=>!local.includes(id))]);
      const add=local.filter(id=>!known.includes(id));
      known=all;
      queue=queue.then(()=>add.length?push({add,remove:[]}):null).then(()=>S.write('kino2.list.shared',true))
        .catch(()=>live.say(tr('Ta liste n’a pas encore pu être copiée sur le serveur. Kino réessaiera.')));
      return all;
    }
    return merge(order,known);
  }
  /** A series filed in two folders: its episodes in the list count for the one the library shows (`gather`). */
  function adopt(map){
    home=map;
    known=[...new Set(known.map(id=>home.get(id)||id))];
  }
  live.list={load,start,sync,adopt,ready:()=>ready};
})();
