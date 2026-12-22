// The French sentences Kino's services send to the pages, read in their code (used by services-lang.test.mjs).
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../services/', import.meta.url);
const files = readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory())
  .flatMap((d) => readdirSync(new URL(`${d.name}/`, root)).map((f) => `${d.name}/${f}`))
  .filter((f) => f.endsWith('.mjs') && !f.endsWith('.test.mjs'));

const FRENCH = /[éèêàçùÉÀ]|[A-Za-z]’[A-Za-zéê]|\b(?:le|la|les|des|du|ta|ton|une|dans|pour|sur|inconnue?)\b/;
const THROWN = /(?:HttpError\(\s*(?:\d+\s*,\s*)?|InputError\(\s*)$/;

/** [{ file, text }]: each sentence, with 7 in place of every value written between ${ and } (the last word of a choice between two). */
export function serviceSentences() {
  return files.flatMap((file) => {
    const code = readFileSync(new URL(file, root), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return code.split('\n')
      .filter((line) => !/^\s*\/\//.test(line) && !/console\.|\blog\(/.test(line))
      .flatMap((line) => [...line.matchAll(/"((?:[^"\\]|\\.)*)"|`((?:[^`$\\]|\\.|\$\{(?:[^{}`]|`[^`]*`)*\}|\$)*)`/g)]
        .filter((m) => FRENCH.test(m[0]) || THROWN.test(line.slice(0, m.index)))
        .map((m) => ({ file, text: (m[1] ?? m[2]).replace(/\$\{(?:[^{}`]|`[^`]*`)*\}/g, (value) => /\? "[^"]*" : "([^"]*)"\}$/.exec(value)?.[1] ?? '7').replace(/\\(.)/g, '$1') })));
  });
}
