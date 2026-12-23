// Kino updater, the folder where backups are copied (Administration › Sauvegarde): writes KINO_BACKUP_COPY in .env and starts the
// backup service again with it. The server is not touched: nobody's film stops. What fails is undone.
import { WITH_FOLDERS, filesLine } from "./folders.mjs";
import { envLines, tarOf } from "./options.mjs";

export const COPIES = "backup-copy";                    // the target of this job, in « kino.version »
const FOLDER = "Kino-Sauvegardes";                      // Kino's own folder inside the one chosen: nothing else is touched

/** Kino's folder for the copies, inside the one chosen (itself when it is that folder already). */
export const copiesIn = (path) => (path.split("/").pop() === FOLDER ? path : `${path.replace(/\/$/, "")}/${FOLDER}`);

export function copiesScript() {
  return `set -u
umask 077
trap 'rm -f /tmp/kino-settings /tmp/env.old /tmp/env.new' EXIT
fail() { echo "KINO_FAIL $1"; exit 1; }
cd "$KINO_DIR/installation" || fail copy
echo "KINO_STEP files"
grep -q KINO_BACKUP_COPY compose.yaml || fail copy
[ -f .env ] && cp .env /tmp/env.old
restore() { if [ -f /tmp/env.old ]; then cat /tmp/env.old > .env; else rm -f .env; fi; }
[ ! -f .env ] || grep -v '^KINO_BACKUP_COPY=' .env > /tmp/env.new
[ -s /tmp/env.new ] && [ -n "$(tail -c 1 /tmp/env.new)" ] && echo >> /tmp/env.new
cat /tmp/kino-settings >> /tmp/env.new
cat /tmp/env.new > .env || { restore; fail copy; }
[ -f /tmp/env.old ] || chown "$(stat -c %u:%g .)" .env 2>/dev/null || true
${WITH_FOLDERS}
docker compose config -q 2>/dev/null || { restore; fail copy; }
echo "KINO_STEP start"
if ! docker compose up -d --no-deps --pull never kino-backup; then
  restore
  docker compose up -d --no-deps --pull never kino-backup
  fail start
fi
echo "KINO_DONE"
`;
}

/** The container that applies it (Docker Engine API body), and the file to put in it. source: as Docker knows the folder; "" for none. */
export function copiesJob(plan, image, labels, system, source) {
  const separator = system === "windows" ? ";" : ":";
  return {
    spec: {
      Image: image,
      Cmd: ["sh", "-c", copiesScript()],
      WorkingDir: plan.root,
      Env: [`KINO_DIR=${plan.root}`, `COMPOSE_PROJECT_NAME=${plan.project}`, `COMPOSE_FILE=${plan.files.join(":")}`, `KINO_FILES=${filesLine(labels, separator)}`],
      Labels: { "kino.update": "1", "kino.version": COPIES },
      HostConfig: { Binds: ["/var/run/docker.sock:/var/run/docker.sock", `${plan.root}:${plan.root}`] },
    },
    file: tarOf("kino-settings", envLines({ KINO_BACKUP_COPY: source })),
  };
}
