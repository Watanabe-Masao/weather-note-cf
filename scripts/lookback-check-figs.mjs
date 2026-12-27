// きのうの振り返りの記事（form 2）の図と表の値を、材料の JSON と「時刻・日・項目」まで合わせて照らす（docs/lookback.md 2-2 章「図と表の値」）。
// 数が材料のどこかにあるだけでは、5時と6時の気温の入れ替えや、最高と最低の取り違えを見つけられない（2026-12-27 外部レビュー R1）。
// 読める形だけを照らし、違えば「落ち」。読めない値（10 分ごとの観測、ほかの日の表など）は落とさず、数を返す（1 記事 1 行の印にする）。

const ITEMS = { 気温: "temp", 湿度: "humidity", 露点: "dew", 風速: "wind", 風向: "direction", 風: "windBoth", 日照: "sun", 日射: "radiation", 天気: "weather", 天気の記録: "weather", 雨: "rain", 雨量: "rain" };
/** 項目の単位。列の名前や値に別の単位が書いてあれば落とす（「気温(%)」は、数が合っていても読む人には誤り）。 */
const UNITS = { temp: "℃", dew: "℃", humidity: "%", wind: "m/s", radiation: "W/㎡", rain: "mm", sun: "時間" };
const unitsIn = (t) => String(t).replace(/％/g, "%").match(/℃|m\/s|%|hPa|W\/㎡|mm/g) ?? [];
const near = (a, b) => Math.abs(a - b) < 0.051;
const num = (v) => typeof v === "number" && Number.isFinite(v);
const numIn = (t) => { const m = String(t).replace(/−/g, "-").match(/-?\d+(?:\.\d+)?/); return m ? Number(m[0]) : null; };
/** 天気の呼び名をそろえる（材料は「曇」、記事は「くもり」）。 */
const sky = (t) => String(t).trim().replace(/^曇り?$/, "くもり").replace(/^晴$/, "晴れ");
/** 列の名前から、かっこの断りと単位を外す（「日照（その時刻までの1時間）」「露点℃」）。 */
const bare = (t) => String(t).replace(/[（(][^）)]*[）)]/g, "").replace(/℃|m\/s|%|hPa|W\/㎡|mm/g, "").trim();
const isoOf = (text, date) => {
  const m = String(text).match(/(\d+)月(\d+)日/);
  if (!m) return null;
  const y = Number(date.slice(0, 4)) - (Number(m[1]) > Number(date.slice(5, 7)) ? 1 : 0);
  return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
};
const dayBefore = (date) => new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10);

