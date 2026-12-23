// The pictures of the film along the bar: the server cuts them at regular times (Jellyfin's « trickplay ») and gives them
// many to a sheet. Where a moment is on its sheet is pure; a sheet is fetched once, when somebody looks there.
// API: window.KinoPreviews = { of, at, paint(el, previews, seconds), clear() }
(function(){
  'use strict';
  const WANTED=320,WAIT_MS=140,KEPT=12;
  /** What the server has for this version, or null. address(width): the first sheet's address. */
  function of(trickplay,sourceId,address){
    const sizes=Object.values(trickplay?.[sourceId]||{}).filter(s=>s.ThumbnailCount>0&&s.Interval>0&&s.Width>0&&s.Height>0&&s.TileWidth>0&&s.TileHeight>0);
    if(!sizes.length)return null;
    const s=sizes.reduce((a,b)=>Math.abs(b.Width-WANTED)<Math.abs(a.Width-WANTED)?b:a);
    return {url:address(s.Width).replace('/0.jpg','/{n}.jpg'),width:s.Width,height:s.Height,cols:s.TileWidth,rows:s.TileHeight,count:s.ThumbnailCount,intervalMs:s.Interval};
  }
  /** Where the picture of a moment is: its sheet, then its column and row there. */
  function at(p,seconds){
    const n=Math.min(p.count-1,Math.max(0,Math.floor(seconds*1000/p.intervalMs))),each=p.cols*p.rows,i=n%each;
    return {sheet:Math.floor(n/each),col:i%p.cols,row:Math.floor(i/p.cols)};
  }
  if(typeof window==='undefined'){module.exports={of,at};return;}

  const sheets=new Map();   // address → { ready, promise }
  const waiting=new WeakMap();
  async function load(address){
    const res=await fetch(address);
    if(!res.ok)throw new Error('preview '+res.status);
    const src=URL.createObjectURL(await res.blob());
    const img=new Image();
    img.src=src;
    try{await img.decode();}catch(err){URL.revokeObjectURL(src);throw err;}
    return {src,w:img.naturalWidth,h:img.naturalHeight};
  }
  function drop(address){
    const s=sheets.get(address);
    sheets.delete(address);
    s?.promise.then(x=>URL.revokeObjectURL(x.src),()=>{});
  }
  function sheet(address){
    let s=sheets.get(address);
    if(!s){
      s={ready:null,promise:load(address)};
      sheets.set(address,s);
      s.promise.then(x=>{s.ready=x;},()=>{if(sheets.get(address)===s)sheets.delete(address);});   // asked again next time
      if(sheets.size>KEPT)drop(sheets.keys().next().value);
    }
    return s;
  }
  function draw(el,p,{col,row},s){
    const cols=s.w/p.width,rows=s.h/p.height;
    el.style.backgroundImage=`url('${s.src}')`;
    el.style.backgroundSize=`${cols*100}% ${rows*100}%`;
    el.style.backgroundPosition=`${cols>1?col/(cols-1)*100:0}% ${rows>1?row/(rows-1)*100:0}%`;
  }
  /** Shows the picture of a moment in `el`. A sheet not here yet is asked only if the viewer stays a little. */
  function paint(el,p,seconds){
    const spot=at(p,seconds),address=p.url.replace('{n}',spot.sheet);
    clearTimeout(waiting.get(el));
    el.dataset.at=address+spot.col+','+spot.row;
    const here=sheets.get(address)?.ready;
    if(here){draw(el,p,spot,here);return;}
    const mine=el.dataset.at;
    waiting.set(el,setTimeout(()=>sheet(address).promise.then(s=>{if(el.dataset.at===mine)draw(el,p,spot,s);},()=>{}),WAIT_MS));
  }
  const clear=()=>[...sheets.keys()].forEach(drop);
  window.KinoPreviews={of,at,paint,clear};
})();
