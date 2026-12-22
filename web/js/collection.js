// Demo catalogue metadata. Orbite and its cast are fictional. All bonus material is simulated.
(function () {
  'use strict';
  const sets = [
    ['orbite','Orbite',['aube','signal','echo']],
    ['replicants','Blade Runner',['blade82','bladerunner']],
    ['arrakis','Dune',['dune','dune2']],
    ['paris-ville','Paris en mouvement',['playtime','amelie']],
    ['japon-animation','Animation japonaise',['akira','chihiro']]
  ];
  const cast = new Map(Object.entries({
    signal:[['Alma Varenne','Iris'],['Nils Orval','Sol']],
    aube:[['Nils Orval','Sol'],['Mina Valdor','June']],
    echo:[['Alma Varenne','Iris'],['Mina Valdor','June']],
    blade82:[['Harrison Ford','Rick Deckard'],['Sean Young','Rachael']],
    bladerunner:[['Ryan Gosling','K'],['Harrison Ford','Rick Deckard'],['Ana de Armas','Joi']],
    dune:[['Timothée Chalamet','Paul Atréides'],['Zendaya','Chani'],['Rebecca Ferguson','Jessica']],
    dune2:[['Zendaya','Chani'],['Timothée Chalamet','Paul Atréides'],['Austin Butler','Feyd-Rautha']],
    drive:[['Ryan Gosling','Le chauffeur'],['Carey Mulligan','Irene']],
    arrival:[['Amy Adams','Louise Banks'],['Jeremy Renner','Ian Donnelly']],
    her:[['Joaquin Phoenix','Theodore'],['Amy Adams','Amy'],['Scarlett Johansson','Samantha · voix']],
    mood:[['Maggie Cheung','Su Li-zhen'],['Tony Leung','Chow Mo-wan']],
    chihiro:[['Rumi Hiiragi','Chihiro · voix originale']],
    paris:[['Harry Dean Stanton','Travis'],['Nastassja Kinski','Jane']],
    stalker:[['Alexandre Kaïdanovski','Le Stalker']],
    mulholland:[['Naomi Watts','Betty'],['Laura Harring','Rita']],
    amelie:[['Audrey Tautou','Amélie'],['Mathieu Kassovitz','Nino']],
    parasite:[['Song Kang-ho','Ki-taek'],['Choi Woo-shik','Ki-woo']],
    moonlight:[['Trevante Rhodes','Chiron adulte'],['Mahershala Ali','Juan']],
    playtime:[['Jacques Tati','Monsieur Hulot']],
    akira:[['Mitsuo Iwata','Kaneda · voix originale']],
    portrait:[['Noémie Merlant','Marianne'],['Adèle Haenel','Héloïse']]
  }));
  const cuts = new Map([
    ['signal', [{name:'Montage cinéma',mins:106,detail:'Le récit original'}, {name:'Version longue',mins:122,detail:'16 min de plus sur la vie à bord'}]],
    ['blade82', [{name:'Version cinéma',mins:117,detail:'1982 · Avec voix off'}, {name:'Final Cut',mins:117,detail:'2007 · Montage de Ridley Scott'}]],
    ['echo', [{name:'Montage cinéma',mins:98,detail:'La conclusion originale'}, {name:'Montage alternatif',mins:102,detail:'Un autre épilogue'}]]
  ]);
  const extras = new Map([
    ['signal',[['Making-of','Construire la station',720],['Scène coupée','Le dernier message',184],['Entretien','Un silence en apesanteur',420]]],
    ['aube',[['Making-of','Avant le premier vol',390]]],
    ['echo',[['Scène coupée','La cabine vide',148]]],
    ['dune',[['Making-of','Le son du désert',540],['Décors','La lumière d’Arrakis',300]]],
    ['dune2',[['Décors','Au cœur des dunes',465]]],
    ['blade82',[['Décors','La ville sous la pluie',385]]],
    ['bladerunner',[['Making-of','La couleur du futur',660],['Décors','Une ville de verre',255]]],
    ['playtime',[['Décors','Une ville pour Hulot',315]]]
  ]);
  const credits = id => (typeof window !== 'undefined' && window.KinoData?.byId(id)?.credits) || cast.get(id) || [];
  const editions = id => cuts.get(id) || [];
  const edition = (id,index) => editions(id)[index] || editions(id)[0];
  const supplements = id => (extras.get(id) || []).map(([type,title,seconds])=>({type,title,seconds}));
  const bonus = (id,index) => Number.isInteger(index) ? supplements(id)[index] : undefined;
  function groups(pool,mode) {
    const films = pool.filter(t=>t.kind==='film').sort((a,b)=>a.year-b.year);
    if (mode==='sagas' && typeof window!=='undefined' && window.KinoLive) return window.KinoLibraryFacts.sagas(window.KinoLive.sagas||[],films);
    if (mode==='sagas') return sets.map(([key,title,story])=>({
      key,title,story,items:films.filter(t=>story.includes(t.id))
    })).filter(g=>g.items.length>1).map(g=>({...g,story:g.story.filter(id=>g.items.some(t=>t.id===id))}));
    const people = new Map();
    for (const t of films) for (const [name] of credits(t.id)) {
      if (!people.has(name)) people.set(name,{key:name,title:name,items:[]});
      people.get(name).items.push(t);
    }
    return [...people.values()].sort((a,b)=>b.items.length-a.items.length || a.title.localeCompare(b.title,'fr'));
  }
  function ordered(group,story) {
    return story ? [...group.items].sort((a,b)=>group.story.indexOf(a.id)-group.story.indexOf(b.id)) : group.items;
  }
  const discs = pool => pool.filter(t=>t.kind==='film' && (editions(t.id).length || extras.has(t.id)));
  const api = {discs,credits,editions,edition,bonus,supplements,groups,ordered};
  if (typeof window==='undefined') { module.exports=api; return; }
  let choices;
  function load() { choices=window.KinoStore.read('kino2.cuts',()=>({})) || {}; }
  load();
  addEventListener('kino:profile',load);
  function choose(id,index) {
    if (!editions(id)[index]) return;
    choices[id]=index;
    window.KinoStore.write('kino2.cuts',choices);
  }
  window.KinoCollection = {...api,choose,selected:id=>edition(id,choices[id])};
})();
