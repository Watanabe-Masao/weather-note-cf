// 振り返りの材料：出たときだけの物（警報・注意報と竜巻注意情報、警報の見通し、台風の発表）が、その日に高知に出ていたかを、倉庫の控えの電文から調べる。
// 「出たときだけ」の物を書き手まかせにすると、持っているのに見ないまま「無い」と書く（2026-12-27 渡辺さん「この見てない問題続いてますね」）。
// どの物を調べるかは、見るべき物のリスト（shared/watchList.ts の check）が正本。ここは電文を読んで、出ていた物の名前と時刻を返すだけ。
const JST = 9 * 3600_000;
export const dayAdd = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 高知市の注意報は、出たまま何日も続く。その日の0時の状態を決めるために、前の電文をさかのぼる日数。 */
export const BACK_DAYS = 20;
/** 高知県中部（早期注意情報の区域）と、高知県（その先の日の分）。 */
const OUTLOOK_AREAS = ["390010", "390000"];
/** 台風の中心がここまで近づいた日は、記事に関わる（アプリの台風の札 typhoonConcerns と同じ距離）。 */
export const TYPHOON_KM = 1000;

const tag = (s, name) => new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)</${name}>`).exec(s)?.[1]?.trim() ?? null;
const blocks = (s, name) => [...s.matchAll(new RegExp(`<${name}(?:\\s([^>]*))?>([\\s\\S]*?)</${name}>`, "g"))].map((m) => ({ attrs: m[1] ?? "", body: m[2] }));
/** 電文の中の時刻を、日本時間の「2026-12-06T09:42」に。 */
const jst = (iso) => (iso ? new Date(Date.parse(iso) + JST).toISOString().slice(0, 16) : null);
const kindOf = (key) => key.match(/_(V[A-Z]{3}\d\d)_/)?.[1] ?? null;
/** 倉庫の控えの中の電文を、種類・発表の時刻つきで、発表の順に。 */
export function telegramsOf(files) {
  return [...files]
    .map(([key, body]) => ({ key, kind: kindOf(key) }))
    .filter((x) => x.kind)
    .map((x) => {
      const xml = files.get(x.key).toString("utf8");
      const head = xml.slice(0, xml.indexOf("<Body") + 1 || xml.length).replace(/<Control>[\s\S]*?<\/Control>/, "");
      return { ...x, xml, at: jst(tag(head, "ReportDateTime")), title: tag(head, "Title"), info: tag(head, "InfoType"), until: jst(tag(head, "ValidDateTime")) };
    })
    .filter((x) => x.at)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.key < b.key ? -1 : 1));
}

/** VPWW53 は、発表のたびにその時点の全部の種類がそろう。高知市に出ている物の名前（警報・注意報が無ければ空、高知市の欄が無ければ null）。 */
const activeOf = (xml, p) => p.readWarning(xml).city?.filter((c) => c.name && c.status !== "解除" && !/はなし$/.test(c.status)).map((c) => c.name) ?? null;
/** その日の0時に高知市に何が出ていたかを決められる電文があるか。 */
export const hasStart = (files, date, p) => telegramsOf(files).some((t) => t.kind === "VPWW53" && t.at < `${date}T00:00` && activeOf(t.xml, p));

const TORNADO = /<Warning type="竜巻注意情報（市町村等）">([\s\S]*?)<\/Warning>/;
const inTornado = (xml, city) => blocks(TORNADO.exec(xml)?.[1] ?? "", "Item").some((i) => i.body.includes(`<Code>${city}</Code>`) && tag(i.body, "Status") === "発表");

/**
 * その日に高知市に出ていた警報・注意報と竜巻注意情報。files はその日と、0時の状態を決めるのに要るだけ前の日の控え。
 *   list … { name, from, to }。from が null は前の日から、to が null は日の終わりも続いていた（時刻は "09:42"）
 *   start … 0時の状態が分かったか。分からなければ、前の日から続いていた物を落としているかもしれない
 *   around … 高知市は外れた竜巻注意情報の、発表の時刻／other … 読み方の無い電文の題（黙って捨てない）
 */
export function warningsOf(files, date, p) {
  const all = telegramsOf(files);
  const [open, close] = [`${date}T00:00`, `${dayAdd(date, 1)}T00:00`];
  const mine = all.filter((t) => t.at >= open && t.at < close);
  const list = [];
  const clock = (t) => (t == null || t < open ? null : t.slice(11));

  const cancelled = mine.filter((t) => t.info === "取消");
  const states = all.filter((t) => t.kind === "VPWW53" && t.info !== "取消" && t.at < close).map((t) => ({ at: t.at, names: activeOf(t.xml, p) })).filter((s) => s.names);
  const on = new Map(); // 種類 → 始まり
  for (const s of states) {
    for (const [name, from] of on) if (!s.names.includes(name)) { if (s.at >= open) list.push({ name, from: clock(from), to: clock(s.at) }); on.delete(name); }
    for (const name of s.names) if (!on.has(name)) on.set(name, s.at);
  }
  for (const [name, from] of on) list.push({ name, from: clock(from), to: null });

  // 竜巻注意情報：発表のたびに対象の市町村が変わる。次の発表で外れたときか、有効な時刻が過ぎたときに終わる。VPHW50 と 51 は同じ中身
  const seen = new Set();
  const tornado = all.filter((t) => /^VPHW5[01]$/.test(t.kind) && t.info !== "取消" && t.at < close && !seen.has(t.at) && seen.add(t.at)).map((t) => ({ ...t, city: inTornado(t.xml, p.KOCHI_CITY) }));
  let now = null;
  const end = (to) => { if (to > open) list.push({ name: "竜巻注意情報", from: clock(now.from), to: to >= close ? null : clock(to) }); now = null; };
  for (const t of tornado) {
    if (now && now.until < t.at) end(now.until);
    if (t.city) now = { from: now?.from ?? t.at, until: t.until ?? close };
    else if (now) end(t.at);
  }
  if (now) end(now.until);

  // 新しい形（Ｒ０６、VPWW55〜61）は VPWW53 と同じ中身で、いっしょに出る。VPWW53 が出なくなったら、ここで分かる
  const old = mine.some((t) => t.kind === "VPWW53");
  const unread = mine.filter((t) => /^(VPWW|VPOA|VPBS|VXKO|VXSU)/.test(t.kind) && t.kind !== "VPWW53" && !(old && /^VPWW/.test(t.kind)));
  return {
    list: list.sort((a, b) => ((a.from ?? "") < (b.from ?? "") ? -1 : (a.from ?? "") > (b.from ?? "") ? 1 : 0)),
    start: states.some((s) => s.at < open),
    around: tornado.filter((t) => t.at >= open && !t.city).map((t) => clock(t.at)),
    other: [...new Set([...unread.map((t) => t.title ?? t.kind), ...cancelled.map((t) => `${t.title ?? t.kind}の取り消し`)])],
  };
}

/**
 * 警報の見通し（早期注意情報：VPFD61 と、その先の日の VPFW60）で、高知県中部に「高」か「中」が付いた物。前の日の夕方からその日の終わりまでの発表。
 * day … この日にかかる期間の物／ahead … この日より先の期間の物。count は読んだ電文の数（0 なら、読めていない）。
 */
export function outlookOf(files, date) {
  const [open, close] = [`${date}T00:00`, `${dayAdd(date, 1)}T00:00`];
  const mine = telegramsOf(files).filter((t) => /^(VPFD61|VPFW60)$/.test(t.kind) && t.info !== "取消" && t.at >= `${dayAdd(date, -1)}T16:00` && t.at < close);
  const found = mine.flatMap((t) =>
    blocks(t.xml, "TimeSeriesInfo").flatMap(({ body }) => {
      const times = new Map([...body.matchAll(/<TimeDefine timeId="(\d+)">([\s\S]*?)<\/TimeDefine>/g)].map((m) => [m[1], jst(tag(m[2], "DateTime"))]));
      return blocks(body, "Item")
        .filter((i) => OUTLOOK_AREAS.includes(blocks(i.body, "Area").map((a) => tag(a.body, "Code"))[0]))
        .flatMap((i) => [...i.body.matchAll(/<jmx_eb:PossibilityRankOfWarning ([^>]*[^/])>([^<]+)</g)].map((m) => ({ issued: t.at, at: times.get(/refID="(\d+)"/.exec(m[1])?.[1]) ?? null, type: /type="([^"]*)"/.exec(m[1])?.[1] ?? "", rank: m[2].trim() })));
    }),
  );
  const uniq = (xs) => [...new Map(xs.map((x) => [`${x.type} ${x.rank} ${x.at}`, x])).values()];
  return { count: mine.length, day: uniq(found.filter((x) => !x.at || (x.at >= open && x.at < close))), ahead: uniq(found.filter((x) => x.at >= close)) };
}

/** その日に発表のあった台風ごとに、中心が高知にいちばん近づいた距離（解析の位置だけ。予想の位置は使わない）。 */
export function typhoonsOf(files, date, p, at) {
  const by = new Map();
  for (const t of telegramsOf(files).filter((x) => x.at.startsWith(date))) {
    const x = p.parseTyphoonXml(t.xml, t.kind);
    for (const c of x.times) {
      if (c.hours !== 0 || c.lat == null || c.lon == null || !jst(c.validAt).startsWith(date)) continue;
      const km = Math.round(p.distanceBearing(at.lat, at.lon, c.lat, c.lon).km);
      const name = x.number ? `台風${+x.number.slice(2)}号` : "台風（番号なし）";
      if (!(by.get(name)?.km <= km)) by.set(name, { name, km, at: jst(c.validAt).slice(11), pressure: c.pressure });
    }
  }
  return [...by.values()].sort((a, b) => a.km - b.km);
}

/** 記事が見なければならない物の名前（id ごと）。空なら「調べて、出ていなかった」。 */
export const outNames = {
  warning: (w) => [...new Set([...w.list.map((x) => x.name), ...w.other])],
  outlook: (o) => (o.day.length ? ["警報級の可能性"] : []),
  typhoon: (ts) => ts.filter((t) => t.km <= TYPHOON_KM).map((t) => t.name),
};

const span = (x) => (x.from || x.to ? `${x.from ?? "前の日から"}${x.from ? "から" : ""}${x.to ? `${x.from ? "" : "、"}${x.to}まで` : "、日の終わりも続く"}` : "前の日から、日の終わりも続く");
/** .txt の行。「警報 …：」で始まる行の数は、警報や注意報のことを書いた段落でだけ使える（lookback-check-lib.mjs）。 */
export function warningText({ warnings: w, outlook: o, typhoons: ts }) {
  const ranks = (xs) => xs.map((x) => `${x.type}「${x.rank}」（${x.at ? `${+x.at.slice(8, 10)}日${+x.at.slice(11, 13)}時から` : "期間なし"}）`).join("、");
  return [
    ...(w ? [`警報 高知市に出ていた警報・注意報：${w.list.length ? w.list.map((x) => `${x.name}（${span(x)}）`).join("／") : "調べた。1つも出ていない"}${w.start ? "" : "。0時の状態が分からないので、前の日から続いていた物は落ちているかもしれない"}`] : []),
    ...(w?.around.length ? [`警報 竜巻注意情報（県内のほかの所だけで、高知市は対象の外）：${w.around.join("・")} の発表`] : []),
    ...(w?.other.length ? [`警報 読み方の無い発表（倉庫の原本を見る）：${w.other.join("・")}`] : []),
    ...(o ? [`警報 見通し（早期注意情報、高知県中部の警報級の可能性）：${o.day.length ? ranks(o.day) : "調べた。この日に「高」「中」は無い"}${o.ahead.length ? `。先の日：${ranks(o.ahead)}` : ""}`] : []),
    ...(ts ? [`警報 台風の発表：${ts.length ? ts.map((t) => `${t.name}（高知にいちばん近い位置で約${t.km}km、${t.at}${t.pressure ? `、${t.pressure}hPa` : ""}）`).join("／") : "調べた。台風は無い"}`] : []),
  ];
}
