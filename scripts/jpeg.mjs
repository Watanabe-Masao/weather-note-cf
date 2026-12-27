// JPEG を読む小さな部品（ライブラリを足さずに、ひまわりの雲の画像に印を重ねるため。scripts/lookback-pictures.mjs）。
// 読めるのは、気象庁のひまわりのタイルの形：順に並んだ 8 ビットの物（baseline）、グレーか YCbCr の 3 色。ほかの形（progressive など）は断る。
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
/** 逆の余弦変換の重み：[画素][周波数]。 */
const COS = Array.from({ length: 8 }, (_, x) => Array.from({ length: 8 }, (_, u) => (u ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(((2 * x + 1) * u * Math.PI) / 16)));

/** 符号の表：長さと符号 → 値。 */
function huffman(data) {
  const map = new Map();
  let [code, k] = [0, 16];
  for (let len = 1; len <= 16; len++, code <<= 1) for (let i = 0; i < data[len - 1]; i++) map.set((len << 16) | code++, data[k++]);
  return { map, size: k };
}

/** 絵の中身のビットを、頭から読む。 */
function bits(buf, start) {
  let [at, have, left] = [start, 0, 0];
  const bit = () => {
    if (!left) {
      if (at >= buf.length) throw new Error("JPEG が途中で切れている");
      have = buf[at++];
      if (have === 0xff) {
        if (buf[at] !== 0) throw new Error("JPEG が途中で切れている");
        at++;
      }
      left = 8;
    }
    return (have >> --left) & 1;
  };
  return {
    code(table) {
      for (let len = 1, c = 0; len <= 16; len++) { c = (c << 1) | bit(); const v = table.get((len << 16) | c); if (v !== undefined) return v; }
      throw new Error("JPEG が壊れている（符号が読めない）");
    },
    number(n) {
      let v = 0;
      for (let i = 0; i < n; i++) v = (v << 1) | bit();
      return n && v < 1 << (n - 1) ? v - (1 << n) + 1 : v;
    },
    /** 区切り（RSTn）を越える。 */
    restart() {
      left = 0;
      if (buf[at] !== 0xff || (buf[at + 1] & 0xf8) !== 0xd0) throw new Error("JPEG が壊れている（区切りが無い）");
      at += 2;
    },
    end: () => at,
  };
}

/** 8×8 の係数 → 画素（0〜255 に収める前の値）。 */
function pixels(coef) {
  const [mid, out] = [new Float32Array(64), new Float32Array(64)];
  for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { let s = 0; for (let u = 0; u < 8; u++) s += coef[v * 8 + u] * COS[x][u]; mid[v * 8 + x] = s; }
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { let s = 0; for (let v = 0; v < 8; v++) s += mid[v * 8 + x] * COS[y][v]; out[y * 8 + x] = s + 128; }
  return out;
}

/** 絵（RGBA、1 画素 4 バイト）。 */
export function decodeJpeg(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error("JPEG ではない");
  const [quant, dc, ac] = [[], [], []];
  let [at, frame, every, scan] = [2, null, 0, null];
  while (!scan) {
    if (at + 4 > buf.length || buf[at] !== 0xff) throw new Error("JPEG が途中で切れている");
    const type = buf[at + 1];
    const n = buf.readUInt16BE(at + 2);
    const data = buf.subarray(at + 4, at + 2 + n);
    if (type === 0xdb) for (let i = 0; i < data.length; i += 65) { if (data[i] >> 4) throw new Error("読めない形の JPEG"); quant[data[i] & 15] = data.subarray(i + 1, i + 65); }
    else if (type === 0xc4) for (let i = 0; i < data.length; ) { const t = huffman(data.subarray(i + 1)); (data[i] >> 4 ? ac : dc)[data[i] & 15] = t.map; i += 1 + t.size; }
    else if (type === 0xdd) every = data.readUInt16BE(0);
    else if (type === 0xc0) {
      frame = { h: data.readUInt16BE(1), w: data.readUInt16BE(3), parts: Array.from({ length: data[5] }, (_, i) => ({ id: data[6 + i * 3], sx: data[7 + i * 3] >> 4, sy: data[7 + i * 3] & 15, q: data[8 + i * 3], last: 0 })) };
      if (data[0] !== 8 || ![1, 3].includes(data[5])) throw new Error("読めない形の JPEG");
    } else if (type > 0xc0 && type < 0xd0 && type !== 0xc8 && type !== 0xcc) throw new Error("読めない形の JPEG");
    else if (type === 0xda) scan = data;
    at += 2 + n;
  }
  if (!frame || scan[0] !== frame.parts.length) throw new Error("読めない形の JPEG");
  for (let i = 0; i < scan[0]; i++) { const c = frame.parts.find((x) => x.id === scan[1 + i * 2]); [c.dc, c.ac] = [dc[scan[2 + i * 2] >> 4], ac[scan[2 + i * 2] & 15]]; }
  const { w, h, parts } = frame;
  const [mx, my] = [Math.max(...parts.map((c) => c.sx)), Math.max(...parts.map((c) => c.sy))];
  const [cols, rows] = [Math.ceil(w / (8 * mx)), Math.ceil(h / (8 * my))];
  for (const c of parts) { c.w = cols * c.sx * 8; c.px = new Float32Array(c.w * rows * c.sy * 8); }
  const read = bits(buf, at);
  for (let m = 0; m < cols * rows; m++) {
    if (every && m && m % every === 0) { read.restart(); for (const c of parts) c.last = 0; }
    for (const c of parts) for (let v = 0; v < c.sy; v++) for (let u = 0; u < c.sx; u++) {
      const coef = new Float32Array(64);
      c.last += read.number(read.code(c.dc));
      coef[0] = c.last * quant[c.q][0];
      for (let k = 1; k < 64; k++) {
        const s = read.code(c.ac);
        if (!(s & 15)) { if (s !== 0xf0) break; k += 15; continue; }
        k += s >> 4;
        if (k > 63) throw new Error("JPEG が壊れている（符号が多すぎる）");
        coef[ZIGZAG[k]] = read.number(s & 15) * quant[c.q][k];
      }
      const block = pixels(coef);
      const [x0, y0] = [((m % cols) * c.sx + u) * 8, (Math.floor(m / cols) * c.sy + v) * 8];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) c.px[(y0 + y) * c.w + x0 + x] = block[y * 8 + x];
    }
  }
  if (buf[read.end()] !== 0xff || buf[read.end() + 1] !== 0xd9) throw new Error("JPEG が途中で切れている");
  const px = Buffer.alloc(w * h * 4, 255);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [Y, b = 128, r = 128] = parts.map((c) => c.px[Math.floor((y * c.sy) / my) * c.w + Math.floor((x * c.sx) / mx)]);
    const i = (y * w + x) * 4;
    px[i] = clamp(Y + 1.402 * (r - 128));
    px[i + 1] = clamp(Y - 0.344136 * (b - 128) - 0.714136 * (r - 128));
    px[i + 2] = clamp(Y + 1.772 * (b - 128));
  }
  return { w, h, px };
}
