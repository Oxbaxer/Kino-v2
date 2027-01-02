// Prepares the two test servers: an account on each, two libraries at the friend's, and the technical account a friend's Kino gets.
import { writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const secret = () => randomBytes(18).toString('hex');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WHO = 'MediaBrowser Client="Essai", Device="Essai", DeviceId="essai", Version="0"';
async function api(base, method, path, body, token) {
  const r = await fetch(base + path, { method, headers: { authorization: WHO + (token ? `, Token="${token}"` : ''), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  if (!r.ok) throw Error(`${method} ${path}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.text().then((t) => (t && t[0] !== '<' ? JSON.parse(t) : null));
}
const login = (base, name, pw) => api(base, 'POST', '/Users/AuthenticateByName', { Username: name, Pw: pw });
async function start(base, name) {
  for (let i = 0; i < 60; i++) { if (await fetch(`${base}/System/Info/Public`).then(async (r) => r.ok && (await r.json()).Version, () => false)) break; await wait(1000); }
  const pw = secret();
  await api(base, 'POST', '/Startup/Configuration', { UICulture: 'fr', MetadataCountryCode: 'FR', PreferredMetadataLanguage: 'fr' });
  await api(base, 'GET', '/Startup/User');
  await api(base, 'POST', '/Startup/User', { Name: name, Password: pw });
  await api(base, 'POST', '/Startup/Complete');
  return login(base, name, pw);
}
const [home, friend] = await Promise.all([start('http://home:8096', 'toi'), start('http://line:8096', 'sam')]);
const F = (m, p, b) => api('http://line:8096', m, p, b, friend.AccessToken);
for (const [name, path] of [['Partages', '/media/Partages'], ['Prives', '/media/Prives']]) {
  await F('POST', `/Library/VirtualFolders?name=${name}&collectionType=movies&paths=${encodeURIComponent(path)}&refreshLibrary=false`, { LibraryOptions: { EnableRealtimeMonitor: false, PathInfos: [{ Path: path }] } });
}
await F('POST', '/Library/Refresh');
const began = Date.now();
let count = 0;
while (count < 403 && Date.now() - began < 75_000) { await wait(2000); count = (await F('GET', '/Items?Recursive=true&IncludeItemTypes=Movie&Limit=0')).TotalRecordCount; }
console.log(`scan: ${count} films in ${Math.round((Date.now() - began) / 1000)} s`);
const shared = (await F('GET', '/Library/VirtualFolders')).find((f) => f.Name === 'Partages').ItemId;
const pw = secret();
const guest = await F('POST', '/Users/New', { Name: 'kino-de-toi', Password: pw });
const policy = { ...guest.Policy, IsAdministrator: false, IsHidden: true, EnableAllFolders: false, EnabledFolders: [shared], EnableContentDeletion: false, EnableContentDownloading: false, EnableCollectionManagement: false, EnableSubtitleManagement: false, EnableLiveTvAccess: false, EnableLiveTvManagement: false, EnableRemoteControlOfOtherUsers: false, EnableSharedDeviceControl: false, EnablePublicSharing: false, SyncPlayAccess: 'None' };
await F('POST', `/Users/${guest.Id}/Policy`, policy);
const key = await login('http://line:8096', 'kino-de-toi', pw);
writeFileSync('/tmp/essai.json', JSON.stringify({ viewer: home.AccessToken, sam: friend.AccessToken, key: key.AccessToken, pair: secret(), guest: guest.Id, policy }));
console.log('ready');
