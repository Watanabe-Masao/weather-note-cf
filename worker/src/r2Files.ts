// R2 に置くファイルの扱いの共通の部品（2026-12-25）：sha256・gzip・PNG の確かめ・「置いて読み戻す」。
// 前は保存の道ごとに同じ物を写して持っていた。新しい保存の道もここを使う（写しは test/r2-tables.test.ts が落とす）。
import type { Bucket } from "./r2Archive";

/** 中身の sha256（16進）。文字は UTF-8 の並びとして。 */
export async function sha256(b: Uint8Array | string): Promise<string> {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : (b as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const through = async (data: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(t)).arrayBuffer());
export const gzip = (data: Uint8Array<ArrayBuffer>) => through(data, new CompressionStream("gzip"));
export const gunzip = (data: Uint8Array<ArrayBuffer>) => through(data, new DecompressionStream("gzip"));

/** PNG の終わりの印（IEND の塊）。 */
const PNG_END = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
/** PNG の頭と終わりの印があり、短すぎないか。200 で返る間違いの頁も、途中で切れた返事も「残した」と数えない
 *  （雨雲は約3時間で取り直せなくなる）。控えにある実物 55,524枚（2026-11〜12-26）は、どれもこの終わりだった。 */
export const isPng = (b: Uint8Array, min = 50) => b.length >= min && b[0] === 0x89 && b[1] === 0x50 && PNG_END.every((x, i) => b[b.length - PNG_END.length + i] === x);

/** JPEG の頭があり、短すぎないか（同じく）。 */
export const isJpeg = (b: Uint8Array, min = 50) => b.length >= min && b[0] === 0xff && b[1] === 0xd8;

/** 電文を gzip で置き、読み戻して、ほどいた中身の sha256 が hash と同じときだけ成功とする。返すのは置いた大きさ。 */
export async function putTelegram(bucket: Bucket, key: string, raw: Uint8Array<ArrayBuffer>, hash: string, name: string, customMetadata: Record<string, string>): Promise<number> {
  const zipped = await gzip(raw);
  await bucket.put(key, zipped, { httpMetadata: { contentType: "application/gzip" }, customMetadata: { sha256: hash, ...customMetadata } });
  const back = await bucket.get(key);
  if (!back) throw new Error(`${name}: R2 に置いた物が読めない`);
  if ((await sha256(await gunzip(new Uint8Array(await back.arrayBuffer())))) !== hash) throw new Error(`${name}: R2 から読み戻した物のハッシュが違う`);
  return zipped.length;
}
