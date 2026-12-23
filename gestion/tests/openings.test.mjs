// Tests of the card « Passer le générique partout » (admin/openings.js): node --test gestion/tests
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../../web/js/i18n.js';
import '../admin/openings.js';

const { stateOf, withRepository, GUID } = globalThis.KinoAdminOpenings;
const plugin = (Status, Id = GUID) => ({ Id, Name: 'Intro Skipper', Version: '12.0.8.0', Status });
const task = (o) => [{ Id: 't1', Key: 'IntroSkipperDetectSegmentsTask', State: 'Idle', ...o }];

test('the card knows where the extension is', () => {
  assert.equal(stateOf([plugin('Active', 'another')], []).state, 'off');
  assert.equal(stateOf([plugin('Deleted')], []).state, 'off', 'removed, waiting for a restart');
  assert.equal(stateOf([plugin('Restart')], []).state, 'restart');
  assert.equal(stateOf([plugin('NotSupported')], []).state, 'broken');
  assert.equal(stateOf([plugin('Active', 'c83d86bb-a1e0-4c35-a113-e2101cf4ee6b')], task()).state, 'on');
  assert.equal(stateOf([plugin('Superseded'), plugin('Active')], task()).state, 'on', 'an older version kept aside');
});

test('a search under way is shown with its progress', () => {
  const s = stateOf([plugin('Active')], task({ State: 'Running', CurrentProgressPercentage: 41.7 }));
  assert.deepEqual([s.running, s.progress, s.task], [true, 42, 't1']);
  assert.equal(stateOf([plugin('Active')], task()).running, false);
});

test('the source of the extension is added once, the others stay', () => {
  const stable = { Name: 'Jellyfin Stable', Url: 'https://repo.jellyfin.org/files/plugin/manifest.json', Enabled: true };
  const list = withRepository([stable]);
  assert.equal(list.length, 2);
  assert.equal(list[0], stable);
  assert.equal(withRepository(list), null);
  assert.equal(withRepository([stable, { ...list[1], Enabled: false }]).filter((r) => r.Enabled).length, 2);
});
