// « Valider » with several sources: one refused must not leave the whole request pending (lib.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { HttpError, followRequest, resumeApproval, startEach } from "./lib.mjs";

const starter = (answers) => {
  const tried = [];
  return { tried, start: async (p) => { tried.push(p.season); if (answers[p.season]) throw new HttpError(answers[p.season], "non"); } };
};
const picks = [{ season: 1 }, { season: 2 }, { season: 3 }];

test("a refused source does not stop the others, and is told", async () => {
  const { tried, start } = starter({ 2: 502 });
  assert.deepEqual(await startEach(picks, start), [{ season: 2, error: "non" }]);
  assert.deepEqual(tried, [1, 2, 3]);
});

test("a download already there is not a failure; nothing started at all is", async () => {
  assert.deepEqual(await startEach(picks, starter({ 1: 409, 2: 409, 3: 409 }).start), []);
  await assert.rejects(() => startEach(picks, starter({ 1: 502, 2: 502, 3: 502 }).start), { status: 502 });
  assert.deepEqual(await startEach([], async () => {}), []);
});

test("a pending request whose downloads started is taken up; one only looked at stays pending", () => {
  const now = Date.parse("2027-01-02T12:00:00Z");
  const r = { id: "x", kind: "tv", status: "pending", arr: { service: "sonarr", id: 16, added: true }, updatedAt: "2027-01-02T06:00:00Z" };
  const snap = { ready: 388, total: 401, queued: [], monitored: true };
  const next = resumeApproval(r, snap, now);
  assert.equal(next.status, "approved");
  assert.equal(next.arr.added, false);
  assert.equal(followRequest(next, snap, now).status, "incomplete");
  assert.equal(resumeApproval(r, { ...snap, monitored: false }, now), r);
  assert.equal(resumeApproval(r, { ...snap, ready: 0 }, now), r);
  assert.equal(resumeApproval({ ...r, arr: { ...r.arr, added: false } }, snap, now).status, "pending");
});
