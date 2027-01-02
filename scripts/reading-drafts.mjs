// 空の読みもの：下書きの記事を本番に出さない見張り（守り②、12/21 10:23 渡辺さん「よろしく」）。vite build のあとに走らせる。
// src/reading/catalog.ts の TOJI_PUBLISHED を読み、dist の中（client と worker の全部のファイル）を見る。
//   下書き（false）：記事の題・本文・札の入口の字・記事の塊（ReadingSheet）が、どのファイルにも無いこと。
//   公開（true）  ：その 4 つが client にあること（印だけ変えて、使う所の条件を外し忘れたとき）。
// 目印の字は記事のデータと札のファイルから読む（ここに文を写さない）。どれか 1 つでも読めなければ落とす（見張りが空回りしないため）。
//   node scripts/reading-drafts.mjs [dist]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("..", import.meta.url);
const src = (p) => readFileSync(new URL(p, root), "utf8");

/** catalog.ts の公開の印。読めなければ null。 */
export function publishedOf(catalog) {
  const m = catalog.match(/export const TOJI_PUBLISHED = (true|false);/);
  return m ? m[1] === "true" : null;
}

/** 記事と入口の目印（題・本文の 1 文・入口の字・塊の名前）。読めなかったものは null のまま返す。 */
export function markersOf(article, near, catalog) {
  // 題：catalog の TOJI_TITLE（記事と入口の両方がここを読む）
  const title = catalog.match(/export const TOJI_TITLE = "([^"]+)";/)?.[1] ?? null;
  // 本文の目印：歴史の節の文（数の差し込みの無い文）
  const body = article.match(/text: "(それでも二十四節気は、季節を表す言葉として残っています。)"/)?.[1] ?? null;
  // 入口のボタンの字：className="nw-read-kicker" の字（「空の読みもの　冬至」）
  const entry = near.match(/className="nw-read-kicker">([^<{]+)</)?.[1] ?? null;
  return { 題: title, 本文: body, 入口の字: entry, 塊の名前: "ReadingSheet" };
}

/** 冬至のあとの話：節気の名・定数の頭・記事のファイル・シートの塊・絵のファイル・本文の目印（数の差し込みの無い 1 文）。話を足すときは、ここに 1 行足す。 */
export const STORIES = [
  { ja: "立春", key: "RISSHUN", file: "src/reading/risshun.ts", sheet: "RisshunSheet", art: "risshun-mame", body: "昼は、同じくらいの長さを、反対の向きに通っていきます。" },
  { ja: "春分", key: "SHUNBUN", file: "src/reading/shunbun.ts", sheet: "ShunbunSheet", art: "shunbun-botamochi", body: "空気は、朝の日を少し早く届け、夕方の日を少し引きとめています。" },
  { ja: "立夏", key: "RIKKA", file: "src/reading/rikka.ts", sheet: "RikkaSheet", art: "rikka-yunomi", body: "立夏から始まるのは、光の夏でした。" },
  { ja: "夏至", key: "GESHI", file: "src/reading/geshi.ts", sheet: "GeshiSheet", art: "geshi-madogiwa", body: "離れているのは、朝の端。札幌の長い昼は、朝のほうへ延びています。" },
  { ja: "立秋", key: "RISSHU", file: "src/reading/risshu.ts", sheet: "RisshuSheet", art: "risshu-fuurin", body: "歌集の夏は、風で終わり、秋は、風で始まります。" },
  { ja: "秋分", key: "SHUBUN", file: "src/reading/shubun.ts", sheet: "ShubunSheet", art: "shubun-kage", body: "西へのびるあの道で、垣根の杭の影が、道をまっすぐ横切るとき。" },
  { ja: "立冬", key: "RITTOU", file: "src/reading/rittou.ts", sheet: "RittouSheet", art: "rittou-kotatsu", body: "春の名のつく月に、火を入れていました。" },
  { ja: "季節の空", key: "SORA", file: "src/reading/sora.ts", sheet: "SoraSheet", art: "sora-cumulus", entry: "季節の空", entryFile: "src/koyomi/ReadingShelf.tsx", body: "窓の形に切り取った空が、四枚あります。" },
  { ja: "共通ページ", key: "MONOSASHI", file: "src/reading/monosashi.ts", sheet: "MonosashiSheet", art: "monosashi-hashira", entry: "八つの話をつなぐページ", entryFile: "src/reading/ReadingGo.tsx", body: "公園に、時計の柱が立っています。" },
];

