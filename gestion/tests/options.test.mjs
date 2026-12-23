// Tests of Administration › Options (admin/options.js): node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../admin/options.js';
import '../admin/health-checks.js';
import { COUNTRIES as KNOWN, PROVIDERS as SERVED } from '../../services/updater/options.mjs';

const { COUNTRIES, PROVIDERS, networkFor, usesMain, vpnFields, chipEncoding } = globalThis.KinoAdminOptions;
const { unseenFolders } = globalThis.KinoHealthChecks;

test('the page offers exactly the VPNs and countries the service accepts, and asks what it needs', () => {
  assert.deepEqual(COUNTRIES.map(([id]) => id), KNOWN);
  assert.deepEqual(Object.keys(PROVIDERS), Object.keys(SERVED));
  for (const [id, served] of Object.entries(SERVED)) {
    assert.equal(Boolean(PROVIDERS[id].openvpn), served.openvpn, id);
    if (id !== 'nordvpn') assert.deepEqual(vpnFields(id, false), served.wireguard, id);
  }
  assert.deepEqual(vpnFields('nordvpn', true), ['token'], 'its token gives both');
  assert.deepEqual(vpnFields('surfshark', true), ['user', 'password']);
  assert.deepEqual(vpnFields('mullvad', true), ['key', 'address']);
});

test('the chip found sets the conversion: it reads what it can, and other settings stay', () => {
  const chip = { type: 'qsv', lowPower: true, device: '/dev/dri/renderD129', codecs: ['h264', 'hevc', 'hevc10', 'vp9'] };
  const set = chipEncoding({ HardwareAccelerationType: 'none', HardwareDecodingCodecs: ['vc1'], EncodingThreadCount: 2 }, chip);
  assert.deepEqual([set.HardwareAccelerationType, set.QsvDevice, set.HardwareDecodingCodecs], ['qsv', '/dev/dri/renderD129', ['h264', 'hevc', 'vp9']]);
  assert.deepEqual([set.EnableDecodingColorDepth10Hevc, set.EnableDecodingColorDepth10Vp9, set.EnableIntelLowPowerH264HwEncoder, set.EncodingThreadCount], [true, false, true, 2]);
});

test('the main folder may move only while no library looks inside it', () => {
  assert.equal(usesMain([{ Locations: ['/dossiers/Film'] }, {}]), false);
  assert.equal(usesMain([{ Locations: ['/media/Film'] }]), true);
  assert.equal(usesMain([{ Locations: ['/media'] }]), true);
});

test('visits from outside: the web page is trusted, what was set stays', () => {
  const first = networkFor({ KnownProxies: [], LocalNetworkSubnets: [], X: 1 });
  assert.deepEqual([first.KnownProxies, first.LocalNetworkSubnets.length, first.X], [['kino-web'], 3, 1]);
  assert.deepEqual(networkFor({ KnownProxies: ['10.0.0.9'], LocalNetworkSubnets: ['10.0.0.0/24'] }).LocalNetworkSubnets, ['10.0.0.0/24']);
  assert.equal(networkFor({ KnownProxies: ['kino-web'], LocalNetworkSubnets: ['10.0.0.0/24'] }), null);
});

test('downloads filed in a folder already added on its own are seen: no second copy in the library', () => {
  const libs = [{ Locations: ['/dossiers/Film'] }, { Locations: ['/dossiers/serie'] }];
  const given = { main: 'C:/Bibliotheque', folders: [{ path: 'C:/bibliotheque/film', target: '/dossiers/Film' }, { path: 'C:/Bibliotheque/serie', target: '/dossiers/serie' }] };
  assert.deepEqual(unseenFolders(libs, given), []);
  assert.deepEqual(unseenFolders(libs, { ...given, main: 'D:/Kino' }), ['/media/Film', '/media/serie']);
  assert.deepEqual(unseenFolders(libs, null), ['/media/Film', '/media/serie']);
  assert.deepEqual(unseenFolders([{ Locations: ['/dossiers/Bibliotheque/serie'] }], { main: 'C:/Bibliotheque', folders: [{ path: 'C:/Bibliotheque', target: '/dossiers/Bibliotheque' }] }), ['/media/Film']);
});
