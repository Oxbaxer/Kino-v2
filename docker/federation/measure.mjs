// What the trial answers: node measure.mjs play | times | load | catalogue
import { readFileSync } from 'node:fs';
import { fork } from 'node:child_process';
const E = JSON.parse(readFileSync('/tmp/essai.json', 'utf8'));
const SAM = 'http://line:8096', RELAY = 'http://127.0.0.1:7000/federation/sam';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const auth = (token) => ({ authorization: `MediaBrowser Client="Essai", Device="Essai", DeviceId="essai", Version="0", Token="${token}"` });
const sam = (path, token = E.sam, more = {}) => fetch(SAM + path, { ...more, headers: { ...auth(token), 'content-type': 'application/json', ...more.headers } });
const line = (q) => fetch(`http://line:9000/?${q}`).then((r) => r.json());
const say = (...x) => console.log(...x);
const mb = (n) => (n / 1e6).toFixed(1);
const find = async (name) => (await (await sam(`/Items?Recursive=true&IncludeItemTypes=Movie&searchTerm=${encodeURIComponent(name)}`)).json()).Items[0].Id;
const child = fork('/app/serve.mjs', ['relay']); await new Promise((r) => child.once('message', r));
child.on('exit', (code, signal) => { if (!child.killed) console.log('the relay stopped:', code, signal); });
const state = () => new Promise((r) => { child.once('message', r); child.send('?'); });
const relay = (path, more = {}) => fetch(`${RELAY}${path}${path.includes('?') ? '&' : '?'}ApiKey=${E.viewer}`, more);
const first = async (ask) => { const t = performance.now(), r = await ask(), reader = r.body.getReader(); await reader.read(); const ms = performance.now() - t; await reader.cancel(); return Math.round(ms); };
const median = async (ask, n = 7) => { const all = []; for (let i = 0; i < n; i++) all.push(await first(ask(i))); return all.sort((a, b) => a - b)[n >> 1]; };

