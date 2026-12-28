// Tests of the stack linking helpers: node --test services/requests
import { test } from "node:test";
import assert from "node:assert/strict";
import { apiKeyOf, nextLinkMs, seedingPrefs, withDeletedForgotten, withDeleteEvents, withFields } from "./link.mjs";

test("the server is also told when Radarr / Sonarr see a file or a title deleted, where they support it", () => {
  const sonarr = { name: "Kino serveur", onDownload: true, onEpisodeFileDelete: false, supportsOnEpisodeFileDelete: true, onSeriesDelete: false, supportsOnSeriesDelete: true };
  assert.deepEqual(withDeleteEvents(sonarr), { ...sonarr, onEpisodeFileDelete: true, onSeriesDelete: true });
  const radarr = { onMovieFileDelete: false, supportsOnMovieFileDelete: true, onMovieDelete: false, supportsOnMovieDelete: false };
  assert.deepEqual(withDeleteEvents(radarr), { ...radarr, onMovieFileDelete: true });
  assert.equal(withDeleteEvents({ onDownload: true }).onMovieDelete, undefined);   // unknown events never added
});

test("what is moved or deleted by hand is no longer watched, other settings kept", () => {
  assert.deepEqual(withDeletedForgotten({ id: 1, recycleBin: "/x", autoUnmonitorPreviouslyDownloadedMovies: false }), { id: 1, recycleBin: "/x", autoUnmonitorPreviouslyDownloadedMovies: true });
  assert.deepEqual(withDeletedForgotten({ autoUnmonitorPreviouslyDownloadedEpisodes: false }), { autoUnmonitorPreviouslyDownloadedEpisodes: true });
  for (const same of [{ autoUnmonitorPreviouslyDownloadedMovies: true }, { id: 1 }]) assert.equal(withDeletedForgotten(same), same);
});

test("the programs are linked again soon while they start, then every half hour, even if one never answers", () => {
  assert.equal(nextLinkMs(1), 15_000);
  assert.equal(nextLinkMs(40), 15_000);
  assert.equal(nextLinkMs(0), 30 * 60_000);
  assert.equal(nextLinkMs(41), 30 * 60_000);
});

test("apiKeyOf reads the key of a Servarr config.xml", () => {
  assert.equal(apiKeyOf("<Config>\n  <Port>7878</Port>\n  <ApiKey> abc123 </ApiKey>\n</Config>"), "abc123");
  assert.throws(() => apiKeyOf("<Config></Config>"), /no ApiKey/);
});

test("withFields sets fields by name and leaves the schema as it was", () => {
  const schema = { implementation: "QBittorrent", fields: [{ name: "host", value: "localhost" }, { name: "port", value: 8080 }, { name: "useSsl", value: false }] };
  const out = withFields(schema, { host: "gluetun", port: 8085, unknown: 1 });
  assert.deepEqual(out.fields.map((f) => f.value), ["gluetun", 8085, false]);
  assert.equal(schema.fields[0].value, "localhost");
  assert.equal(out.implementation, "QBittorrent");
});

test("sharing stops after the chosen days, or never", () => {
  assert.deepEqual(seedingPrefs(2), { max_seeding_time_enabled: true, max_seeding_time: 2880, max_ratio_act: 0 });
  assert.deepEqual(seedingPrefs(0), { max_seeding_time_enabled: false });
});
