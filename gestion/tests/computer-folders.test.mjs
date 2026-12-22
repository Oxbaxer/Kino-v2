// Tests of what becomes of a folder of this computer once chosen (admin/computer-folders.js). node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../setup.js';
import '../admin/computer-folders.js';

const { libraryFor, freeName, usesOf, rowsOf } = globalThis.KinoAdminFolders;
const { guessKind } = globalThis.KinoSetup;

test('a second disk of films joins the library « Films », not another one', () => {
  const libs = [{ Name: 'Manga', CollectionType: 'movies' }, { Name: 'Films', CollectionType: 'movies' }];
  assert.equal(libraryFor(libs, 'movies').Name, 'Films');
  assert.equal(libraryFor(libs.slice(0, 1), 'movies').Name, 'Manga');
  assert.equal(libraryFor(libs, 'tvshows'), null);
  assert.equal(freeName([{ Name: 'séries' }], 'Séries'), 'Séries 2');
});

test('a folder holding « Film » and « serie » is asked about folder by folder', () => {
  assert.deepEqual(rowsOf('Bibliotheque', ['Film', 'Musique', 'serie', 'Telechargements'], guessKind),
    [{ name: 'Film', sub: '/Film', kind: 'movies' }, { name: 'serie', sub: '/serie', kind: 'tvshows' }]);
});

test('a folder of films is asked about as a whole', () => {
  assert.deepEqual(rowsOf('Films', ['Alien (1979)'], guessKind), [{ name: 'Films', sub: '', kind: 'movies' }]);
  assert.equal(rowsOf('Mes vidéos', [], guessKind)[0].kind, '');
});

test('the libraries using a folder, and not those of a folder with a longer name', () => {
  const libs = [{ Name: 'Films', Locations: ['/media/Film', '/dossiers/Films'] }, { Name: 'Séries', Locations: ['/dossiers/Films 2', '/dossiers/Films/serie'] }];
  assert.deepEqual(usesOf(libs, '/dossiers/Films'), [{ name: 'Films', path: '/dossiers/Films' }, { name: 'Séries', path: '/dossiers/Films/serie' }]);
});
