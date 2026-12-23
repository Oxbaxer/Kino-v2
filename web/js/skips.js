// « Passer le générique »: many files name their chapters (Intro, Opening, Recap, Credits). What to offer, and when, is pure.
// API: window.KinoSkips = { kind, label, ranges, at }
(function(){
  'use strict';
  const NAMES=[
    ['intro',/^(intro(duction)?|opening( credits)?|op|title sequence|main titles?|generique( de debut)?)$/i],
    ['recap',/^(recap|previously( on.*)?|resume|precedemment)$/i],
    ['credits',/^((end|closing|ending) ?(credits?|titles?)|credits?|ending|ed|outro|generique de fin)$/i],
  ];
  const MIN_S=8,MAX_S=300;
  /** What a chapter's own name says it is: 'intro', 'recap', 'credits', or ''. */
  const plain=name=>String(name||'').trim().normalize('NFD').replace(/\p{M}/gu,'');
  const kind=name=>NAMES.find(([,re])=>re.test(plain(name)))?.[0]||'';
  /** A chapter's name in the viewer's language, when it is one of the usual ones. */
  function label(name){
    const number=/^(?:chapter|chapitre)\s*0*(\d+)$/i.exec(plain(name));
    if(number)return tr('Chapitre {x}',{x:number[1]});
    return {intro:tr('Générique'),recap:tr('Résumé'),credits:tr('Générique de fin')}[kind(name)]||name;
  }
  /**
   * What the player offers along the way: { kind, label, from, to } in seconds. Credits only lead to a next episode.
   * An opening far too long is not one: some files name « Intro » their whole first part.
   */
  function ranges(chapters,dur,hasNext){
    return chapters.flatMap((c,i)=>{
      const to=chapters[i+1]?.at??dur,long=to-c.at;
      if(!c.kind||long<MIN_S)return [];
      if(c.kind==='credits')return hasNext&&c.at>dur/2?[{kind:'next',label:tr('Épisode suivant'),from:c.at,to}]:[];
      return long<=MAX_S&&c.at<dur/2?[{kind:c.kind,label:c.kind==='intro'?tr('Passer le générique'):tr('Passer le résumé'),from:c.at,to}]:[];
    });
  }
  /** What to offer at `pos`: nothing in the very last second, where the button would only flicker. */
  const at=(list,pos)=>list.find(r=>pos>=r.from&&pos<r.to-1)||null;
  if(typeof window==='undefined'){module.exports={kind,label,ranges,at};return;}
  window.KinoSkips={kind,label,ranges,at};
})();
