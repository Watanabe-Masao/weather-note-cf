// PNG を読む・書く小さな部品（ライブラリを足さずに、振り返りの絵に印を重ねるため。scripts/lookback-pictures.mjs）。
// 読めるのは、気象庁の天気図と雨雲の絵の形：1〜8 ビットの色番号・グレー・RGB・RGBA、飛び越し無し。ほかの形は断る。
import { deflateSync, inflateSync } from "node:zlib";

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 6: 4 };

/** 絵（RGBA、1 画素 4 バイト）。 */
export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error("PNG ではない");
  let at = 8;
  let head = null;
  let palette = null;
  let alpha = null;
  const parts = [];
  while (at < buf.length) {
    const n = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + n);
    // 届く途中で壊れた絵を、雨や雨なしとして読まない
    if (at + 12 + n > buf.length) throw new Error("PNG が途中で切れている");
    if (crc(buf.subarray(at + 4, at + 8 + n)) !== buf.readUInt32BE(at + 8 + n)) throw new Error("PNG が壊れている（CRC が合わない）");
    if (type === "IHDR") head = { w: data.readUInt32BE(0), h: data.readUInt32BE(4), depth: data[8], color: data[9], interlace: data[12] };
    else if (type === "PLTE") palette = data;
    else if (type === "tRNS") alpha = data;
    else if (type === "IDAT") parts.push(data);
    at += 12 + n;
  }
  const { w, h, depth, color, interlace } = head;
  const ch = CHANNELS[color];
  if (!ch || interlace || depth > 8 || (depth < 8 && ch > 1) || (color === 3 && !palette)) throw new Error(`読めない形の PNG（色 ${color}・${depth}ビット）`);
  const raw = inflateSync(Buffer.concat(parts));
  const bpp = Math.max(1, (ch * depth) >> 3);
  const stride = Math.ceil((w * ch * depth) / 8);
  if (raw.length < h * (stride + 1)) throw new Error("PNG が途中で切れている");
  const px = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? line[i - bpp] : 0;
      const b = prev[i];
      if (filter === 1) line[i] += a;
      else if (filter === 2) line[i] += b;
      else if (filter === 3) line[i] += (a + b) >> 1;
      else if (filter === 4) {
        const c = i >= bpp ? prev[i - bpp] : 0;
        const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
        line[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const v = depth < 8 ? (line[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1) : line[x * ch];
      if (color === 3) px.set([palette[v * 3], palette[v * 3 + 1], palette[v * 3 + 2], alpha?.[v] ?? 255], o);
      else if (color === 0) { const g = Math.round((v * 255) / ((1 << depth) - 1)); px.set([g, g, g, 255], o); }
      else {
        px[o] = v;
        px[o + 1] = line[x * ch + 1];
        px[o + 2] = line[x * ch + 2];
        px[o + 3] = ch === 4 ? line[x * ch + 3] : 255;
      }
    }
    prev = line;
  }
  return { w, h, px };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};
/** RGBA の絵を PNG に（透けは捨てる）。 */
export function encodePng({ w, h, px }) {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.copy(raw, y * (w * 3 + 1) + 1 + x * 3, (y * w + x) * 4, (y * w + x) * 4 + 3);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([SIG, chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
