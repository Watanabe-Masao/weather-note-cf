// きのうの振り返り：記事の置き場の形（記事の JSON と、材料の .json）を、アプリの画面に出す形（shared/lookback.ts の
// LookbackArticle）へ変える。文は 1 字も変えない（置き場の文を、決まった場所へ移すだけ）。
// 対応：題＝k.title、題の下の数＝k.pair、題のあとの一文＝k.line、入口の札の一文＝yo.lead、
//       一日を追う節＝s（表 tbl も移す）、予報との関係＝yo、仮説の段＝sou、あとから足した一行＝end、
//       一日の空と気温の図＝材料の毎時（天気の欄・気温・雨量、1 時から 24 時）、
//       図の段＝日照（いつも）と、記事の rows が選んだ物（露点・湿度・風・気圧）を、材料の毎時から。

/** 気象庁の時別値の「天気」の欄を、画面の 5 つにまとめる。読めない言葉・記録の無い時刻は null。 */
export function skyOf(word) {
  if (typeof word !== "string" || word === "") return null;
  if (/雷/.test(word)) return "thunder";
  if (/雪|みぞれ|あられ|ひょう/.test(word)) return "snow";
  if (/雨/.test(word)) return "rain";
  if (/曇|霧|煙|砂/.test(word)) return "cloud";
  if (/晴/.test(word)) return "clear";
  return null;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const table = (t) => ({ h: t.h, cols: t.cols, rows: t.rows, ...(typeof t.note === "string" && t.note ? { note: t.note } : {}) });
const sections = (list) => (Array.isArray(list) ? list.map((s) => ({ h: s.h, p: s.p, ...(s.tbl && typeof s.tbl === "object" ? { table: table(s.tbl) } : {}) })) : []);
const is24 = (a) => Array.isArray(a) && a.length === 24;
/** 記事の rows の名前と、材料の毎時の名前。 */
const ROW_SOURCE = { dew: "dew", hum: "humidity", wind: "wind", pres: "pressure" };

/** 図の段：日照をいつも先に、そのあとに記事が選んだ段。材料に無い段は作らない。 */
export function rowsOf(article, hours) {
  const out = [];
  if (is24(hours.sun) && hours.sun.some((v) => num(v) !== null)) out.push({ key: "sun", v: hours.sun.map(num) });
  for (const key of Array.isArray(article.rows) ? article.rows : []) {
    const src = ROW_SOURCE[key];
    if (!src || !is24(hours[src]) || out.some((r) => r.key === key)) continue;
    const row = { key, v: hours[src].map(num) };
    if (key === "wind" && is24(hours.direction)) row.dir = hours.direction.map((d) => (typeof d === "string" && d && d.length <= 4 ? d : null));
    out.push(row);
  }
  return out;
}

/**
 * 記事と材料から、画面に出す形を作る。足りない物があれば、わけを返す（作らない）。
 * 形そのものの確かめ（字数・個数）は、アプリの側の shared/lookback.ts がもう一度する。
 */
export function wireOf(article, material) {
  const no = (why) => ({ ok: false, why });
  if (!article || typeof article !== "object") return no("記事が読めません");
  if (!material || typeof material !== "object") return no("材料の .json が読めません");
  if (article.date !== material.date) return no(`記事（${article.date}）と材料（${material.date}）の日付が違います`);
  const k = article.k;
  if (!k || !Array.isArray(k.title) || !Array.isArray(k.pair) || typeof k.line !== "string") return no("最初の画面（k の title・pair・line）がありません");
  const h = material.hours;
  if (!h || ![h.weather, h.temp, h.rain].every((a) => Array.isArray(a) && a.length === 24)) return no("材料に、毎時の天気の欄・気温・雨量（24 個ずつ）がありません");
  const yo = article.yo && typeof article.yo.lead === "string" ? article.yo : null;
  const wire = {
    form: 1,
    title: k.title,
    pair: k.pair,
    line: k.line,
    ...(yo ? { entry: yo.lead } : {}),
    sections: sections(article.s),
    ...(yo ? { forecast: { lead: yo.lead, sections: sections(yo.s) } } : {}),
    ...(Array.isArray(article.sou) && article.sou.length ? { thinking: article.sou } : {}),
    ...(typeof article.end === "string" && article.end ? { after: article.end } : {}),
    day: { sky: h.weather.map(skyOf), temp: h.temp.map(num), rain: h.rain.map((v) => (num(v) !== null && v >= 0 ? v : null)), rows: rowsOf(article, h) },
  };
  return { ok: true, station: article.station, date: article.date, wire };
}

/** 状態の台帳（ledger/status.csv：date,state,…）から、その状態の日付を取り出す。 */
export function daysInState(csv, state) {
  const days = [];
  for (const line of String(csv).split(/\r?\n/).slice(1)) {
    const [date, st] = line.split(",");
    if (/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") && st === state) days.push(date);
  }
  return days;
}
