// Kino v2 mockup: the demo catalogue. Artwork is generated (art.js) from each title's palette and motif,
// so the mockup ships no third-party image. Synopses are short originals written for the mockup.
// API: window.KinoData = { titles, byId(id), rows, progressOf(t) }
(function () {
  'use strict';
  if (window.KinoLive) return;

  const T = (id, title, year, by, mins, genres, palette, motif, line, extra = {}) =>
    ({ id, title, year, by, mins, genres, palette, motif, line, kind: 'film', ...extra });

  // Titles for all ages: the only ones a profile set to « tout public seulement » sees.
  const ALL_AGES = new Set(['chihiro', 'playtime', 'arrival', 'amelie', 'frieren']);
  const titles = [
    T('signal','Orbite · Le Signal',2018,'Lise Ardent',106,['Science-fiction'],['#146582','#0a1125','#92f7ee'],'orbit',
      'Iris capte un appel venu de sa propre station, daté de trente ans plus tôt.',{tech:['4K','HDR10','VF'],demo:true}),
    T('aube','Orbite · Avant l’aube',2020,'Lise Ardent',94,['Science-fiction'],['#c34b37','#1b1229','#ffcbb1'],'rings',
      'Avant le départ de la station, Sol et June enregistrent un message pour leurs successeurs.',{tech:['4K','VF'],demo:true}),
    T('echo','Orbite · Les Échos',2023,'Lise Ardent',98,['Science-fiction'],['#614678','#11131e','#f3c1a8'],'horizon',
      'Alors que la station dérive, Iris retrouve la trace de June dans les archives du bord.',{tech:['4K','VF'],demo:true}),
    T('blade82','Blade Runner',1982,'Ridley Scott',117,['Science-fiction','Thriller'],['#23556d','#0d172e','#ee7864'],'stripes',
      'Dans les rues de Los Angeles, Deckard traque des réplicants qui cherchent à prolonger leur vie.',{tech:['4K','HDR10','VF','VOSTFR']}),
    T('dune2','Dune · Deuxième partie',2024,'Denis Villeneuve',166,['Science-fiction','Aventure'],['#b74925','#201516','#ffb46e'],'sun',
      'Auprès de Chani et des Fremen, Paul doit choisir entre son amour et le destin qui lui est promis.',{tech:['4K','Dolby Vision','Atmos','VF','VOSTFR']}),
    T('mood', 'In the Mood for Love', 2000, 'Wong Kar-wai', 98, ['Drame', 'Romance'], ['#7a1020', '#e0a04a', '#1a0a10'], 'arch',
      'Hong Kong, 1962. Deux voisins découvrent que leurs conjoints se fréquentent, et apprennent à se taire ensemble.',
      { progress: 0.42, tech: ['4K', 'HDR10', 'VOSTFR'] }),
    T('bladerunner', 'Blade Runner 2049', 2017, 'Denis Villeneuve', 164, ['Science-fiction'], ['#d9651e', '#2a1408', '#f2c37a'], 'sun',
      'Un officier découvre un secret enfoui qui pourrait renverser l’ordre fragile entre humains et répliquants.',
      { progress: 0.71, tech: ['4K', 'Dolby Vision', 'Atmos', 'VF', 'VOSTFR'],
        versions: [{ label: '4K · Dolby Vision', detail: 'Le meilleur, pour la télé · 71 Go' }, { label: 'Full HD', detail: 'Plus léger, hors de la maison · 14 Go' }] }),
    T('chihiro', 'Le Voyage de Chihiro', 2001, 'Hayao Miyazaki', 125, ['Animation', 'Fantastique'], ['#2f7d8c', '#f0d7a1', '#b5452f'], 'bath',
      'Perdue dans un monde d’esprits, une fillette doit travailler dans un établissement de bains pour sauver ses parents.',
      { tech: ['1080p', 'VF', 'VOSTFR'] }),
    T('drive', 'Drive', 2011, 'Nicolas Winding Refn', 100, ['Thriller'], ['#ff3d9a', '#120614', '#4ad6ff'], 'grid',
      'Le jour, il est cascadeur. La nuit, il conduit pour des braqueurs. Une voisine change tout.',
      { tech: ['1080p', 'DTS-HD', 'VF'] }),
    T('paris', 'Paris, Texas', 1984, 'Wim Wenders', 145, ['Drame'], ['#c8362e', '#2b6b6b', '#f4e2b8'], 'horizon',
      'Un homme sort du désert après quatre ans d’absence et part retrouver la femme qu’il a perdue.',
      { progress: 0.12, tech: ['4K', 'HDR10', 'VOSTFR'] }),
    T('stalker', 'Stalker', 1979, 'Andreï Tarkovski', 162, ['Science-fiction', 'Drame'], ['#4f5b2e', '#c9b77d', '#1a1c12'], 'rings',
      'Un guide conduit deux hommes dans la Zone, vers une chambre qui exaucerait les désirs les plus secrets.',
      { tech: ['4K', 'VOSTFR'] }),
    T('dune', 'Dune', 2021, 'Denis Villeneuve', 155, ['Science-fiction', 'Aventure'], ['#c98a4b', '#3a2414', '#efd9b4'], 'dune',
      'Héritier d’une grande maison, un jeune homme arrive sur la planète la plus dangereuse de l’univers.',
      { tech: ['4K', 'Dolby Vision', 'Atmos', 'VF', 'VOSTFR'],
        versions: [{ label: '4K · Dolby Vision', detail: 'Le meilleur, pour la télé · 66 Go' }, { label: 'Full HD', detail: 'Plus léger, hors de la maison · 12 Go' }] }),
    T('her', 'Her', 2013, 'Spike Jonze', 126, ['Romance', 'Science-fiction'], ['#e2553f', '#f6c2a2', '#5b1d1a'], 'orbit',
      'Un écrivain solitaire tombe amoureux de la voix d’un système d’exploitation.',
      { tech: ['1080p', 'VF', 'VOSTFR'] }),
    T('mulholland', 'Mulholland Drive', 2001, 'David Lynch', 147, ['Mystère', 'Thriller'], ['#1b2a6b', '#e14b6e', '#06070f'], 'stripes',
      'Une jeune actrice et une femme amnésique enquêtent dans un Los Angeles qui se dérobe.',
      { tech: ['4K', 'HDR10', 'VOSTFR'] }),
    T('amelie', 'Le Fabuleux Destin d’Amélie Poulain', 2001, 'Jean-Pierre Jeunet', 122, ['Comédie', 'Romance'], ['#2e6b2a', '#d33a2c', '#f4c95d'], 'dots',
      'Une serveuse de Montmartre décide de réparer en secret la vie des autres.',
      { tech: ['4K', 'VF'] }),
    T('arrival', 'Premier Contact', 2016, 'Denis Villeneuve', 116, ['Science-fiction', 'Drame'], ['#9aa7a6', '#2e3638', '#e9eeea'], 'rings',
      'Une linguiste doit comprendre la langue de visiteurs venus d’ailleurs avant que le monde ne s’embrase.',
      { tech: ['4K', 'HDR10', 'Atmos', 'VF'] }),
    T('parasite', 'Parasite', 2019, 'Bong Joon-ho', 132, ['Thriller', 'Comédie'], ['#3f5a3c', '#d9d2b4', '#151b14'], 'stairs',
      'Une famille modeste s’infiltre, un à un, au service d’une famille aisée.',
      { tech: ['4K', 'HDR10', 'VOSTFR'] }),
    T('moonlight', 'Moonlight', 2016, 'Barry Jenkins', 111, ['Drame'], ['#2b3fa8', '#e05fa6', '#0b0f2a'], 'sun',
      'Trois chapitres de la vie d’un garçon de Miami, de l’enfance à l’âge adulte.',
      { tech: ['1080p', 'VOSTFR'] }),
    T('playtime', 'Playtime', 1967, 'Jacques Tati', 124, ['Comédie'], ['#8fa3b8', '#f2f2ee', '#2d3a48'], 'grid',
      'Monsieur Hulot se perd dans un Paris de verre et d’acier, le temps d’une journée.',
      { tech: ['4K', 'VF'] }),
    T('akira', 'Akira', 1988, 'Katsuhiro Ōtomo', 124, ['Animation', 'Science-fiction'], ['#d1201f', '#140608', '#f2efe6'], 'orbit',
      'Néo-Tokyo, 2019. Un jeune motard développe des pouvoirs qui menacent la ville entière.',
      { tech: ['4K', 'HDR10', 'VOSTFR'] }),
    T('portrait', 'Portrait de la jeune fille en feu', 2019, 'Céline Sciamma', 122, ['Drame', 'Romance'], ['#c4572a', '#1f3b4d', '#f1d3a6'], 'horizon',
      'Bretagne, 1770. Une peintre doit faire le portrait d’une jeune femme sans qu’elle le sache.',
      { tech: ['4K', 'VF'] }),
    T('severance', 'Severance', 2022, 'Dan Erickson', 50, ['Série', 'Thriller'], ['#3a6ea5', '#e7eef6', '#0d1b2a'], 'stripes',
      'Des employés ont accepté que leur mémoire soit séparée en deux : le travail d’un côté, la vie de l’autre.',
      { kind: 'serie', seasons: 2, episodes: [9, 10], at: [1, 1, 0], tech: ['4K', 'Dolby Vision', 'Atmos', 'VF'] }),
    T('bear', 'The Bear', 2022, 'Christopher Storer', 30, ['Série', 'Comédie', 'Drame'], ['#2a5c8a', '#f2b234', '#0f1a24'], 'stairs',
      'Un chef étoilé revient à Chicago reprendre la sandwicherie de son frère.',
      { kind: 'serie', seasons: 3, episodes: [8, 10, 10], at: [2, 4, 0.55], progress: 0.55, tech: ['4K', 'VF'] }),
    T('frieren', 'Frieren', 2023, 'Keiichirō Saitō', 24, ['Série', 'Animation', 'Fantastique'], ['#6aa08e', '#f3efe2', '#2b3b55'], 'dots',
      'Après la victoire, une magicienne elfe apprend ce que le temps signifie pour les humains.',
      { kind: 'serie', seasons: 1, episodes: [28], at: [1, 12, 0], tech: ['1080p', 'VOSTFR'] }),
    T('dark', 'Dark', 2017, 'Baran bo Odar', 55, ['Série', 'Science-fiction', 'Mystère'], ['#2f3b3a', '#b8c4b0', '#0a0d0c'], 'rings',
      'Dans une petite ville allemande, la disparition d’un enfant révèle une boucle de trente-trois ans.',
      { kind: 'serie', seasons: 3, episodes: [10, 8, 8], at: [3, 2, 0.3], progress: 0.3, tech: ['4K', 'HDR10', 'VF'] }),
  ].map((t) => (ALL_AGES.has(t.id) ? { ...t, age: 'tous' } : t));

  // All runtime displays follow the current profile's cut.
  for (const t of titles) {
    if (window.KinoCollection.editions(t.id).length) {
      Object.defineProperty(t,'mins',{enumerable:true,get:()=>window.KinoCollection.selected(t.id).mins});
    }
  }

  const byId = (id) => titles.find((t) => t.id === id) || null;
  const pick = (...ids) => ids.map(byId).filter(Boolean);

  const rows = [
    { id: 'resume', title: tr('Reprendre'), items: titles.filter((t) => t.progress) },
    { id: 'tonight', title: tr('Pour ce soir'), items: pick('her', 'amelie', 'moonlight', 'portrait', 'playtime', 'chihiro', 'paris') },
    { id: 'recent', title: tr('Ajoutés récemment'), items: pick('dune', 'parasite', 'arrival', 'akira', 'stalker', 'mulholland', 'drive') },
    { id: 'series', title: tr('Séries'), items: titles.filter((t) => t.kind === 'serie') },
    { id: 'classics', title: tr('Grands classiques'), items: pick('stalker', 'playtime', 'paris', 'mood', 'akira', 'mulholland') },
  ];

  /** How far the profile in use is in a title (0 to 1). The demo's progress belongs to the owner's profile. */
  const progressOf = (t) => (window.KinoStore.profile() === window.KinoStore.OWNER ? t.progress || 0 : 0);

  window.KinoData = { titles, byId, rows, progressOf };
})();
