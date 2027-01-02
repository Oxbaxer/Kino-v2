// The line between two houses: a delay each way, and the upload of the house that shares. Set over HTTP on :9000 (?ms=25&mbit=30).
import net from 'node:net';
import http from 'node:http';
const line = { ms: 0, mbit: 0 };
http.createServer((q, r) => { const p = new URL(q.url, 'http://x').searchParams; for (const k of ['ms', 'mbit']) if (p.has(k)) line[k] = Number(p.get(k)); r.end(JSON.stringify(line)); }).listen(9000);

const HELD_MAX = 4_000_000;
let free = 0;   // when the shared upload is next free

/** Everything leaves in the order it came, each piece when its time has come. */
function carry(from, to, upload) {
  const queue = []; let held = 0, timer = null, ended = false;
  const pump = () => {
    timer = null;
    while (queue.length && queue[0].due <= performance.now() && !to.destroyed) {
      const { piece } = queue.shift(); held -= piece.length;
      if (!to.write(piece)) { to.once('drain', pump); return; }
    }
    if (held < HELD_MAX) from.resume();
    if (queue.length) timer = setTimeout(pump, Math.max(1, queue[0].due - performance.now()));
    else if (ended) to.end();
  };
  from.on('data', (piece) => {
    const now = performance.now();
    const sent = upload && line.mbit ? (free = Math.max(free, now) + piece.length / (line.mbit * 125)) : now;
    queue.push({ piece, due: sent + line.ms }); held += piece.length;
    if (held >= HELD_MAX) from.pause();
    if (!timer && !to.writableNeedDrain) pump();
  });
  from.on('end', () => { ended = true; if (!queue.length) to.end(); });
  from.on('error', () => to.destroy());
  from.on('close', () => { if (!ended) to.destroy(); clearTimeout(ended ? null : timer); });
}
const lineTo = (port, host) => net.createServer({ allowHalfOpen: true }, (near) => {
  const far = net.connect({ port, host, allowHalfOpen: true });
  carry(near, far, false); carry(far, near, true);
}).listen(port);
lineTo(7000, 'door');     // as in real life
lineTo(7001, 'door');
lineTo(8096, 'friend');   // straight to Jellyfin: to prepare the trial and to compare
