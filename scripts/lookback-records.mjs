// 「その月として」の観測史上の順位（決まり：docs/lookback.md 2-2章）。気象庁の「観測史上1〜10位の値」の、月ごとの頁から。
// 頁は今の時点の表で、その日より後の日の値も入っている。後の日を外して、その日までの順位に数え直す。
// 頁に載るのがその日より遅れることもあるので、この月の日ごとの値も合わせて数える（同じ日は 1 回）。

/** 見る行。key は日の値の名前（scripts/lookback-material.mjs dayOf）。月の合計・平均の行は、後の日の分が混ざるので見ない。 */
const ROWS = [
  { row: "日最高気温の高い方から(℃)", key: "max", dir: "high", name: "最高気温の高い方", unit: "℃" },
  { row: "日最高気温の低い方から(℃)", key: "max", dir: "low", name: "最高気温の低い方", unit: "℃" },
  { row: "日最低気温の高い方から(℃)", key: "min", dir: "high", name: "最低気温の高い方", unit: "℃" },
  { row: "日最低気温の低い方から(℃)", key: "min", dir: "low", name: "最低気温の低い方", unit: "℃" },
  { row: "日降水量(mm)", key: "rain", dir: "high", name: "日降水量の多い方", unit: "mm" },
  { row: "日最大風速・風向(m/s)", key: "windMax", dir: "high", name: "最大風速の強い方", unit: "m/s" },
  { row: "日最大瞬間風速・風向(m/s)", key: "gust", dir: "high", name: "最大瞬間風速の強い方", unit: "m/s" },
];
const TOP = 10;

export const recordsUrl = (blockNo, prec, month) => `https://www.data.jma.go.jp/stats/etrn/view/rank_s.php?prec_no=${prec}&block_no=${blockNo}&year=&month=${month}&day=&view=`;

/** 頁の表：行の名前 → { list: [{ date, v }], since: "1886-12" }。読めないマスが 1 つでもある行は入れない（順位がずれるため）。 */
export function parseRecords(html) {
  const out = new Map();
  for (const [, tr] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr.matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => c[1].replace(/<br[^>]*>/gi, " ").replace(/<[^>]*>|&nbsp;/g, "").trim());
    const row = ROWS.find((r) => r.row === cells[0]?.replace(/\s/g, ""));
    if (!row) continue;
    const list = cells.slice(1, 1 + TOP).map((c) => {
      const m = c.replace(/\s/g, "").match(/^(-?\d+(?:\.\d+)?)\)?(?:静穏|[東西南北]{1,3})?\((\d{4})\/(\d{1,2})\/(\d{1,2})\)$/);
      return m && { date: `${m[2]}-${m[3].padStart(2, "0")}-${m[4].padStart(2, "0")}`, v: +m[1] };
    });
    const since = cells.slice(1 + TOP).join(" ").match(/(\d{4})\/(\d{1,2})/);
    if (list.length === TOP && list.every(Boolean) && since) out.set(row.row, { list, since: `${since[1]}-${since[2].padStart(2, "0")}` });
  }
  return out;
}

/**
 * その日の値の、その月としての順位（その日まで）。10 位までに入った物だけ rank を持つ。
 * same：同じ値の前の日。prev：この日を除いた、いちばんの値と日。
 * unread：頁から読めなかった行の名前。unsure：後の日が表に入って、その日の時点の 10 位の境目が見えない行の名前（下の方の順位かもしれない）。
 */
export function recordsOf(html, day, days) {
  const table = parseRecords(html);
  const month = +day.date.slice(5, 7);
  const items = [];
  const unread = [];
  const unsure = [];
  for (const r of ROWS) {
    const v = day[r.key];
    if (v == null || (r.key === "rain" && v === 0)) continue;
    const t = table.get(r.row);
    if (!t || t.list.some((x) => +x.date.slice(5, 7) !== month)) {
      unread.push(r.name);
      continue;
    }
    const shown = t.list.find((x) => x.date === day.date);
    if (shown && shown.v !== v) {
      unread.push(`${r.name}（頁の値 ${shown.v} と日の値 ${v} が違う）`);
      continue;
    }
    const past = new Map(days.filter((d) => d.date.slice(0, 7) === day.date.slice(0, 7) && d[r.key] != null).map((d) => [d.date, d[r.key]]));
    for (const x of t.list) past.set(x.date, x.v);
    const before = [...past].filter(([d]) => d < day.date).map(([date, x]) => ({ date, v: x }));
    const better = (a, b) => (r.dir === "high" ? a > b : a < b);
    // 後の日が表に入っていると、押し出された前の日が表に無い。表のいちばん下より下（同じ値も）の順位は分からない
    const edge = t.list.at(-1).v;
    const rank = 1 + before.filter((x) => better(x.v, v)).length;
    if (rank > TOP) continue;
    if (!better(v, edge) && !shown) {
      if (t.list.some((x) => x.date > day.date)) unsure.push(r.name);
      continue;
    }
    const top = before.reduce((a, x) => (better(x.v, a) ? x.v : a), before[0].v);
    items.push({ key: r.key, dir: r.dir, name: r.name, unit: r.unit, v, rank, since: t.since, same: before.filter((x) => x.v === v).map((x) => x.date).sort().reverse(), prev: { v: top, dates: before.filter((x) => x.v === top).map((x) => x.date).sort().reverse() } });
  }
  return { month, items, unsure, unread };
}

const ymd = (d) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8)}日`;
/** .txt の行。 */
export function recordsText(records) {
  if (!records) return "その月としての観測史上の順位：取れていない（記録かどうかは言わない）";
  const { month, items, unsure, unread } = records;
  const head = `${month}月としての観測史上の順位（高知の観測所、気象庁。その日までで数え、10位までに入った物だけ。一年を通した順位ではない）：`;
  const said = items.map((x) => {
    const tie = x.same.length ? `${x.rank}位に並ぶ（同じ値は ${x.same.map(ymd).join("・")}）` : `${x.rank}位`;
    const prev = x.rank === 1 && !x.same.length ? `。それまでの1位は ${x.prev.v.toFixed(1)}${x.unit}（${x.prev.dates.map(ymd).join("・")}）` : "";
    return `${x.name} ${x.v.toFixed(1)}${x.unit}＝${tie}${prev}。${+x.since.slice(0, 4)}年からの記録`;
  });
  return head + (said.length ? said.join("／") : "無い") + (unsure.length ? `。分からない物（後の日が表に入っていて、下の方の順位が見えない）：${unsure.join("・")}` : "") + (unread.length ? `。確かめられなかった物：${unread.join("・")}` : "");
}
