// 秘密の値の扱い：パスワードを作る・ハッシュにする・比べる。値そのものは保存しない。
// ---- secrets ---------------------------------------------------------------------------------

const enc = new TextEncoder();
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const PW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; // no 0/O, 1/l/I

/** A new password: 16 characters (about 93 bits), without letters that look alike. */
export function newPassword(): string {
  let out = "";
  while (out.length < 16) {
    for (const b of random(32)) if (b < 224 && out.length < 16) out += PW_ALPHABET[b % 56]; // 224 = 4·56: no bias
  }
  return out;
}

export const newId = () => hex(random(16));

/**
 * The stored form of a password. Passwords are always made by the server (never chosen by people),
 * so they are long and random; a moderate PBKDF2 count is enough and keeps login fast on Workers.
 */
export const PW_ITER = 20_000;
export async function hashPassword(password: string, salt: string, iter = PW_ITER): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter }, key, 256);
  return hex(bits);
}

export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

/** Equal strings in time that does not depend on where they differ. */
export async function same(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}
