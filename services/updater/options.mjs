// Kino updater, the optional parts of Kino turned on and off from Administration › Options (no .env to edit): requests and
// downloads (with their VPN and main folder), the address on the Internet, the NVIDIA card, the Intel chip, the links with other Kinos. Checks what the page sends, and
// writes the job that applies it. Keys travel in a file put into the job's container, erased by the job: never in its
// settings, its log or an answer to the page.
import { FOLDERS_FILE, WITH_FOLDERS, composeOf, filesLine } from "./folders.mjs";
import { CHIP_PROBE } from "./chip.mjs";
import { HttpError } from "../keys/lib.mjs";

/** Each option: its Compose file, the services it adds, and those that must start again to know about it. */
export const OPTIONS = {
  downloads: { file: "compose.downloads.yaml", services: ["gluetun", "qbittorrent", "prowlarr", "radarr", "sonarr", "kino-requests"] },
  remote: { file: "compose.remote.yaml", services: ["caddy", "duckdns"] },
  nvidia: { file: "compose.nvidia.yaml", services: [] },
  intel: { file: "compose.intel.yaml", services: [] },
  federation: { file: "compose.federation.yaml", services: ["kino-federation"] },
};
export const OPTION_TARGET = /^option:(?:downloads|remote|nvidia|intel|federation)$/;
const SETTINGS = "kino-settings";   // in the job's /tmp

// The VPN providers offered, as gluetun names them, and what each needs (« address »: the WireGuard address it gives).
export const PROVIDERS = {
  nordvpn: { wireguard: ["key"], openvpn: true },
  protonvpn: { wireguard: ["key"], openvpn: true },
  mullvad: { wireguard: ["key", "address"], openvpn: false },
  surfshark: { wireguard: ["key", "address"], openvpn: true },
};
export const COUNTRIES = ["France", "Belgium", "Switzerland", "Luxembourg", "Germany", "Netherlands", "Spain", "Italy", "United Kingdom", "Sweden", "Canada"];

