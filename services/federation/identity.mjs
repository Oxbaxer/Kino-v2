// Who a Kino is: an Ed25519 key pair made once. Its public half (43 letters) is its name for the other Kinos, whatever its address.
// Everything they tell each other is signed: « seal » writes { b: the text, s: its signature }, « open » gives the value back only
// when the signature is right. Each kind of text has its own prefix, so that one is never taken for another.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";

const RAW_ID = /^[A-Za-z0-9_-]{43}$/;

/** One spelling per key: base64url leaves two spare bits, which would let a blocked Kino come back under « another » name. */
export const isId = (id) => typeof id === "string" && RAW_ID.test(id) && Buffer.from(id, "base64url").toString("base64url") === id;

export function newIdentity() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return { id: publicKey.export({ format: "jwk" }).x, secret: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64") };
}

/** Whether what was stored is still a whole identity. */
export function soundIdentity(who) {
  try { return isId(who?.id) && createPublicKey(keyOf(who)).export({ format: "jwk" }).x === who.id; } catch { return false; }
}

const keyOf = (who) => createPrivateKey({ key: Buffer.from(who.secret, "base64"), format: "der", type: "pkcs8" });

export function seal(who, kind, value) {
  const b = JSON.stringify(value);
  return { b, s: sign(null, Buffer.from(`kino-${kind}-1\n${b}`), keyOf(who)).toString("base64url") };
}

/** The value signed by `id`, or null. */
export function open(id, kind, sealed) {
  if (!isId(id) || typeof sealed?.b !== "string" || typeof sealed.s !== "string") return null;
  try {
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: id }, format: "jwk" });
    if (!verify(null, Buffer.from(`kino-${kind}-1\n${sealed.b}`), key, Buffer.from(sealed.s, "base64url"))) return null;
    const value = JSON.parse(sealed.b);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

/** A short form two people can read to each other on the phone. */
export const shortOf = (id) => createHash("sha256").update(id).digest("hex").slice(0, 12).toUpperCase().match(/.{4}/g).join(" ");
