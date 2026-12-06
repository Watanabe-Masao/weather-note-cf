// 入力の指紋（WPE M1a PR 2、設計 第3版 6章、2026-12-06 渡辺さん「A」）。
// 何のため：解析の結果を出したあとで、使った入力（気象庁の値など）が直されたら見つける（追跡）。古い値は残らない（再現ではない）。
// どう作るか：
//   1. 正規化：系列の見出し（変数・取得の仕様・地点・期間・観測か予報か・asOf・時間の区切り）と、点ごとの欄（時刻・値・単位・品質・出どころ・
//      疑問値・打ち切り、または欠測とその理由）を、決まった順の JSON の配列の1行にする。欄を変えたら DIGEST_FORMAT を上げる。
//   2. 日ごとの指紋：気象庁の1日（時別は区間の終わりの時刻なので、0:00 の値は前の日）ごとの行を SHA-256 にかける。
//   3. 全体の指紋：見出しと、日ごとの指紋を並べて、もう一度 SHA-256（小さなマークル木：違えば、どの日かまで絞れる）。
// SHA-256 をここに書く理由：画面（ブラウザ）・Worker（workerd）・試験（Node）の3つで、待たずに（同期で）同じ値を出すため。
//   crypto.subtle は待つ形でしか使えず、node:crypto はブラウザに無い。正しさは公表の試験の値と node:crypto との一致で確かめる（試験）。
//   改ざんを防ぐ目的ではない（鍵は使わない）。
import type { Series, Val } from "./types";

/** 正規化の書式の版。指紋に入れる欄・書き方を変えたら上げる（古い指紋とは比べられない）。 */
export const DIGEST_FORMAT = 2;

// ── SHA-256（FIPS 180-4）─────────────────────────────────────────────
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
  0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

/** 文字（UTF-8）の SHA-256 を、16 進の 64 文字で。 */
export function sha256(text: string): string {
  const msg = new TextEncoder().encode(text);
  const bitLen = msg.length * 8;
  const total = Math.ceil((msg.length + 9) / 64) * 64;
  const buf = new Uint8Array(total);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(total - 4, bitLen >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}

// ── 正規化 ─────────────────────────────────────────────────────────
// 書式 2（中間審査 MI-08・MI-09、2026-12-06）：欄を固定の順の JSON の配列にする（文字の中の区切りと、欄の境目を取り違えない。
//   書式 1 は区切りの文字を消していたので、違う入力が同じ行になりえた）。見出しに時間の区切り（band）を足した。
// 何の同一性か（MI-10）：取得した入力そのものの識別。同じ意味でも表記が違えば（"+09:00" の有無など）違う指紋になる。
//   区切りの表示名（label）は意味ではないので入れない。
/** 数の書き方を1つに：JavaScript の最短の往復表記。-0 は 0。NaN・無限は投げる（入力の値として来ない約束）。 */
const num = (x: number): string => {
  if (!Number.isFinite(x)) throw new Error(`指紋に入れられない数：${x}`);
  return Object.is(x, -0) ? "0" : String(x);
};
const str = (x: string | undefined): string | null => (x === undefined ? null : String(x));

/** 点1つの正規化した行。欄の順は固定（ここを変えたら DIGEST_FORMAT を上げる）。 */
export function canonicalPoint(t: string, val: Val): string {
  if ("none" in val) return JSON.stringify(["none", str(t), str(val.none)]);
  return JSON.stringify(["v", str(t), num(val.v), str(val.unit), str(val.q), str(val.src), val.doubt === true, str(val.bound)]);
}

/** 系列の見出しの正規化した行。 */
export function canonicalHead(s: Series): string {
  const b = s.band;
  return JSON.stringify([
    `f${DIGEST_FORMAT}`,
    str(s.var),
    str(s.key),
    str(s.unit),
    str(s.grain),
    str(s.source),
    str(s.origin),
    str(s.where),
    s.frame ? [str(s.frame.from), str(s.frame.to)] : null,
    s.asOf ? [str(s.asOf.cutoff), (s.asOf.receipts ?? []).map((r) => String(r))] : null,
    b ? [str(b.set), str(b.id), str(b.basis), str(b.date), num(b.fromMin), num(b.toMin), b.snapped === true] : null,
  ]);
}

/**
 * 点の時刻を、気象庁の1日に振り分ける：日別は t の日。時別は区間の終わりの時刻なので、1分前の日（0:00 の値は前の日の 24 時）。
 * 時刻は日本時間の壁時計の文字（"2026-12-05T01:00" か "+09:00" つき）として扱う。日付で始まらない t は "-"。
 */
export function dayOfPoint(s: Pick<Series, "grain">, t: string): string {
  // 日付で始まらない t（並びの番号で並べる系列）は、1つのまとまり "-" にする
  if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return "-";
  if (s.grain !== "1h") return t.slice(0, 10);
  const ms = Date.parse(`${t.slice(0, 16)}:00Z`);
  if (!Number.isFinite(ms)) throw new Error(`時刻が読めない：${t}`);
  return new Date(ms - 60_000).toISOString().slice(0, 10);
}

export interface InputDigest {
  /** 正規化の書式の版。 */
  format: number;
  /** 全体の指紋（見出し＋日ごとの指紋）。 */
  digest: string;
  /** 見出し（変数・取得の仕様・地点・期間・観測か予報か・asOf）だけの指紋。 */
  head: string;
  /** 日ごとの指紋（古い順）。 */
  days: { date: string; digest: string; points: number }[];
  points: number;
}

/** 系列の入力の指紋。同じ系列からは、いつ・どこで計算しても同じ値。 */
export function inputDigest(s: Series): InputDigest {
  const byDay = new Map<string, string[]>();
  for (const p of s.points) {
    const d = dayOfPoint(s, p.t);
    const rows = byDay.get(d);
    if (rows) rows.push(canonicalPoint(p.t, p.val));
    else byDay.set(d, [canonicalPoint(p.t, p.val)]);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([date, rows]) => ({ date, digest: sha256(rows.join("\n")), points: rows.length }));
  const head = canonicalHead(s);
  const digest = sha256(JSON.stringify([head, days.map((d) => [d.date, d.digest])]));
  return { format: DIGEST_FORMAT, digest, head: sha256(head), days, points: s.points.length };
}

/** 記録した指紋と、今の系列の指紋を比べる：同じか、見出しが違うか・違う日の並び（書式の版が違えば比べられない）。 */
export function compareDigest(recorded: InputDigest, now: InputDigest): { same: true } | { same: false; head: boolean; days: string[]; comparable: boolean } {
  if (recorded.format !== now.format) return { same: false, head: false, days: [], comparable: false };
  if (recorded.digest === now.digest) return { same: true };
  const old = new Map(recorded.days.map((d) => [d.date, d.digest]));
  const cur = new Map(now.days.map((d) => [d.date, d.digest]));
  const dates = [...new Set([...old.keys(), ...cur.keys()])].sort();
  return { same: false, head: recorded.head !== now.head, days: dates.filter((d) => old.get(d) !== cur.get(d)), comparable: true };
}
