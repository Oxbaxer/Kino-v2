// Jellyfin gives a film to whoever knows its number, with no account. The entry point asks first whether the session may see the title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const conf = readFileSync(new URL('../installation/web.conf', import.meta.url), 'utf8').replace(/\r/g, '').replace(/(^|\s)#.*$/gm, '$1');
const block = (start) => {
  const from = conf.indexOf(start); assert.ok(from >= 0, start);
  let depth = 0;
  for (let i = conf.indexOf(' {', from + start.length - 1) + 1; i < conf.length; i++) { if (conf[i] === '{') depth++; if (conf[i] === '}' && --depth === 0) return conf.slice(from, i + 1); }
  return '';
};
const server = block('location ^~ /server/');
const titles = block('location ~* "^/server/(?:videos|audio)/');
const check = block('location = /_kino_title');

test('films, sound, subtitles and attachments are only given after the check', () => {
  assert.ok(server.includes(titles), 'inside /server/, so that nothing goes around it');
  const path = new RegExp(/location ~\* "([^"]+)"/.exec(titles)[1], 'i');
  const id = '0123456789abcdef0123456789abcdef';
  const dashed = '01234567-89ab-cdef-0123-456789abcdef';
  for (const p of [`Videos/${id}/stream`, `videos/${dashed}/hls1/main/0.ts`, `Audio/${id}/stream.mp3`, `Videos/${id}/${id}/Subtitles/0/0/Stream.vtt`, `VIDEOS/${id}/${id}/Attachments/1`]) assert.equal(path.exec(`/server/${p}`)?.groups.kino_title, p.split('/')[1], p);
  assert.match(titles, /auth_request \/_kino_title;/);
  assert.ok(titles.indexOf('set $kino_session') < titles.indexOf('auth_request'));
});

test('another title cannot be named on the side, and any other spelling is refused', () => {
  const args = new RegExp(/if \(\$args ~\* "([^"]+)"\) \{ return 403; \}/.exec(titles)[1], 'i');
  for (const q of ['itemId=x', 'a=1&ITEMID=x', 'a=1&item%49d=x']) assert.match(q, args);
  for (const q of ['ApiKey=a&mediaSourceId=b', 'static=true&Tag=a%2Fb', 'PlaySessionId=itemId']) assert.doesNotMatch(q, args);
  assert.match(server, /location ~\* \^\/server\/\(\?:videos\|audio\)\/\[\^\/\]\+\/ \{ return 404; \}/);
  assert.match(server, /livetv\/\(\?:livestreamfiles\|liverecordings\)\/ \{ return 404; \}/);
});

test('the check asks the server about this title, with the session of the request, and cannot be called from outside', () => {
  assert.match(check, /\binternal;/);
  assert.match(check, /proxy_pass \$kino_server\/Items\/\$kino_title\?ApiKey=\$kino_session;/);
  assert.match(check, /proxy_method GET;/);
  assert.match(check, /error_page 400 404 =403/);
});