/** 図と表の値を照らす。{ fail: [{ where, msg }], unread: 照らせなかった値の数 } */
export function checkFigs(a, data) {
  const fail = [];
  let unread = 0;
  const F = (where, msg) => fail.push({ where, msg });
  const hoursOf = (iso) => (iso === null || iso === a.date ? data.hours : iso === dayBefore(a.date) ? data.prevHours : null);
  const dayOf = (iso) => (iso === null || iso === a.date ? data.day : (data.days ?? []).find((d) => d.date === iso));
  const same = (where, what, said, got) => {
    if (!num(got) || said === null) unread++;
    else if (!near(said, got)) F(where, `${what}は ${said}（材料は ${got}）`);
  };

  const fig = a.find?.fig;
  if (fig?.kind === "table" && Array.isArray(fig.cols) && Array.isArray(fig.rows)) table(fig);
  if (fig?.kind === "points") for (const p of fig.items ?? []) points(p, fig.unit);
  if (fig?.kind === "split") split(fig);
  position(a.posFig);
  return { fail, unread };

  function table({ cols, rows }) {
    const byHour = String(cols[0]).trim() === "時刻";
    for (const r of rows) {
      const hour = byHour ? Number(String(r[0]).match(/^(\d+)時$/)?.[1] ?? 0) : 0;
      for (let i = 1; i < cols.length; i++) {
        const col = bare(cols[i]), what = `${r[0]}の${col}`;
        if (hour < 1 || hour > 24) { unread++; continue; }
        // 周りの地点の気温の列（「宿毛(℃)」）
        const place = /℃/.test(cols[i]) ? (col === data.name ? data.hours : (data.neighbors ?? []).find((n) => n.name === col)) : null;
        if (place) { same("find.fig", what, numIn(r[i]), place.temp?.[hour - 1]); continue; }
        // 「11月21日の露点」「この日の日射」
        const head = col.match(/^(?:(\d+月\d+日)|この日)の/);
        const h = hoursOf(head?.[1] ? isoOf(head[1], a.date) : null);
        const names = col.slice(head?.[0].length ?? 0).split("/"), cells = names.length > 1 ? String(r[i]).split("/") : [r[i]];
        if (!h || cells.length !== names.length || !names.every((n) => ITEMS[n])) { unread++; continue; }
        if (names.length === 1) unit(what, ITEMS[names[0]], cols[i]);
        names.forEach((n, k) => cell(what, ITEMS[n], String(cells[k]), h, hour - 1));
      }
    }
  }
  function unit(what, item, text) {
    const want = UNITS[item === "windBoth" ? "wind" : item];
    const odd = want && unitsIn(text).find((u) => u !== want);
    if (odd) F("find.fig", `${what}の単位が「${odd}」（この項目は ${want}）`);
  }
  function cell(what, item, text, h, i) {
    if (item === "windBoth") {
      const m = text.match(/^([東西南北]+)\s*(\d+(?:\.\d+)?)/);
      if (!m) { unread++; return; }
      cell(what, "direction", m[1], h, i);
      cell(what, "wind", m[2], h, i);
      return;
    }
    const got = h[item]?.[i];
    if (item === "direction" || item === "weather") {
      if (typeof got !== "string") unread++;
      else if (sky(text) !== sky(got)) F("find.fig", `${what}は「${text}」（材料は「${sky(got)}」）`);
      return;
    }
    // 0.5mm に届かない雨は、材料では 0 と印（rainMark）。言葉で書いた雨は、印で見る。
    if (item === "rain" && /未満|降らず|なし/.test(text)) {
      const mark = h.rainMark?.[i], want = /未満/.test(text) ? "trace" : "none";
      if (typeof mark !== "string") unread++;
      else if (mark !== want) F("find.fig", `${what}は「${text}」（材料は ${mark === "trace" ? "0.5mm未満の雨" : mark === "none" ? "雨の記録なし" : `${got}mm`}）`);
      return;
    }
    unit(what, item, text);
    same("find.fig", what, numIn(text), got);
  }
  function points(p, unit) {
    const iso = isoOf(p.label, a.date), d = dayOf(iso), h = hoursOf(iso);
    const name = Object.keys(ITEMS).find((k) => num(data.hours?.[ITEMS[k]]?.[0]) && p.label.startsWith(k));
    const item = name ? ITEMS[name] : unit === "℃" && iso ? "temp" : null;
    const key = /最高/.test(p.label) ? "max" : /最低/.test(p.label) ? "min" : null;
    for (const [label, v] of [[p.fromLabel, p.from], [p.toLabel, p.to]]) {
      const hour = Number(String(label).match(/^(\d+)時$/)?.[1] ?? 0), what = `${p.label}の「${label}」`;
      let got;
      if (hour >= 1 && hour <= 24) got = item ? h?.[item]?.[hour - 1] : undefined;
      else if (unit !== "℃") got = undefined;
      else if (label === "最高" || label === "最低") got = d?.[label === "最高" ? "max" : "min"];
      else if (label === "この日" && key) got = data.day?.[key];
      else if (/^それまでの\d+月の記録$/.test(label) && key && /高い方|低い方/.test(p.label)) got = data.records?.items?.find((x) => x.key === key && x.dir === (/高い方/.test(p.label) ? "high" : "low"))?.prev?.v;
      same("find.fig", what, v, got);
    }
  }
  function split({ parts, unit }) {
    const spans = (parts ?? []).map((p) => {
      const t = String(p.label), from = t.match(/(\d+)時から(?:\d+月\d+日)?(\d+)時/), to = t.match(/^(\d+)時まで/);
      return from ? [Number(from[1]), Number(from[2])] : to ? [0, Number(to[1])] : null;
    });
    // 名前から時刻が読めなくても、長さが 24 時間そろっていれば、0 時から順に並んだ物として読む
    if (spans.every((s) => s === null) && (parts ?? []).reduce((n, p) => n + (p.hours ?? 0), 0) === 24) parts.reduce((from, p, i) => { spans[i] = [from, from + p.hours]; return from + p.hours; }, 0);
    (parts ?? []).forEach((p, i) => {
      const s = spans[i], where = `find.fig.parts[${i}]`;
      if (!s) { unread++; return; }
      const long = (s[1] - s[0] + 24) % 24 || 24;
      if (p.hours != null && p.hours !== long) F(where, `「${p.label}」の長さは ${long} 時間（書いてあるのは ${p.hours} 時間）`);
      const rain = data.hours?.rain;
      if (unit !== "mm" || isoOf(p.label, a.date) || s[1] <= s[0] || !Array.isArray(rain)) { unread++; return; }
      const part = rain.slice(s[0], s[1]);
      // 欠けた時刻を 0mm とは読まない
      if (!part.every(num)) { unread++; return; }
      const got = Math.round(part.reduce((x, y) => x + y, 0) * 10) / 10;
      if (!near(got, p.v)) F(where, `「${p.label}」の雨は ${got}mm（書いてあるのは ${p.v}mm）`);
    });
  }
  function position(pf) {
    const g = pf?.graph;
    if (!g) return;
    if (g.kind === "rank" && Array.isArray(g.vals) && num(g.v)) {
      const more = g.vals.filter((v) => v > g.v).length, ties = g.vals.filter((v) => v === g.v).length;
      if (g.vals.some((v, i) => i > 0 && v > g.vals[i - 1])) F("posFig.graph", "順位の図の値が、多い順に並んでいない");
      if (!(g.at >= more && g.at <= more + ties)) F("posFig.graph", `この日は多い方から ${more + 1} 番目（図の置き場所は ${g.at + 1} 番目）`);
      const wet = g.unit === "mm" ? data.facts?.find((f) => f.type === "rainRangeOf" && f.ok)?.claim.rank?.days : null;
      if (g.unit === "mm") same("posFig.graph", "この日の雨", g.v, data.day?.rain);
      if (Array.isArray(wet) && /前後30日/.test(pf.cap ?? "")) {
        const want = wet.map((x) => x[1]).sort((x, y) => y - x);
        if (want.length !== g.vals.length || want.some((v, i) => !near(v, g.vals[i]))) F("posFig.graph", `比べる日の値が、材料の ${want.length} 日と合わない`);
      } else unread += g.vals.length;
    }
    if (g.kind === "ruler" && num(g.v)) {
      const cap = String(pf.cap ?? ""), d = data.day ?? {};
      // 書く役が日を選んで数えた帯（counted）は、材料の型の帯とは別の物。レビュー役が数え直す。
      const spread = /寒暖差/.test(cap) ? "range" : /露点/.test(cap) ? "dew" : /日照/.test(cap) ? "sun" : null;
      const claim = data.facts?.find((f) => f.type === "seasonSpreadOf" && f.ok && f.claim.item === spread)?.claim;
      if (pf.counted) unread += 1 + (g.band?.length ?? 0);
      else if (spread) {
        same("posFig.graph", "この日の値", g.v, claim?.v);
        (g.band ?? []).forEach((v, i) => same("posFig.graph", `帯の${i ? "上" : "下"}の端`, v, claim?.place?.middle?.[i]));
      } else {
        const key = /最高/.test(cap) ? "max" : /最低/.test(cap) ? "min" : null;
        const usual = data.facts?.find((f) => f.type === "usualOf" && f.ok && f.claim.scale?.key === key)?.claim.scale.usual;
        same("posFig.graph", "この日の値", g.v, d[key]);
        (g.band ?? []).forEach((v, i) => same("posFig.graph", `帯の${i ? "上" : "下"}の端`, v, usual?.[i]));
      }
    }
    // 日ごとの線の最高・最低は checkArticle2 が見る。ここは日照と雨。
    if (g.kind === "series" && Array.isArray(g.s) && !/最高|最低/.test(pf.cap ?? "")) {
      const key = /日照/.test(pf.cap ?? "") ? "sun" : /雨/.test(pf.cap ?? "") ? "rain" : null;
      for (const p of g.s) {
        const m = String(p.d).match(/^(\d+)\/(\d+)$/);
        same("posFig.graph", p.d, p.v, key && m ? dayOf(isoOf(`${m[1]}月${m[2]}日`, a.date))?.[key] : undefined);
      }
    }
  }
}