const jobs = {
  async play() {
    const [direct, convert, secret] = await Promise.all(['Essai Direct', 'Essai Conversion', 'Essai Prive'].map(find));
    const r = await relay(`/Videos/${direct}/stream.mp4?static=true`, { headers: { range: 'bytes=200000000-200000999' } });
    say('seek by range:', r.status, r.headers.get('content-range'), (await r.arrayBuffer()).byteLength);
    const profile = { MaxStreamingBitrate: 4e6, DirectPlayProfiles: [{ Type: 'Video', Container: 'mp4', VideoCodec: 'h264', AudioCodec: 'aac' }], TranscodingProfiles: [{ Type: 'Video', Container: 'ts', VideoCodec: 'h264', AudioCodec: 'aac', Protocol: 'hls', Context: 'Streaming', MaxAudioChannels: '2', MinSegments: 1, BreakOnNonKeyFrames: true }], CodecProfiles: [], SubtitleProfiles: [{ Format: 'vtt', Method: 'External' }] };
    const text = await relay(`/Items/${convert}/PlaybackInfo?userId=${E.guest}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ UserId: E.guest, MaxStreamingBitrate: 4e6, StartTimeTicks: 0, EnableDirectPlay: true, EnableDirectStream: true, EnableTranscoding: true, AutoOpenLiveStream: true, DeviceProfile: profile }) }).then((x) => x.text());
    const source = JSON.parse(text).MediaSources[0];
    say('converted:', source.SupportsTranscoding, source.TranscodingUrl?.slice(0, 60), 'key leaked:', [E.key, E.pair].some((k) => text.includes(k)));
    const master = await relay(source.TranscodingUrl.replace(/^\/videos/, '/Videos')).then((x) => x.text());
    const main = master.split('\n').find((l) => l.includes('main.m3u8'));
    const base = source.TranscodingUrl.replace(/^\/videos/, '/Videos').split('/master')[0];
    const list = await relay(`${base}/${main}`).then((x) => x.text());
    const segments = list.split('\n').filter((l) => l.includes('.ts'));
    for (const at of [0, Math.floor(segments.length * 0.8)]) { const t = performance.now(), s = await relay(`${base}/${segments[at]}`), bytes = (await s.arrayBuffer()).byteLength; say(`segment ${at} of ${segments.length}:`, s.status, `${mb(bytes)} MB`, `${Math.round(performance.now() - t)} ms`); }
    say('key leaked in playlists:', [E.key, E.pair].some((k) => (master + list).includes(k)));
    const sub = source.MediaStreams.find((s) => s.Type === 'Subtitle');
    const vtt = await relay(sub.DeliveryUrl.replace(/^\/videos/, '/Videos')).then(async (x) => `${x.status} ${(await x.text()).slice(0, 60)}`);
    say('subtitles:', JSON.stringify(vtt));
    const bare = await fetch(`${SAM}/Videos/${secret}/stream.mp4?static=true`); await bare.body?.cancel();
    say('Jellyfin alone, not shared and nobody signed in:', bare.status);
    const play = `${RELAY}/Videos/${secret}/stream.mp4?static=true&ApiKey=${E.viewer}`;
    const [hiddenPlay, hiddenInfo, seen, mine] = await Promise.all([fetch(play), relay(`/Items/${secret}/PlaybackInfo?userId=${E.guest}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }),
      sam(`/Items?Recursive=true&IncludeItemTypes=Movie&userId=${E.guest}&searchTerm=Essai`, E.key).then((x) => x.json()), sam(`/Items?Recursive=true&IncludeItemTypes=Movie&searchTerm=Essai`, E.key).then((x) => x.json())]);
    say('not shared, video:', hiddenPlay.status, 'playback info:', hiddenInfo.status, '| listed:', seen.Items.map((i) => i.Name).join(', '), '| listed without userId:', mine.Items.length);
    await hiddenPlay.body?.cancel();
    say('friend account on admin routes:', (await Promise.all([['/Users'], ['/System/Logs'], ['/Library/Refresh', 'POST'], [`/Items/${direct}`, 'DELETE'], ['/Auth/Keys']].map(([p, method = 'GET']) => sam(p, E.key, { method }).then((x) => `${p.split('/')[1]} ${x.status}`)))).join(', '));
    // Cut while a film plays: a slow reader, then the account is disabled.
    await line('ms=10&mbit=40');
    const film = await relay(`/Videos/${direct}/stream.mp4?static=true`), reader = film.body.getReader(); await reader.read();
    await fetch('http://line:7001/cut');
    let got = 0; const stop = performance.now() + 2500; let ended = false;
    while (performance.now() < stop) { const c = await reader.read().catch(() => ({ done: true })); if (c.done) { ended = true; break; } got += c.value.length; }
    const again = await relay(`/Videos/${direct}/stream.mp4?static=true`, { headers: { range: 'bytes=0-9' } }); const image = await relay(`/Items/${direct}/Images/Primary`);
    say(`cut: the film under way ${ended ? 'stops' : 'goes on'} (${mb(got)} MB in 2.5 s), a new request: ${again.status}, a picture: ${image.status}`);
    reader.cancel().catch(() => {});
    await fetch('http://line:7001/welcome');
    say('let in again, same key:', (await relay(`/Videos/${direct}/stream.mp4?static=true`, { headers: { range: 'bytes=0-9' } })).status);
  },
  async times() {
    const id = await find('Essai Direct');
    for (const ms of [0, 15, 50]) {
      await line(`ms=${ms}&mbit=100`);
      const at = (i) => ({ headers: { range: `bytes=${40e6 + i * 30e6}-${40e6 + i * 30e6 + 1e6}` } });
      const straight = await median((i) => () => sam(`/Videos/${id}/stream.mp4?static=true&ApiKey=${E.key}`, E.key, at(i))), through = await median((i) => () => relay(`/Videos/${id}/stream.mp4?static=true`, at(i)));
      say(`${2 * ms} ms between houses: seek ${straight} ms straight, ${through} ms through the relay`);
    }
  },
  async load() {
    const id = await find('Essai Direct'); await line('ms=0&mbit=0');
    const size = Number((await relay(`/Videos/${id}/stream.mp4?static=true`, { headers: { range: 'bytes=0-0' } })).headers.get('content-range').split('/')[1]);
    say('film:', mb(size), 'MB; relay at rest', mb((await state()).rss), 'MB');
    for (const n of [1, 10, 40]) {
      const before = await state(), t = performance.now(); let bytes = 0, peak = 0; const end = t + 7000;
      const watch = setInterval(async () => { peak = Math.max(peak, (await state()).rss); }, 500);
      await Promise.all(Array.from({ length: n }, async () => { const r = (await relay(`/Videos/${id}/stream.mp4?static=true`)).body.getReader(); while (performance.now() < end) { const c = await r.read(); if (c.done) break; bytes += c.value.length; } await r.cancel(); }));
      clearInterval(watch); await wait(100); const after = await state(), s = (performance.now() - t) / 1000;
      say(`${n} at full speed: ${Math.round(bytes * 8 / s / 1e6)} Mbit/s, relay peak ${mb(peak)} MB, ${Math.round((after.cpu.user + after.cpu.system - before.cpu.user - before.cpu.system) / 1e4 / s)} % of a core`);
    }
  },
  async slow() {
    const id = await find('Essai Direct'); await line('ms=0&mbit=0');
    // 30 viewers who read slowly, as players do: what the relay holds for them.
    let peak = 0; const end = performance.now() + 6000;
    await Promise.all([...Array.from({ length: 30 }, async () => { const r = (await relay(`/Videos/${id}/stream.mp4?static=true`)).body.getReader(); while (performance.now() < end) { const c = await r.read(); await wait(c.value.length / 1500); } await r.cancel(); }), (async () => { while (performance.now() < end) { peak = Math.max(peak, (await state()).rss); await wait(400); } })()]);
    say(`30 slow viewers (12 Mbit/s each): relay peak ${mb(peak)} MB`);
  },
  async catalogue() {
    await line('ms=15&mbit=30');
    const fields = 'ProviderIds,DateCreated,Genres,Overview,MediaSources'; let all = 0, bytes = 0; const t = performance.now(); let slowest = 0;
    for (let start = 0; ; start += 500) { const a = performance.now(), text = await sam(`/Items?userId=${E.guest}&Recursive=true&IncludeItemTypes=Movie&SortBy=DateCreated&Fields=${fields}&StartIndex=${start}&Limit=500`, E.key, { headers: { 'accept-encoding': 'gzip' } }).then((r) => r.text()); slowest = Math.max(slowest, performance.now() - a); const items = JSON.parse(text).Items; all += items.length; bytes += text.length; if (items.length < 500) { say('a title has:', Object.keys(items[0].ProviderIds).join(), Object.keys(items[0]).length, 'fields'); break; } }
    say(`catalogue: ${all} titles, ${mb(bytes)} MB of text, ${((performance.now() - t) / 1000).toFixed(1)} s, slowest page ${Math.round(slowest)} ms`);
    const since = new Date(Date.now() - 1000).toISOString(), a = performance.now();
    const news = await sam(`/Items?userId=${E.guest}&Recursive=true&IncludeItemTypes=Movie&MinDateLastSaved=${since}`, E.key).then((r) => r.json());
    const count = await sam(`/Items?userId=${E.guest}&Recursive=true&IncludeItemTypes=Movie&Limit=0`, E.key).then((r) => r.json());
    say(`what changed since: ${news.Items.length} titles in ${Math.round(performance.now() - a)} ms; total asked alone: ${count.TotalRecordCount}`);
  },
};
try { await jobs[process.argv[2]](); } finally { await line('ms=0&mbit=0'); child.kill(); }
