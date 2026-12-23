// 端末の役：届いた知らせの暗号をほどく（試験だけで使う）。
import { hkdf } from "../worker/src/webpush";

export const enc = new TextEncoder();
// The test plays the browser with Node's WebCrypto; the Workers type definitions do not describe it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const subtle: any = crypto.subtle;

/** The browser's side: decrypt an aes128gcm push message (RFC 8291). */
export async function decrypt(body: Uint8Array, ua: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const sealed = body.slice(21 + idlen);
  const uaPublic = new Uint8Array(await subtle.exportKey("raw", ua.publicKey));
  const asKey = await subtle.importKey("raw", asPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPublic, ...asPublic]), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, sealed));
  if (plain[plain.length - 1] !== 2) throw new Error("last-record delimiter");
  return new TextDecoder().decode(plain.slice(0, -1));
}
