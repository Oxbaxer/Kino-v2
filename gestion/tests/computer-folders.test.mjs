// Tests of what becomes of a folder of this computer once chosen (admin/computer-folders.js). node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../setup.js';
import '../admin/computer-folders.js';

const { rowsInUse, categoriesOf, cleanCategory, guessCategory, libraryFor, libraryName, freeName, usesOf, rowsOf } = globalThis.KinoAdminFolders;
const { guessKind } = globalThis.KinoSetup;

test('a second disk of films joins the library « Films », not another one', () => {
  const libs = [{ Name: 'Manga', CollectionType: 'movies' }, { Name: 'Films', CollectionType: 'movies' }];
  assert.equal(libraryFor(libs, 'movies').Name, 'Films');
  assert.equal(libraryFor([{ Name: 'Mes films', CollectionType: 'movies' }], 'movies').Name, 'Mes films');
  assert.equal(libraryFor([{ Name: 'Animés — Films', CollectionType: 'movies' }], 'movies'), null, 'ordinary films never join the anime');
  assert.equal(libraryFor(libs, 'tvshows'), null);
  assert.equal(freeName([{ Name: 'séries' }], 'Séries'), 'Séries 2');
});

test('a folder holding « Film » and « serie » is asked about folder by folder', () => {
  assert.deepEqual(rowsOf('Bibliotheque', ['Film', 'Musique', 'serie', 'Telechargements'], guessKind),
    [{ name: 'Film', sub: '/Film', kind: 'movies', category: '' }, { name: 'serie', sub: '/serie', kind: 'tvshows', category: '' }]);
});

test('a folder of films is asked about as a whole', () => {
  assert.deepEqual(rowsOf('Films', ['Alien (1979)'], guessKind), [{ name: 'Films', sub: '', kind: 'movies', category: '' }]);
  assert.equal(rowsOf('Mes vidéos', [], guessKind)[0].kind, '');
});

test('« Manga » with Films and Series goes to the anime libraries, or to those of an existing category « Manga »', () => {
  assert.deepEqual(rowsOf('Manga', ['Films', 'Series'], guessKind).map((r) => libraryName(r.kind, r.category)), ['Animés — Films', 'Animés — Séries']);
  const libs = [{ Name: 'Manga — Films', CollectionType: 'movies' }];
  assert.deepEqual(categoriesOf(libs), ['Manga']);
  const [film, serie] = rowsOf('manga', ['Films', 'Series'], guessKind, libs);
  assert.equal(libraryFor(libs, film.kind, film.category).Name, 'Manga — Films');
  assert.equal(libraryFor(libs, serie.kind, serie.category), null);
  assert.equal(guessCategory('Documentaires'), 'Documentaires');
  assert.equal(guessCategory('Bibliotheque'), '');
});

test('a folder already added can be changed: its rows say what the libraries hold', () => {
  const libs = [{ Name: 'Animés — Films', CollectionType: 'movies', Locations: ['/dossiers/manga/Films'] }, { Name: 'Séries', CollectionType: 'tvshows', Locations: ['/dossiers/manga/Series', '/dossiers/serie'] }];
  assert.deepEqual(rowsInUse(libs, '/dossiers/manga'), [
    { name: 'Films', sub: '/Films', library: 'Animés — Films', kind: 'movies', category: 'Animés' },
    { name: 'Series', sub: '/Series', library: 'Séries', kind: 'tvshows', category: '' }]);
  assert.deepEqual(rowsInUse(libs, '/dossiers/serie').map((r) => [r.name, r.sub]), [['', '']]);
});

test('a category typed by hand cannot break a library name', () => {
  assert.equal(cleanCategory(' Courts / métrages — « 1 » '), 'Courts métrages « 1 »');
  assert.equal(cleanCategory(null), '');
});

test('the libraries using a folder, and not those of a folder with a longer name', () => {
  const libs = [{ Name: 'Films', Locations: ['/media/Film', '/dossiers/Films'] }, { Name: 'Séries', Locations: ['/dossiers/Films 2', '/dossiers/Films/serie'] }];
  assert.deepEqual(usesOf(libs, '/dossiers/Films'), [{ name: 'Films', path: '/dossiers/Films' }, { name: 'Séries', path: '/dossiers/Films/serie' }]);
});