const WG_KEY = /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/;
const WG_ADDRESS = /^\d{1,3}(?:\.\d{1,3}){3}\/\d{1,2}$/;
const NORD_TOKEN = /^[0-9a-f]{64}$/i;
const CREDENTIAL = /^[^\s'"\\$`\u0000-\u001f]{3,200}$/;
const DUCK_NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DUCK_TOKEN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NORD_URL = "https://api.nordvpn.com/v1/users/services/credentials";

const text = (v) => (typeof v === "string" ? v.trim() : "");
const need = (ok, message) => { if (!ok) throw new HttpError(400, message); };

/** What NordVPN gives for an access token: { key, user, password }. */
export async function nordCredentials(token, get = fetch) {
  const res = await get(NORD_URL, { headers: { Authorization: `Basic ${Buffer.from(`token:${token}`).toString("base64")}` }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  need(res, "NordVPN ne répond pas pour l’instant. Réessaie dans un instant.");
  need(![400, 401, 403].includes(res.status), "NordVPN refuse ce jeton : il a peut-être expiré. Crées-en un nouveau.");
  const data = res.ok ? await res.json().catch(() => null) : null;
  need(WG_KEY.test(data?.nordlynx_private_key || ""), "NordVPN n’a pas donné la clé attendue. Vérifie que ton abonnement est actif, puis réessaie.");
  return { key: data.nordlynx_private_key, user: text(data.username), password: text(data.password) };
}

/** The VPN's settings for .env, from what the page sends; null keeps those already in .env. */
export async function vpnSettings(vpn, get = fetch) {
  if (!vpn) return null;
  const provider = Object.hasOwn(PROVIDERS, String(vpn.provider)) ? vpn.provider : "";
  need(provider, "Choisis ton fournisseur de VPN.");
  need(COUNTRIES.includes(vpn.country), "Choisis un pays pour le VPN.");
  const openvpn = vpn.type === "openvpn";
  need(!openvpn || PROVIDERS[provider].openvpn, "Ce fournisseur ne fonctionne qu’avec WireGuard.");
  let given = { key: text(vpn.key), user: text(vpn.user), password: text(vpn.password) };
  if (provider === "nordvpn") {
    const token = text(vpn.token);
    need(NORD_TOKEN.test(token), "Ce jeton NordVPN n’est pas complet : il fait 64 caractères, sans espace.");
    given = await nordCredentials(token, get);
  }
  const address = text(vpn.address);
  if (openvpn) need(CREDENTIAL.test(given.user) && CREDENTIAL.test(given.password), "Il manque l’identifiant ou le mot de passe OpenVPN, ou l’un des deux contient un caractère que Kino ne peut pas enregistrer.");
  else {
    need(WG_KEY.test(given.key), "Cette clé WireGuard n’est pas complète : elle fait 44 caractères et finit par « = ».");
    need(!PROVIDERS[provider].wireguard.includes("address") || WG_ADDRESS.test(address), "Il manque l’adresse WireGuard donnée par ton VPN, par exemple 10.64.0.2/32.");
  }
  return {
    KINO_VPN_PROVIDER: provider, KINO_VPN_COUNTRY: vpn.country, KINO_VPN_TYPE: openvpn ? "openvpn" : "wireguard",
    KINO_VPN_WIREGUARD_KEY: openvpn ? "" : given.key, KINO_VPN_WIREGUARD_ADDRESS: openvpn ? "" : address,
    KINO_VPN_USER: openvpn ? given.user : "", KINO_VPN_PASSWORD: openvpn ? given.password : "",
  };
}

/** The Internet address's settings for .env. */
export function remoteSettings(body) {
  const name = text(body?.name).toLowerCase().replace(/^https?:\/\//, "").replace(/\.duckdns\.org\/?$/, "");
  need(DUCK_NAME.test(name), "Écris le nom choisi sur DuckDNS : des lettres, des chiffres et des tirets.");
  need(DUCK_TOKEN.test(text(body?.token)), "Ce jeton DuckDNS n’est pas complet : copie-le en entier, tirets compris.");
  return { KINO_DUCKDNS_NAME: name, KINO_DUCKDNS_TOKEN: text(body.token) };
}

/** Lines of .env that Docker Compose reads back exactly as given. */
export function envLines(settings) {
  return Object.entries(settings).map(([name, value]) => {
    if (!/^KINO_[A-Z_]+$/.test(name) || /[\u0000-\u001f]/.test(value)) throw new Error("bad setting");
    if (!value.includes("'")) return `${name}=${value === "" ? "" : `'${value}'`}\n`;
    need(!/["$`\\]/.test(value), "Kino ne peut pas enregistrer le nom de ce dossier : renomme-le sans guillemet ni symbole.");
    return `${name}="${value}"\n`;
  }).join("");
}

/** One file as a tar archive, the form in which Docker takes a file for a container. */
export function tarOf(name, content) {
  const data = Buffer.from(content, "utf8");
  const head = Buffer.alloc(512);
  const octal = (n, size) => `${n.toString(8).padStart(size - 1, "0")}\0`;
  head.write(name, 0);
  head.write(octal(0o600, 8), 100);
  head.write(octal(0, 8), 108);
  head.write(octal(0, 8), 116);
  head.write(octal(data.length, 12), 124);
  head.write(octal(0, 12), 136);
  head.write("        0", 148);
  head.write("ustar\0" + "00", 257);
  const sum = head.reduce((a, b) => a + b, 0);
  head.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
  return Buffer.concat([head, data, Buffer.alloc((512 - (data.length % 512)) % 512), Buffer.alloc(1024)]);
}

const env = (inspect, name) => (inspect?.Config?.Env || []).find((e) => e.startsWith(`${name}=`))?.slice(name.length + 1) || "";
const stateOf = (inspect) => (inspect ? inspect.State?.Health?.Status || inspect.State?.Status || "" : "");

/** What is on, from the containers there are ({ service: Docker's inspect }). Never a key. */
export function optionsOf(found) {
  const vpn = found.gluetun;
  return {
    downloads: {
      on: Boolean(vpn || found["kino-requests"]),
      vpn: vpn ? { provider: env(vpn, "VPN_SERVICE_PROVIDER"), country: env(vpn, "SERVER_COUNTRIES"), type: env(vpn, "VPN_TYPE"), state: stateOf(vpn) } : null,
    },
    remote: { on: Boolean(found.caddy), name: env(found.duckdns, "SUBDOMAINS"), state: stateOf(found.caddy) },
    nvidia: { on: (found.kino?.HostConfig?.DeviceRequests || []).some((d) => d.Driver === "nvidia" || (d.Capabilities || []).flat().includes("gpu")) || found.kino?.HostConfig?.Runtime === "nvidia" },
    federation: { on: Boolean(found["kino-federation"]), state: stateOf(found["kino-federation"]) },
    intel: { on: (found.kino?.HostConfig?.Devices || []).some((d) => String(d.PathOnHost).startsWith("/dev/dri")) },
  };
}

/**
 * Turns one option on (KINO_TURN=on) or off, with the settings of /tmp/kino-settings written to .env. The VPN is tried first,
 * before anything else changes. What fails is undone: .env as it was, and the containers of before.
 */
export function optionScript() {
  return `set -u
umask 077
step() { echo "KINO_STEP $1"; }
trap 'rm -f /tmp/kino-settings /tmp/env.old /tmp/env.new /tmp/folders.old /tmp/up.log' EXIT
fail() { echo "KINO_FAIL $1"; exit 1; }
cd "$KINO_DIR/installation" || fail copy
f=$KINO_OPTION_FILE
d=${FOLDERS_FILE}
base="$COMPOSE_FILE"
# The chip converts a short video first (chip.mjs), away from the server: nothing has changed yet if it cannot.
if [ "$KINO_OPTION:$KINO_TURN" = intel:on ]; then
  step chip
  image=$(docker inspect -f '{{.Image}}' "$(docker compose ps -aq kino)") || fail copy
  docker run --rm --network none --device /dev/dri:/dev/dri --entrypoint sh "$image" -c "$KINO_PROBE" || fail chip
fi
step files
[ -f "$f" ] || fail copy
[ -f .env ] && cp .env /tmp/env.old
files() { export COMPOSE_FILE="$base"
${WITH_FOLDERS}
}
up() { docker compose up -d --no-deps --pull never "$@"; }
restore() {
  if [ -f /tmp/env.old ]; then cat /tmp/env.old > .env; else rm -f .env; fi
  [ ! -f /tmp/folders.old ] || cat /tmp/folders.old > "$d"
  files
}
# undo reason services...: back to .env as it was; an option that was off leaves no container, the services given start again
undo() {
  why=$1; shift
  [ "$KINO_WAS" = on ] || [ -z "$KINO_ADDS" ] || docker compose rm -sf $KINO_ADDS >/dev/null 2>&1
  restore
  [ $# -eq 0 ] || up --force-recreate "$@" >/dev/null 2>&1
  fail "$why"
}
# Turned off: its programs leave first, while Compose still knows them. Their data stays.
if [ "$KINO_TURN" = off ] && [ -n "$KINO_ADDS" ]; then files; docker compose rm -sf $KINO_ADDS || fail start; fi
# The added folders are named again, with or without the programs that file downloads there (folders.mjs).
if [ -n "$KINO_FOLDERS" ] && [ -f "$d" ]; then
  cp "$d" /tmp/folders.old && printf '%s' "$KINO_FOLDERS" > "$d" || { restore; fail copy; }
fi
cr=$(printf '\\r')
line=$(grep '^COMPOSE_FILE=' .env 2>/dev/null | tail -n 1 | tr -d "\\"' $cr")
value="\${line#COMPOSE_FILE=}"
[ -n "$value" ] || value="$KINO_FILES"
sep="$KINO_SEP"
case "$value" in *";"*) sep=";" ;; *.yaml:*|*.yml:*) sep=":" ;; esac
value=$(printf '%s\\n' "$value" | tr "$sep" '\\n' | grep -v "$f\\$" | tr '\\n' "$sep")
value="\${value%"$sep"}"
[ "$KINO_TURN" = off ] || value="$value$sep$f"
names=$(cut -d= -f1 /tmp/kino-settings | tr '\\n' '|')
[ ! -f .env ] || tr -d '\\r' < .env | grep -v -E "^(\${names}COMPOSE_FILE)=" > /tmp/env.new
[ -s /tmp/env.new ] && [ -n "$(tail -c 1 /tmp/env.new)" ] && echo >> /tmp/env.new
{ cat /tmp/kino-settings; printf 'COMPOSE_FILE=%s\\n' "$value"; } >> /tmp/env.new
cat /tmp/env.new > .env || { restore; fail copy; }
[ -f /tmp/env.old ] || chown "$(stat -c %u:%g .)" .env 2>/dev/null || true
files
docker compose config -q 2>/dev/null || { restore; fail copy; }
if [ "$KINO_OPTION" = downloads ] && [ "$KINO_TURN" = on ]; then
  grep -q -E "^KINO_VPN_(WIREGUARD_KEY|USER)=." .env || { restore; fail nokey; }
fi
if [ "$KINO_TURN" = on ] && [ -n "$KINO_ADDS" ]; then
  step pull
  docker compose pull -q --policy missing $KINO_ADDS || { restore; fail pull; }
fi
# It knows this Kino's address on the Internet: started again when that changes, if it is used.
linked=$(docker compose config --services 2>/dev/null | grep -x kino-federation)
case "$KINO_OPTION:$KINO_TURN" in
  downloads:on)
    step vpn
    [ "$KINO_WAS" = on ] && docker compose stop qbittorrent >/dev/null 2>&1
    back=""; [ "$KINO_WAS" = on ] && back="gluetun qbittorrent"
    server=""; [ "$KINO_MOVED" = yes ] && server=kino
    up --force-recreate gluetun || undo start $back
    n=0; ok=""
    while [ $n -lt 40 ]; do
      ok=$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -aq gluetun)" 2>/dev/null)
      [ "$ok" = healthy ] && break
      n=$((n + 1)); sleep 3
    done
    [ "$ok" = healthy ] || undo vpn $back
    step start
    [ -z "$server" ] || up $server || undo start $server $back
    { up prowlarr radarr sonarr && up kino-requests kino-keys; } || undo start $server $back
    n=0
    while [ $n -lt 20 ] && ! docker compose exec -T kino-requests test -f /stack/qbittorrent/qBittorrent/qBittorrent.conf 2>/dev/null; do n=$((n + 1)); sleep 1; done
    up --force-recreate qbittorrent || undo start $server $back ;;
  remote:on)
    step start
    up caddy duckdns kino-keys $linked > /tmp/up.log 2>&1 || {
      why=start; grep -q -i -E 'port is already allocated|address already in use|ports are not available' /tmp/up.log && why=ports
      if [ "$KINO_WAS" = on ]; then undo $why caddy duckdns kino-keys $linked; else undo $why kino-keys $linked; fi
    } ;;
  remote:off) step start; up kino-keys $linked || fail start ;;
  federation:on) step start; up kino-federation || undo start ;;
  nvidia:*) step start; up kino || undo gpu kino ;;
  intel:*) step start; up kino || undo start kino ;;
esac
echo "KINO_DONE"
`;
}

/** The container that applies an option (Docker Engine API body), and the file to put in it before it starts. */
export function optionJob(plan, image, labels, system, { option, on, was, moved = false, settings = {}, folders = [], share = null, temp = null }) {
  const { file, services } = OPTIONS[option];
  const separator = system === "windows" ? ";" : ":";
  return {
    spec: {
      Image: image,
      Cmd: ["sh", "-c", optionScript()],
      WorkingDir: plan.root,
      Env: [`KINO_DIR=${plan.root}`, `COMPOSE_PROJECT_NAME=${plan.project}`, `COMPOSE_FILE=${plan.files.join(":")}`,
        `KINO_FILES=${filesLine(labels, separator)}`, `KINO_SEP=${separator}`, `KINO_OPTION=${option}`, `KINO_OPTION_FILE=${file}`,
        `KINO_TURN=${on ? "on" : "off"}`, `KINO_WAS=${was ? "on" : "off"}`, `KINO_MOVED=${moved ? "yes" : "no"}`, ...(option === "intel" ? [`KINO_PROBE=${CHIP_PROBE}`] : []), `KINO_ADDS=${services.join(" ")}`,
        `KINO_FOLDERS=${option === "downloads" && (folders.length || share || temp) ? composeOf(system, folders, on, share, temp) : ""}`],
      Labels: { "kino.update": "1", "kino.version": `option:${option}` },
      HostConfig: { Binds: ["/var/run/docker.sock:/var/run/docker.sock", `${plan.root}:${plan.root}`] },
    },
    file: tarOf(SETTINGS, envLines(settings)),
  };
}
