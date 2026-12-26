// Tests of the search for a graphics chip: node --test services/updater
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHIP_PROBE, chipOf } from "./chip.mjs";
import { planOf, runView } from "./lib.mjs";
import { optionJob, optionScript, optionsOf } from "./options.mjs";

const hasSh = spawnSync("sh", ["-c", "command -v timeout awk"]).status === 0;
const VAINFO = `      VAProfileH264High               : VAEntrypointVLD
      VAProfileH264High               : VAEntrypointEncSlice
      VAProfileHEVCMain               : VAEntrypointVLD
      VAProfileHEVCMain10             : VAEntrypointVLD
      VAProfileAV1Profile0            : VAEntrypointEncSliceLP`;

/** The probe with a stand-in ffmpeg that only accepts what `accepts` (a shell pattern on its arguments) says. */
function probe(accepts, chips = ["renderD128"]) {
  const dir = mkdtempSync(join(tmpdir(), "kino-chip-")).replaceAll("\\", "/");
  for (const chip of chips) writeFileSync(join(dir, chip), "");
  writeFileSync(join(dir, "ffmpeg"), `#!/bin/sh\ncase "$*" in ${accepts}) exit 0 ;; esac\nexit 1\n`);
  writeFileSync(join(dir, "vainfo"), `#!/bin/sh\ncat <<'E'\n${VAINFO}\nE\n`);
  for (const f of ["ffmpeg", "vainfo"]) chmodSync(join(dir, f), 0o755);
  const run = spawnSync("sh", ["-c", CHIP_PROBE], { env: { ...process.env, KINO_FFMPEG: dir, KINO_DRI: dir }, encoding: "utf8" });
  return { status: run.status, chip: chipOf(run.stdout.split("\n")) };
}

test("a chip that converts is found, with what it reads (never what it only writes)", { skip: !hasSh }, () => {
  assert.deepEqual(probe("*h264_qsv*"), { status: 0, chip: { type: "qsv", lowPower: false, device: "/dev/dri/renderD128", codecs: ["h264", "hevc", "hevc10"], hdr: false } });
});

test("whether the chip adapts HDR colours is tried too", { skip: !hasSh }, () => {
  assert.equal(probe("*h264_qsv*|*tonemap_opencl*").chip.hdr, true);
  assert.deepEqual(chipOf(["KINO_CHIP vaapi full renderD128  hdr"]), { type: "vaapi", lowPower: false, device: "/dev/dri/renderD128", codecs: [], hdr: true });
});

test("recent chips that only know low power, older ones without Quick Sync, and the second chip of a computer", { skip: !hasSh }, () => {
  assert.equal(probe("*h264_qsv*low_power*").chip.lowPower, true);
  assert.equal(probe("*h264_vaapi*").chip.type, "vaapi");
  assert.equal(probe("*renderD129*h264_qsv*", ["renderD128", "renderD129"]).chip.device, "/dev/dri/renderD129");
});

test("a chip listed that refuses to convert, or none at all, is a no", { skip: !hasSh }, () => {
  assert.deepEqual(probe("nothing"), { status: 1, chip: null });
  assert.deepEqual(probe("*", []), { status: 1, chip: null });
});

test("the job tries the chip before touching anything, and says which one to the page", () => {
  const script = optionScript();
  assert.ok(script.indexOf("fail chip") > 0 && script.indexOf("fail chip") < script.indexOf("step files"));
  const labels = { "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "/k/installation", "com.docker.compose.project.config_files": "/k/installation/compose.yaml" };
  const { spec } = optionJob(planOf(labels), "docker:cli", labels, "linux", { option: "intel", on: true, was: false });
  assert.ok(spec.Env.includes("KINO_OPTION_FILE=compose.intel.yaml") && spec.Env.some((e) => e.startsWith("KINO_PROBE=F=")));
  const ended = (ExitCode, log) => runView({ State: { ExitCode }, Config: { Labels: spec.Labels } }, log);
  assert.equal(ended(1, "KINO_STEP chip\nKINO_FAIL chip").reason, "chip");
  assert.equal(ended(0, "KINO_CHIP vaapi full renderD128 h264\nKINO_DONE").chip.type, "vaapi");
  assert.equal(ended(0, "KINO_CHIP vaapi; full renderD128 h264\nKINO_DONE").chip, null);
});

test("on or off comes from what the server's container was given", () => {
  assert.equal(optionsOf({ kino: { HostConfig: { Devices: [{ PathOnHost: "/dev/dri" }] } } }).intel.on, true);
  assert.equal(optionsOf({ kino: { HostConfig: { Devices: null } } }).intel.on, false);
});
