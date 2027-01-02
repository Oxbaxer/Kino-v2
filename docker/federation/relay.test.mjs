// Tests of the federation trial: node --test docker/federation/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createDoor, createRelay, remember, titlesOf, withoutKey } from './relay.mjs';

const ID = 'a'.repeat(32), HIDDEN = 'c'.repeat(32), KEY = 'f'.repeat(32), TOKEN = 'e'.repeat(32), VIEWER = 'b'.repeat(32);
const listen = (s) => new Promise((ok) => s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${s.address().port}`)));

test('only what playing needs passes, and the door knows which titles it is about', () => {
  for (const [m, p] of [['GET', `/Videos/${ID}/stream.mp4`], ['HEAD', `/Videos/${ID}/stream.mp4`], ['GET', `/Videos/${ID}/hls1/main/0.ts`], ['POST', `/Items/${ID}/PlaybackInfo`], ['GET', `/Items/${ID}/Images/Primary`]]) assert.deepEqual(titlesOf(m, p), [ID], p);
  for (const [m, p] of [['GET', '/Users'], ['DELETE', `/Items/${ID}`], ['POST', '/Library/Refresh'], ['GET', `/Videos/${ID}/../../Users`], ['GET', `/Items/${ID}/Download`], ['GET', '/System/Info']]) assert.equal(titlesOf(m, p), null, p);
  assert.deepEqual(titlesOf('GET', `/Videos/${ID}/stream.mp4`, new URLSearchParams({ MediaSourceId: HIDDEN })), [ID, HIDDEN], 'another title cannot hide in the address');
  assert.deepEqual(titlesOf('GET', '/Videos/AAAAAAAA-aaaa-aaaa-aaaa-aaaaaaaaaaaa/stream.mp4'), [ID]);
});

test('the key leaves every address, in playlists as in JSON', () => {
  assert.equal(withoutKey('main.m3u8?DeviceId=x&ApiKey=secret&a=1\nmain.m3u8?ApiKey=secret\n'), 'main.m3u8?DeviceId=x&a=1\nmain.m3u8\n');
  assert.equal(withoutKey('{"Url":"/v/1/m.m3u8?a=1\\u0026ApiKey=secret\\u0026b=2","Other":"/x?api_key=secret"}'), '{"Url":"/v/1/m.m3u8?a=1\\u0026b=2","Other":"/x"}');
  assert.equal(withoutKey('{"somewhere":"secret"}', 'secret'), '{"somewhere":""}');
});

test('an answer is remembered, then asked again', async () => {
  let time = 0, asked = 0;
  const ask = remember(async () => ++asked, { ms: 10, now: () => time });
  assert.deepEqual([await ask('a'), await ask('a')], [1, 1]);
  time = 11;
  assert.equal(await ask('a'), 2);
});

test('viewer, relay, door, server: a shared film plays, all the rest is refused, and cutting stops the film', async (t) => {
  const seen = [];
  const jellyfin = createServer((req, res) => {
    seen.push(req);
    res.writeHead(206, { 'content-type': 'video/mp4', 'content-range': 'bytes 2-4/9', 'x-secret': '1' });
    if (req.url.includes('endless')) res.write('abc'); else res.end('abc');
  });
  const door = createDoor({ jellyfin: await listen(jellyfin), kinos: new Map([[KEY, { name: 'toi', token: TOKEN }]]), shared: async (_, id) => id === ID });
  const url = await listen(door.server);
  const relay = createRelay({ friends: { sam: { url, key: KEY }, gone: { url: 'http://127.0.0.1:1', key: KEY } }, viewer: async (token) => token === VIEWER });
  const at = await listen(relay);
  t.after(() => [jellyfin, door.server, relay].forEach((s) => { s.closeAllConnections(); s.close(); }));
  const film = `/federation/sam/Videos/${ID}/stream.mp4`;
  const ok = await fetch(`${at}${film}?static=true&ApiKey=${VIEWER}`, { headers: { range: 'bytes=2-4', cookie: 'private' } });
  assert.deepEqual([ok.status, await ok.text(), ok.headers.get('content-range'), ok.headers.get('x-secret')], [206, 'abc', 'bytes 2-4/9', null]);
  assert.ok(!seen[0].url.includes(VIEWER) && !seen[0].headers.cookie && seen[0].headers.authorization.includes(TOKEN) && seen[0].headers.range === 'bytes=2-4');
  const status = (p, base = at, headers = {}) => fetch(base + p, { headers }).then((r) => r.status);
  const me = `ApiKey=${VIEWER}`;
  assert.deepEqual(await Promise.all([status(film), status(`/federation/sam/Users?${me}`), status(`/federation/alex/Videos/${ID}/stream.mp4?${me}`), status(`/federation/constructor/Videos/${ID}/stream.mp4?${me}`), status(`/federation/gone/Videos/${ID}/stream.mp4?${me}`)]), [401, 404, 404, 404, 502]);
  assert.deepEqual(await Promise.all([status(`/federation/sam/Videos/${HIDDEN}/stream.mp4?${me}`), status(`${film}?MediaSourceId=${HIDDEN}&${me}`), status(`/Videos/${ID}/stream.mp4`, url), status(`/Videos/${ID}/stream.mp4`, url, { authorization: `Kino ${'0'.repeat(32)}` })]), [404, 404, 401, 401]);
  assert.equal(seen.length, 1, 'nothing refused reached the server');
  const playing = (await fetch(`${at}${film}?endless=1&${me}`)).body.getReader();
  await playing.read();
  door.cut('toi');
  await assert.rejects(playing.read());
  assert.equal(await status(`${film}?${me}`), 401);
  door.welcome('toi');
  assert.equal(await status(`${film}?${me}`), 206);
});
