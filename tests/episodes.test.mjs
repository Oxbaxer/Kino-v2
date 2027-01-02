import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const load=name=>createRequire(import.meta.url)('../web/js/'+name+'.js');
const {sortBonus,ordered,upNext,seasonName,seasonCount,shuffled,queue,mark,gather,seasonShort}=load('episodes');
const ep=(season,n,o={})=>({id:'e'+season+n,season,ep:n,seen:0,lastPlayed:0,...o});
test('bonus folders leave the seasons, and take their own names back',()=>{
  const root='/dossiers/serie/Kaamelott (2005)';
  const item=(path,s,n,name,o={})=>({Id:path,Path:root+'/'+path,ParentIndexNumber:s,IndexNumber:n,Name:name,SeasonName:'Livre I',Overview:'x',ImageTags:{Primary:'a'},...o});
  const out=sortBonus([item('Livre I/Bonus/Pilote 10 - Le Labyrinthe.mkv',1,10,'Le négociateur'),item('Livre I/K.S01E001.mkv',1,1,'Heat'),item('Livre I/Bonus/Pilote 01 - Le Duel.mkv',1,1,'Heat'),
    item('Livre VI/Bonus/Betisier Livre VI.mkv',null,null,'Betisier Livre VI'),item('Livre V/Bonus/Entretien juin 2008.mkv',20,8,'Entretien juin'),item('Supplements/Acte VI.mkv',null,null,'Acte VI')],root);
  assert.deepEqual(out.map(e=>[e.ParentIndexNumber,e.IndexNumber,e.Name]),[[1,1,'Heat'],[0,1,'Pilote 01 - Le Duel'],[0,2,'Pilote 10 - Le Labyrinthe'],
    [0,3,'Entretien juin 2008'],[0,4,'Betisier Livre VI'],[0,5,'Acte VI']]);
  assert.deepEqual([out[1].Overview,out[1].ImageTags],['',{}]);
});
test('a series called « Extras », and one without any number, keep their episodes',()=>{
  const own=[{Path:'/s/Extras/Season 1/a.mkv',ParentIndexNumber:1,IndexNumber:1}];
  assert.equal(sortBonus(own,'/s/Extras'),own);
  const plain=[{Path:'/s/X/a.mkv'},{Path:'/s/X/b.mkv'}];
  assert.equal(sortBonus(plain,'/s/X'),plain);
  assert.equal(sortBonus([{ParentIndexNumber:0,IndexNumber:3,Name:'Spécial'},{Path:'/s/X/Extrasensoriel/c.mkv',ParentIndexNumber:1,IndexNumber:1}],'/s/X')[1].ParentIndexNumber,1);
});
test('bonus videos come after the seasons, never before the first episode',()=>{
  const list=ordered([ep(0,1),ep(2,1),ep(1,2),ep(1,1)]);
  assert.deepEqual(list.map(e=>e.id),['e11','e12','e21','e01']);
  assert.equal(upNext(list).id,'e11');
});
test('the next episode follows the last one watched, not the first one skipped',()=>{
  const list=[ep(1,1),ep(1,2,{seen:1,lastPlayed:5}),ep(1,3),ep(0,1)];
  assert.equal(upNext(list).id,'e13');
});
test('an episode left half-way comes back first, even when seen before',()=>{
  assert.equal(upNext([ep(1,1,{seen:1,lastPlayed:2}),ep(1,2,{seen:.4,lastPlayed:3}),ep(1,3)]).id,'e12');
});
test('a series seen to its end starts again; a skipped episode is offered before that',()=>{
  assert.equal(upNext([ep(1,1,{seen:1,lastPlayed:1}),ep(1,2,{seen:1,lastPlayed:2})]).id,'e11');
  assert.equal(upNext([ep(1,1),ep(1,2,{seen:1,lastPlayed:2})]).id,'e11');
  assert.equal(upNext([]),null);
});
test('a whole season marked at once leads to the following season',()=>{
  const list=[ep(1,1),ep(1,2),ep(2,1)];
  assert.equal(upNext(mark(list,['e11','e12'],true,9)).id,'e21');
  const undone=mark(mark(list,['e11'],true,9),['e11'],false,10);
  assert.deepEqual([undone[0].seen,undone[0].lastPlayed],[0,0]);
  assert.equal(list[0].seen,0);
});
test('seasons keep their own names, generic ones are said in French',()=>{
  assert.equal(seasonName(0,'Specials'),'Bonus');
  assert.equal(seasonName(2,'Season 2'),'Saison 2');
  assert.equal(seasonName(1,'Livre I'),'Livre I');
  assert.equal(seasonName(3),'Saison 3');
});
test('a series kept in two folders shows the seasons of both',()=>{
  const file=(series,root,s,n)=>({Id:series+s+'-'+n,SeriesId:series,SeriesName:'South Park',ParentIndexNumber:s,IndexNumber:n,Path:root+'/South Park/Saison '+s+'/E'+n+'.mkv'});
  const main={Id:'new',Type:'Series',Name:'South Park',ProductionYear:1997,ProviderIds:{Tvdb:'75897'},Path:'/media/serie/South Park'};
  const other={Id:'x',Type:'Series',Name:'Pulse',ProviderIds:{Tvdb:'1'},Path:'/dossiers/serie/Pulse'};
  const twin={Id:'old',Type:'Series',Name:'South Park',ProviderIds:{Tvdb:'75897',Tmdb:'2190'},Path:'/dossiers/serie/South Park'};
  const list=[file('new','/media/serie',1,1),file('new','/media/serie',1,2),file('old','/dossiers/serie',26,1),file('old','/dossiers/serie',1,2)];
  const {episodes,home}=gather([main,other],list,[twin]);
  assert.deepEqual(episodes.get('new').map(e=>e.Id),['new1-1','new1-2','old26-1'],'the same episode in both folders shows once');
  assert.equal(home.get('old'),'new');
  assert.equal(episodes.has('x'),false);
  // The other folder's page could not be read: its episodes still say the name of their series.
  assert.equal(gather([main,other],list).episodes.get('new').length,3);
  // Same name, another series: never mixed.
  const remake={...twin,ProviderIds:{Tvdb:'9'}};
  assert.equal(gather([main],list,[remake]).episodes.get('new').length,2);
  assert.equal(gather([main],list,[{...twin,ProviderIds:{},ProductionYear:2020}]).episodes.get('new').length,2);
});
test('the count is right for one episode',()=>{
  assert.equal(seasonCount([ep(1,1)]),'1 épisode');
  assert.equal(seasonCount([ep(1,1),ep(1,2,{seen:1})]),'1 sur 2 vu');
  assert.equal(seasonCount([ep(1,1,{seen:1})]),'Tout est vu');
});
test('random play goes through every episode once, and back',()=>{
  const list=[ep(1,1),ep(1,2),ep(1,3),ep(0,1)];
  const q=queue(list,()=>0);
  assert.deepEqual([...q.list].map(String).sort(),['1,1','1,2','1,3']);
  assert.equal(q.at,0);
  assert.deepEqual([...shuffled(list,()=>.99)],list);
});
test('random play covers every season of the series, or only the one asked for',()=>{
  const list=[ep(1,1),ep(1,2),ep(2,1),ep(3,1),ep(0,1)];
  assert.deepEqual([...queue(list).list].map(String).sort(),['1,1','1,2','2,1','3,1']);
  assert.deepEqual([...queue(list.filter(e=>e.season===1)).list].map(String).sort(),['1,1','1,2']);
  assert.deepEqual([...queue(list.filter(e=>e.season===0)).list].map(String),['0,1'],'the bonus videos, when they are the season on screen');
});
test('with many seasons the picker shows their number, and keeps a name of their own',()=>{
  assert.equal(seasonShort(12,seasonName(12,'Season 12')),'12');
  assert.equal(seasonShort(5,seasonName(5,'Livre V')),'Livre V');
  assert.equal(seasonShort(0,seasonName(0)),'Bonus');
});