/** その話の印と目印。入口は節気の扉（SekkiLightPart）か、話に書いた entryFile。本文の目印が記事に無ければ null（文を直したら、ここも直す）。 */
export function storyOf({ ja, key, sheet, art, body, entry: words = `空の読みもの　${ja}` }, catalog, article, entry) {
  const m = catalog.match(new RegExp(`export const ${key}_PUBLISHED = (true|false);`));
  return {
    published: m ? m[1] === "true" : null,
    markers: {
      題: catalog.match(new RegExp(`export const ${key}_TITLE = "([^"]+)";`))?.[1] ?? null,
      本文: article.includes(`"${body}"`) ? body : null,
      入口の字: entry.match(new RegExp(`"(${words})"`))?.[1] ?? null,
      塊の名前: sheet,
      絵: art,
    },
  };
}

/** 暦の豆知識の 1 枚（節気の話ではない）。入口の字は EquinoxGo のはじめの値。 */
export function equinoxDaysOf(catalog, article, entry) {
  const m = catalog.match(/export const EQUINOX_DAYS_PUBLISHED = (true|false);/);
  return {
    published: m ? m[1] === "true" : null,
    markers: {
      題: catalog.match(/export const EQUINOX_DAYS_TITLE = "([^"]+)";/)?.[1] ?? null,
      本文: article.match(/"(瞬間が、日本の夜の 0 時のどちら側に来るか。[^"]*)"/)?.[1] ?? null,
      入口の字: entry.match(/lead = "([^"]+)"/)?.[1] ?? null,
      塊の名前: "EquinoxDaysSheet",
    },
  };
}

/** 字のままと、\u の書き方の両方で探す（build が字を書き換えても見落とさない）。 */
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
export function checkDist(dist, published, markers) {
  const out = [];
  if (published == null) return ["src/reading/catalog.ts の公開の印（…_PUBLISHED）が読めない（見張りの読み方を直す）"];
  for (const [k, v] of Object.entries(markers)) if (!v) out.push(`目印「${k}」が記事か札のファイルから読めない（見張りの読み方を直す）`);
  if (out.length) return out;
  const files = filesOf(dist).map((p) => ({ p, s: readFileSync(p, "utf8") }));
  if (files.length === 0) return [`${dist} にファイルが無い（先に vite build）`];
  for (const [k, v] of Object.entries(markers)) {
    const hit = files.filter((f) => forms(v).some((x) => f.s.includes(x) || f.p.includes(x)));
    if (!published && hit.length) out.push(`下書きの記事の${k}「${v}」が本番の build にある：${hit.map((f) => f.p).join(", ")}`);
    if (published && !hit.some((f) => f.p.split(/[\\/]/).includes("client"))) out.push(`公開の印なのに、記事の${k}「${v}」が client に無い（使う所の import.meta.env.DEV を外し忘れ）`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dist = process.argv[2] ?? "dist";
  const catalog = src("src/reading/catalog.ts");
  const stories = [
    ["冬至", { published: publishedOf(catalog), markers: markersOf(src("src/reading/toji.ts"), src("src/ui/todayAnswer/NearWords.tsx"), catalog) }],
    ...STORIES.map((x) => [x.ja, storyOf(x, catalog, src(x.file), src(x.entryFile ?? "src/koyomi/SekkiLightPart.tsx"))]),
    ["春分の日と秋分の日", equinoxDaysOf(catalog, src("src/reading/equinoxDays.ts"), src("src/reading/EquinoxGo.tsx"))],
  ];
  let bad = false;
  for (const [name, { published, markers }] of stories) {
    console.log(`空の読みもの ${name}：${published ? "公開" : "下書き"}（目印 ${Object.values(markers).filter(Boolean).length} 個を ${dist} で見た）`);
    for (const o of checkDist(dist, published, markers)) {
      console.error(`NG ${name}：${o}`);
      bad = true;
    }
  }
  if (bad) process.exit(1);
}
