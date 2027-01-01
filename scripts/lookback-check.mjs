// きのうの振り返りの記事を機械で確かめる（決まり：docs/lookback.md 2-2章）。
// 使い方：node scripts/lookback-check.mjs <記事の置き場の根> [日付 ...]
//   記事の置き場＝ articles/<年>/<月>/<日付>.json・materials/<年>/<月>/<日付>.txt・ledger/mesen.csv がある所。
//   日付を省くと全部。落ちが 1 つでもあれば終了コード 1。
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkArticle2 } from "./lookback-check-form2.mjs";
import { echoesOf } from "./lookback-echo.mjs";
import { radarSide, staleOf } from "./lookback-compare.mjs";
import { checkRadar } from "./lookback-radar.mjs";
import { checkArticle } from "./lookback-check-lib.mjs";
import { appRefuses, wireFromRoot } from "./lookback-files.mjs";
import { bodyOfArticle, withNotes } from "./lookback-wire-lib.mjs";

const [root, ...only] = process.argv.slice(2);
if (!root) { console.error("記事の置き場の根を渡してください"); process.exit(2); }
const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
const files = walk(join(root, "articles")).filter((f) => f.endsWith(".json")).sort();
const ledgerPath = join(root, "ledger", "mesen.csv");
const ledger = existsSync(ledgerPath) ? readFileSync(ledgerPath, "utf8").trim().split("\n").slice(1).map((l) => { const [date, kind] = l.split(","); return { date, kind }; }) : [];
const byDate = new Map(files.map((f) => JSON.parse(readFileSync(f, "utf8"))).map((a) => [a.date, a]));
let nFail = 0, nWarn = 0, n = 0;
for (const f of files) {
  const raw = readFileSync(f, "utf8");
  const a = JSON.parse(raw);
  if (only.length && !only.includes(a.date)) continue;
  const mp = f.replace(join(root, "articles"), join(root, "materials")).replace(/\.json$/, ".txt");
  // 材料の JSON（npm run lookback:material）があれば、値でも確かめる
  const jp = mp.replace(/\.txt$/, ".json");
  // 形の版で分ける：form 2＝新しい構成、ほかは前の構成。
  const [txt, data] = [existsSync(mp) ? readFileSync(mp, "utf8") : null, existsSync(jp) ? JSON.parse(readFileSync(jp, "utf8")) : null];
  const r = (a.form === 2 ? checkArticle2 : checkArticle)(a, txt, ledger, data);
  // 絵を見て書いた行と、機械の読み（材料の JSON に radar のある日だけ）
  const seen = checkRadar(txt ?? "", data?.radar);
  for (const msg of seen.wrong) r.fail.push({ rule: "雨雲", where: "材料の .txt", msg });
  if (seen.unchecked.length) r.warn.push({ rule: "雨雲", where: "材料の .txt", msg: `${seen.unchecked.join("・")}時は、高知にかかるかを「雨雲（」の行から読めず、照らしていない` });
  if (data?.pictures?.radar?.length && !data.radar) r.warn.push({ rule: "雨雲", where: "材料の .json", msg: "機械の読みが無い前の材料なので、「雨雲（」の行を照らしていない" });
  // 出ていた警報・注意報などを、記事が見ていない（送る道具も同じ所で断る）
  if (a.form === 2) for (const d of withNotes(data?.data ?? [], txt ?? "", bodyOfArticle(a))) if (d.out) r.fail.push({ rule: "見た物", where: "記事", msg: `${d.name}：この日に出ていた ${d.out.join("・")} が、記事に無い（書かないなら、材料の .txt に「見た（${d.out[0]}）：わけ」の行を足す）` });
  // 送ったときに、アプリが受け取るか（画面に出す形へ変えて、アプリと同じ読みに通す）
  if (a.form === 2) {
    const w = wireFromRoot(root, a.date);
    const why = w.ok ? await appRefuses(w.wire) : w.why;
    if (why) r.fail.push({ rule: "送る形", where: "記事", msg: `アプリが受け取らない（${why}）` });
  }
  r.warn.push(...echoesOf(a, byDate));
  const stale = staleOf(data, raw);
  if (stale) r.warn.push({ rule: "材料が変わった", where: "記事", msg: stale });
  n++; nFail += r.fail.length; nWarn += r.warn.length;
  console.log(`${r.date}  落ち ${r.fail.length}・要確認 ${r.warn.length}`);
  for (const x of r.fail) console.log(`  落ち   [${x.rule}] ${x.where}：${x.msg}`);
  for (const x of r.warn) console.log(`  要確認 [${x.rule}] ${x.where}：${x.msg}`);
  // 合否は決めない。レビュー役が、文と読みを見比べる
  const side = radarSide(a, data?.radar);
  if (side) {
    console.log(`  見比べ [雨雲] 機械の読みの一日：${side.day}`);
    for (const x of side.rows) console.log(`    ${x.where}「${x.text}」\n${(x.reads.length ? x.reads : ["時刻の無い文（一日の読みと見比べる）"]).map((t) => `      ${t}`).join("\n")}`);
  }
}
console.log(`\n${n} 本：落ち ${nFail}・要確認 ${nWarn}`);
process.exit(nFail ? 1 : 0);
