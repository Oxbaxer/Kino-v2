// Tests of the folder where backups are copied (copies.mjs). node --test services/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { COPIES, copiesIn, copiesJob, copiesScript } from "./copies.mjs";
import { planOf, runView } from "./lib.mjs";

const labels = {
  "com.docker.compose.project": "kino", "com.docker.compose.project.working_dir": "C:\\Kino\\installation",
  "com.docker.compose.project.config_files": "C:\\Kino\\installation\\compose.yaml",
};

test("Kino keeps to its own folder inside the one chosen", () => {
  assert.equal(copiesIn("E:/"), "E:/Kino-Sauvegardes");
  assert.equal(copiesIn("E:/Copies"), "E:/Copies/Kino-Sauvegardes");
  assert.equal(copiesIn("E:/Kino-Sauvegardes"), "E:/Kino-Sauvegardes");
});

test("the job names the folder in .env only, and the page can follow it", () => {
  const { spec, file } = copiesJob(planOf(labels), "docker:cli", labels, "windows", "/run/desktop/mnt/host/e/Kino-Sauvegardes");
  assert.ok(file.includes("KINO_BACKUP_COPY='/run/desktop/mnt/host/e/Kino-Sauvegardes'\n"));
  assert.ok(copiesJob(planOf(labels), "docker:cli", labels, "windows", "").file.includes("KINO_BACKUP_COPY=\n"));
  assert.equal(runView({ State: { Running: true }, Config: { Labels: spec.Labels } }, "KINO_STEP start").target, COPIES);
});

test("the installation gives that folder to the backup service, and only to it", () => {
  const compose = readFileSync(new URL("../../installation/compose.yaml", import.meta.url), "utf8");
  assert.match(compose, /^ {6}- \$\{KINO_BACKUP_COPY:-kino-backup\}:\/copies$/m);
  assert.match(compose, /^ {6}BACKUP_COPY: \$\{KINO_BACKUP_COPY:-\}$/m);
  assert.equal(compose.match(/KINO_BACKUP_COPY/g).length, 2);
});

test("the script is valid shell", { skip: spawnSync("sh", ["-c", "exit 0"]).status !== 0 }, () => {
  execFileSync("sh", ["-n"], { input: copiesScript() });
});
