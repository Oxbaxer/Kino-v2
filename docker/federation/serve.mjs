// The relay or the door of the trial: node serve.mjs relay | door. Each in a process of its own, so that its memory can be read.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createDoor, createRelay, remember } from './relay.mjs';
const E = JSON.parse(readFileSync('/tmp/essai.json', 'utf8'));
const jellyfin = (base, path, token) => fetch(base + path, { headers: { authorization: `MediaBrowser Token="${token}"` }, signal: AbortSignal.timeout(5000) }).then((r) => { r.body?.cancel(); return r.ok; }, () => false);
if (process.argv[2] === 'door') {
  const shared = remember((id) => jellyfin('http://friend:8096', `/Items/${id}?userId=${E.guest}`, E.key), { ms: 60_000 });
  const door = createDoor({ jellyfin: 'http://friend:8096', kinos: new Map([[E.pair, { name: 'toi', token: E.key }]]), shared: (_, id) => shared(id) });
  door.server.listen(7000);
  createServer((q, r) => { if (q.url === '/cut') door.cut('toi'); if (q.url === '/welcome') door.welcome('toi'); r.end(JSON.stringify(process.memoryUsage())); }).listen(7001);   // what the administration would do
} else {
  const viewer = remember((token) => /^\w{16,128}$/.test(token || '') && jellyfin('http://home:8096', '/Users/Me', token), { ms: 60_000 });
  createRelay({ friends: { sam: { url: 'http://line:7000', key: E.pair } }, viewer }).listen(7000, () => process.send('ready'));
  process.on('message', () => process.send({ rss: process.memoryUsage().rss, cpu: process.cpuUsage() }));
}
