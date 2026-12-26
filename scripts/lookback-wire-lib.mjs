// きのうの振り返り：記事の置き場の形（記事の JSON と、材料の .json）を、アプリの画面に出す形（shared/lookback.ts の
// LookbackArticle、form 2）へ変える。文は 1 字も変えない（置き場の文を、決まった場所へ移すだけ）。
// 書く役が書いた物：title・lead・pos・find・flow・yo.p・sou・memo・end。
// 材料から移す物（書く役は書かない）：4 つの数（day）、一日の空の図（hours の天気の欄・気温・雨・日射量）、
// 前の日の予報（forecast の文・最高最低・3 時間ごと）と同じ時間帯の記録（sameSpan）、見た記録の一覧（data）。
// 役の返し（runs）から移す物：この記事を作った AI のモデルの名前（write・review・read の model）。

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
const is24 = (a) => Array.isArray(a) && a.length === 24;
const text = (v) => (typeof v === "string" && v ? v : undefined);
/** 発表の文は全角の空きで区切られている。画面では半角の空き 1 つにする（言葉は変えない）。 */
const spaced = (s) => String(s).replace(/[\s\u3000]+/g, " ").trim();

/** 前の日の予報の段。予報の文か、書く役の文が無ければ作らない。 */
function forecastOf(article, material) {
  const f = material.forecast, p = text(article.yo?.p);
  if (!f || typeof f.weather !== "string" || !f.weather || !p) return undefined;
  // 発表の日時（"2026-12-12T17:00+09:00"）を「12月12日17時」に。読めなければ、予報の段を作らない。
  const at = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):/.exec(String(f.issuedAt ?? ""));
  if (!at) return undefined;
  const th = f.threeHourly ?? {};
  const wind = new Map((Array.isArray(th.windDir) ? th.windDir : []).map((w) => [w.hour, w.v]));
  const three = (Array.isArray(th.weather) ? th.weather : [])
    .filter((w) => Number.isInteger(w.hour) && typeof w.v === "string")
    .map((w) => ({ h: w.hour, sky: w.v, wind: typeof wind.get(w.hour) === "string" ? wind.get(w.hour) : "" }));
  const same = material.sameSpan ?? {};
  return { issued: `${+at[1]}月${+at[2]}日${+at[3]}時`, text: spaced(f.weather), p, max: num(f.max), min: num(f.min), sameMax: num(same.max9to18), sameMin: num(same.min0to9), three };
}

/** 人か AI が絵を見て書いた行（材料の .txt）があれば、その絵は「使った」。 */
const NOTE = { chart: /^天気図（/m, radar: /^雨雲（/m };
export const withNotes = (data, notes) => data.map((d) => (NOTE[d.id]?.test(notes) ? { id: d.id, name: d.name, words: d.words, state: "used" } : d));
/**
 * 「この記事で見たデータ」：材料の data の欄を、状態ごとの id に。毎日かならず見る物（when の無い物）を見ていなければ、わけを返す
 * （手元にある物を見ないまま記事を出さない。docs/lookback.md 6章）。取りに行って取れなかった物（why がある）は、そう出す。
 */
export function dataOfWire(data, notes) {
  const rows = withNotes(data, notes);
  const left = rows.filter((d) => d.state === "unseen" && !d.when && !d.why);
  if (left.length) return { ok: false, why: `手元にあるのに見ていない物があります：${left.map((d) => d.name).join("・")}` };
  const ids = (f) => rows.filter(f).map((d) => d.id);
  const failed = (d) => (d.state === "unseen" || d.state === "fetch") && !!d.why;
  return { ok: true, data: { used: ids((d) => d.state === "used"), unused: ids((d) => (d.state === "unseen" || d.state === "fetch") && !d.why), failed: ids(failed), none: ids((d) => d.state === "none") } };
}

/**
 * 記事と材料（と、あれば役の返し）から、画面に出す形を作る。足りない物があれば、わけを返す（作らない）。
 * 形そのものの確かめ（字数・個数）は、アプリの側の shared/lookback.ts がもう一度する。
 */
export function wireOf(article, material, notes = "", run = null) {
  const no = (why) => ({ ok: false, why });
  if (!article || typeof article !== "object") return no("記事が読めません");
  if (!material || typeof material !== "object") return no("材料の .json が読めません");
  if (article.form !== 2) return no("記事の form が 2 ではありません（前の構成の記事は送れません）");
  if (article.date !== material.date) return no(`記事（${article.date}）と材料（${material.date}）の日付が違います`);
  if (typeof article.title !== "string" || typeof article.lead !== "string" || !article.find || !Array.isArray(article.flow) || !Array.isArray(article.memo)) return no("記事に、title・lead・find・flow・memo がありません");
  const h = material.hours, d = material.day;
  if (!h || ![h.weather, h.temp, h.rain].every(is24)) return no("材料に、毎時の天気の欄・気温・雨量（24 個ずつ）がありません");
  if (!d || typeof d !== "object") return no("材料に、一日の値（day）がありません");
  const data = Array.isArray(material.data) ? dataOfWire(material.data, notes) : null;
  if (data && !data.ok) return no(data.why);
  const forecast = forecastOf(article, material);
  const by = text(run?.write?.model) && text(run?.review?.model) ? { write: run.write.model, review: run.review.model, ...(text(run.read?.model) ? { read: run.read.model } : {}) } : null;
  const sou = article.sou && typeof article.sou === "object" && !Array.isArray(article.sou) ? article.sou : null;
  const wire = {
    form: 2,
    title: article.title,
    lead: article.lead,
    ...(text(article.pos) ? { pos: article.pos } : {}),
    ...(text(article.pos) && article.posFig ? { posFig: article.posFig } : {}),
    nums: { max: num(d.max), min: num(d.min), sun: num(d.sun), rain: num(d.rain), dry: d.rainMark === "none" },
    day: {
      sky: h.weather.map(skyOf),
      temp: h.temp.map(num),
      rain: h.rain.map((v) => (num(v) !== null && v >= 0 ? v : null)),
      trace: is24(h.rainMark) ? h.rainMark.map((m) => m === "trace") : Array(24).fill(false),
      rad: is24(h.radiation) ? h.radiation.map((v) => (num(v) !== null && v >= 0 ? v : null)) : Array(24).fill(null),
    },
    find: { h: article.find.h, p: article.find.p, fig: article.find.fig, ...(text(article.find.note) ? { note: article.find.note } : {}) },
    flow: article.flow.map((s) => ({ h: s.h, p: s.p })),
    ...(forecast ? { forecast } : {}),
    ...(sou ? { thinking: { q: sou.q, idea: sou.idea, against: sou.against, unknown: sou.unknown } } : {}),
    // 予報の引用は、材料に次の朝の発表（nextForecast）があれば、そこから入れる（書く役は書き写さない）。
    ...(article.ahead && typeof article.ahead === "object" ? { ahead: { ...article.ahead, ...(text(material.nextForecast?.issued) && text(material.nextForecast?.text) ? { fc: { issued: material.nextForecast.issued, text: material.nextForecast.text } } : {}) } } : {}),
    ...(text(article.end) ? { after: article.end } : {}),
    memo: article.memo,
    ...(data ? { data: data.data } : {}),
    ...(by ? { by } : {}),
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
