// 七十二候の「候の話」：下書きを本番に出さない見張り（読みものの scripts/reading-drafts.mjs と同じ考え）。vite build のあとに走らせる。
// src/koyomi/kouNotes.ts の KOU_NOTES_PUBLISHED を読み、dist の中（client と worker の全部のファイル）を見る。
//   下書き（false）：話の本文（text と origin の全部）が、どのファイルにも無いこと。
//   公開（true）  ：本文が client にあること（印だけ変えて、KoyomiRing の import.meta.env.DEV を外し忘れたとき）。
// 目印は kouNotes.ts と kouNotes/*.ts から読む（ここに文を写さない）。読めなければ落とす（見張りが空回りしないため）。
//   node scripts/kou-drafts.mjs [dist]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** 公開の印。読めなければ null。 */
export function kouPublishedOf(notes) {
  const m = notes.match(/export const KOU_NOTES_PUBLISHED = (true|false);/);
  return m ? m[1] === "true" : null;
}

/** 目印：話の本文（各段の text）の段ごとの字。段の区切り「\n」は build で書き方が変わるので、段に分けて探す。 */
export function kouMarkersOf(notes) {
  return [...notes.matchAll(/\b(?:text|head): "([^"]+)"/g)].flatMap((m) => m[1].split("\\n")).filter((t) => t.length >= 8);
}

const forms = (s) => [s, [...s].map((c) => (c.charCodeAt(0) > 0x7e ? `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}` : c)).join("")];

function filesOf(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesOf(p));
    else out.push(p);
  }
  return out;
}

/** 見張りの答え：落とすわけの並び（空ならよい）。 */
export function checkKouDist(dist, published, markers) {
  if (published == null) return ["src/koyomi/kouNotes.ts の KOU_NOTES_PUBLISHED が読めない（見張りの読み方を直す）"];
  if (markers.length === 0) return ["src/koyomi/kouNotes.ts から話の本文が読めない（見張りの読み方を直す）"];
  // 文節の切れ目（U+200B、phraseBreaks.ts が組み立てのとき入れる）は、本文と照らす前に外す。
  const files = filesOf(dist).map((p) => ({ p, s: readFileSync(p, "utf8").replace(/\u200B|\\u200B/gi, "") }));
  if (files.length === 0) return [`${dist} にファイルが無い（先に vite build）`];
  const out = [];
  for (const v of markers) {
    const hit = files.filter((f) => forms(v).some((x) => f.s.includes(x)));
    if (!published && hit.length) out.push(`下書きの候の話「${v.slice(0, 20)}…」が本番の build にある：${hit.map((f) => f.p).join(", ")}`);
    if (published && !hit.some((f) => f.p.split(/[\\/]/).includes("client"))) out.push(`公開の印なのに、候の話「${v.slice(0, 20)}…」が client に無い（KoyomiRing の import.meta.env.DEV を外し忘れ）`);
  }
  return out;
}

/** 話の本文のあるファイルを全部つなげて読む（kouNotes.ts と、季節ごとに分けた kouNotes/*.ts）。 */
export function kouNotesSource() {
  const dir = new URL("../src/koyomi/kouNotes/", import.meta.url);
  const parts = readdirSync(dir).filter((f) => f.endsWith(".ts")).sort().map((f) => readFileSync(new URL(f, dir), "utf8"));
  return [readFileSync(new URL("../src/koyomi/kouNotes.ts", import.meta.url), "utf8"), ...parts].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] ?? "dist";
  const notes = kouNotesSource();
  const published = kouPublishedOf(notes);
  const markers = kouMarkersOf(notes);
  const out = checkKouDist(dist, published, markers);
  console.log(`七十二候の話：${published ? "公開" : "下書き"}（目印 ${markers.length} 個を ${dist} で見た）`);
  if (out.length) {
    for (const o of out) console.error(`NG ${o}`);
    process.exit(1);
  }
}
