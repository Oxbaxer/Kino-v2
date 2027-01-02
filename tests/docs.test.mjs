// The guides: each exists in French and in English with the same parts, every link leads somewhere, and the settings they name exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), 'utf8').replace(/\r/g, '');
const PAIRS = [
  ['README.md', 'README.en.md'], ['docs/TECHNIQUE.md', 'docs/TECHNICAL.md'], ['docs/FEDERATION.md', 'docs/FEDERATION.en.md'], ['docs/PLAN.md', 'docs/PLAN.en.md'], ['docs/FEDERATION-PROTOCOL.md', 'docs/FEDERATION-PROTOCOL.en.md'],
  ['docs/INSTALLATION.md', 'docs/INSTALLATION.en.md'], ['installation/README.md', 'installation/README.en.md'], ['docker/README.md', 'docker/README.en.md'], ['android-tv/README.fr.md', 'android-tv/README.md'],
];
const OTHERS = ['docs/README.md', 'docs/DESIGN.md', 'docker/federation/README.md', 'services/ratings/README.md', ...readdirSync(join(ROOT, 'docs/contrats')).map((f) => `docs/contrats/${f}`)];
const prose = (text) => text.replace(/^ *```[\s\S]*?^ *```/gm, '');
const headings = (text) => [...prose(text).matchAll(/^(#+) (.+)$/gm)].map(([, level, title]) => ({ level: level.length, title }));
const anchor = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

test('each guide has the same parts and the same commands in both languages', () => {
  const commands = (text) => [...text.matchAll(/^ *```(?:sh|powershell)\n([\s\S]*?)^ *```/gm)].map(([, code]) => code.replace(/#.*/g, '').replace(/\s+/g, ' ').trim());
  for (const [fr, en] of PAIRS) {
    const [a, b] = [read(fr), read(en)];
    assert.deepEqual(headings(b).map((h) => h.level), headings(a).map((h) => h.level), `${en}: same headings as ${fr}`);
    assert.deepEqual(commands(b), commands(a), `${en}: same commands as ${fr}`);
    assert.ok(a.includes(`](${en.split('/').pop()})`) && b.includes(`](${fr.split('/').pop()})`), `${fr} and ${en} lead to each other`);
  }
});

test('every link of the guides leads somewhere', () => {
  const broken = [];
  for (const file of [...PAIRS.flat(), ...OTHERS]) {
    for (const [, link] of prose(read(file)).matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) {
      const [path, part] = link.split('#');
      const target = path ? join(dirname(file), path) : file;
      if (!existsSync(join(ROOT, target))) broken.push(`${file} → ${link}`);
      else if (part && !headings(read(target)).some((h) => anchor(h.title) === decodeURIComponent(part))) broken.push(`${file} → ${link}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('the settings the technical guides name are those of the installation', () => {
  const files = readdirSync(join(ROOT, 'installation')).filter((f) => /^compose\..*yaml$|^\.env\.example$/.test(f) && f !== 'compose.dossiers.yaml').map((f) => read(`installation/${f}`)).join('\n');
  for (const guide of ['docs/TECHNIQUE.md', 'docs/TECHNICAL.md']) {
    const text = read(guide);
    for (const [, name] of text.matchAll(/`((?:KINO|OMDB|MDBLIST|TMDB)_[A-Z_]+)`/g)) assert.ok(files.includes(name), `${guide}: ${name}`);
    const version = /`KINO_SERVER_VERSION` \| `([^`]+)`/.exec(text)[1];
    assert.ok(files.includes(`KINO_SERVER_VERSION:-${version}}`), `${guide}: server ${version}`);
  }
});
