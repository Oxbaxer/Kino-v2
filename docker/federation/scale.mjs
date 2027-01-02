// How big can it get? 100 friends of 2,000 titles each, kept in one local file: node scale.mjs (nothing else is needed).
import { DatabaseSync } from 'node:sqlite';
import { rmSync, statSync } from 'node:fs';
const FILE = '/tmp/scale.db', KINOS = 100, TITLES = 2000, WORKS = 40_000;
rmSync(FILE, { force: true });
const db = new DatabaseSync(FILE);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA cache_size=-8000;
  CREATE TABLE work (id INTEGER PRIMARY KEY, name TEXT, year INT, about TEXT);
  CREATE TABLE copy (work INT, kino INT, remote TEXT, width INT, added INT, PRIMARY KEY (work, kino)) WITHOUT ROWID;
  CREATE INDEX copy_new ON copy (added); CREATE INDEX copy_kino ON copy (kino);
  CREATE VIRTUAL TABLE find USING fts5 (name, content='work', content_rowid='id', prefix='2 3');`);
const words = 'nuit jour ville mer route ombre maison train soleil hiver lettre voyage silence jardin enfant étoile'.split(' ');
const word = (n) => words[n % words.length];
const addWork = db.prepare('INSERT INTO work VALUES (?,?,?,?)'), addName = db.prepare('INSERT INTO find (rowid, name) VALUES (?,?)'), addCopy = db.prepare('INSERT OR IGNORE INTO copy VALUES (?,?,?,?,?)');
let t = performance.now();
const ms = () => { const d = performance.now() - t; t = performance.now(); return d; };
db.exec('BEGIN');
for (let i = 1; i <= WORKS; i++) { const name = `${word(i)} ${word(i * 7 + 3)} ${i}`; addWork.run(i, name, 1930 + i % 97, 'Un résumé de film de longueur habituelle, pour que la taille soit honnête. '.repeat(5)); addName.run(i, name); }
for (let k = 1; k <= KINOS; k++) for (let i = 0; i < TITLES; i++) addCopy.run(1 + Math.floor(WORKS * Math.random() ** 2), k, 'f'.repeat(32), 1920, i * 1000 + k);
db.exec('COMMIT');
console.log(`first fill: ${(ms() / 1000).toFixed(1)} s, file ${(statSync(FILE).size / 1e6).toFixed(0)} MB`);
const time = (name, sql, ...args) => { const q = db.prepare(sql), all = []; let n; for (let i = 0; i < 30; i++) { ms(); n = q.all(...args).length; all.push(ms()); } all.sort((a, b) => a - b); console.log(`${name}: ${all[15].toFixed(1)} ms (slowest ${all[29].toFixed(1)}), ${n} rows`); };
console.log(db.prepare('SELECT count(*) copies, count(DISTINCT work) titles FROM copy').get());
time('search "voy"', `SELECT w.id, w.name, w.year, count(*) n FROM find f JOIN work w ON w.id = f.rowid JOIN copy c ON c.work = w.id WHERE find MATCH ? GROUP BY w.id LIMIT 40`, 'voy*');
time('newest', `SELECT DISTINCT work FROM (SELECT work FROM copy ORDER BY added DESC LIMIT 400) LIMIT 40`);
time('who has this film', 'SELECT kino, remote, width FROM copy WHERE work = ?', 12);
time('a page of the catalogue', 'SELECT w.id, w.name FROM work w WHERE w.id > ? AND EXISTS (SELECT 1 FROM copy c WHERE c.work = w.id) ORDER BY w.id LIMIT 60', 20000);
ms(); db.prepare('DELETE FROM copy WHERE kino = ?').run(50); console.log(`one friend leaves: ${ms().toFixed(0)} ms`);
console.log(`memory ${(process.memoryUsage().rss / 1e6).toFixed(0)} MB`);
