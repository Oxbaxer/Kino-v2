// The English of Kino v2's own screens (web/js/lang.js, lang-en.js).
import './lang.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const files=readdirSync(new URL('../web/js',import.meta.url)).filter(f=>f.endsWith('.js')&&!/^(lang|lang-en|i18n)\.js$/.test(f));
const en={};
runInNewContext(read('web/js/lang-en.js'),{KinoLang:{add:x=>Object.assign(en,x)}});
const text=s=>s.replace(/\\n/g,'\n').replace(/\\(.)/g,'$1');
const Q="'((?:[^'\\\\\\n]|\\\\.)*)'";
/** Every sentence given to tr or trn in one file. */
function sentences(src){
  const one=[...src.matchAll(new RegExp('\\btr\\('+Q,'g'))].map(m=>text(m[1]));
  const many=[...src.matchAll(new RegExp("\\btrn\\([^']*?"+Q+',\\s*'+Q,'g'))].flatMap(m=>[text(m[1]),text(m[2])]);
  return [...one,...many];
}
const values=s=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();

test('every sentence of the screens has its English, with the same values in it',()=>{
  let count=0;
  for(const f of files)for(const fr of sentences(read('web/js/'+f))){
    count++;
    assert.ok(Object.hasOwn(en,fr),f+': no English for « '+fr+' »');
    assert.deepEqual(values(en[fr]),values(fr),f+': '+fr);
  }
  assert.ok(count>900,String(count));
});

test('the words written in index.html have their English too',()=>{
  const html=read('web/index.html').replace(/<(script|svg|head|title)[\s\S]*?<\/\1>/g,'').replace(/<!--[\s\S]*?-->/g,'');
  const shown=[...html.matchAll(/>([^<>]+)</g),...html.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)].map(m=>m[1].trim());
  const same=/^(kino|T|0|×|OK|← → ↑ ↓|5 min|15 min|Notifications|Sections|Administration|Films|Opaque)?$/;
  for(const fr of shown)assert.ok(same.test(fr)||Object.hasOwn(en,fr),'no English for « '+fr+' »');
  assert.ok(Object.hasOwn(en,'Lecture|texte'));
});

test('no French sentence is left out of tr in the screens',()=>{
  const demo=/^(data|catalogue|collection)\.js$/;   // invented titles, or words of the films themselves
  for(const f of files.filter(f=>!demo.test(f))){
    const rest=read('web/js/'+f).replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[\s;{}])\/\/.*$/gm,'$1')
      .replace(new RegExp('\\btrn?\\('+Q,'g'),'(').replace(new RegExp(',\\s*'+Q+',\\s*'+Q,'g'),(all,a,b)=>/\{\w+\}|’|^\p{Ll}/u.test(a+b)?'':all);
    for(const line of rest.split('\n')){
      if(/^\s*'[^']+':\['/.test(line))continue;   // names of the administration's groups, given to tr when shown
      const left=line.match(/(?:'[^'\n]*|>[^<\n]*|`[^`\n]*)(?:[éèêàçù]|\w’\w)[^'<`\n]*/);
      assert.ok(!left||/localeCompare|genres|includes|Science|test\(|Français'|\[tr\(/.test(line),f+': '+(left&&left[0]));
    }
  }
});

test('the engine is one file, read before every other script; English only when chosen',()=>{
  const html=read('web/index.html');
  const scripts=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(scripts.slice(0,2),['js/i18n.js','js/lang.js']);
  assert.ok(!scripts.includes('js/lang-en.js'));
  const load=lang=>{
    const written=[];
    const window={KinoI18n:{...KinoI18n,lang}};
    runInNewContext(read('web/js/lang.js'),{window,document:{write:s=>written.push(s)}});
    return written.join('');
  };
  assert.equal(load('fr'),'');
  assert.match(load('en'),/js\/lang-en\.js/);
  const shared=[];
  runInNewContext(read('gestion/i18n/load.js'),{KinoI18n:{lang:'en'},document:{write:s=>shared.push(s)}});
  assert.deepEqual(shared.map(s=>s.match(/i18n\/(en-[\w-]+\.js)/)[1]).sort(),readdirSync(new URL('../gestion/i18n',import.meta.url)).filter(f=>f.startsWith('en-')).sort());
});
