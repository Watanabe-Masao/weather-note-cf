// きのうの振り返り：記事の置き場の形（記事の JSON と、材料の .json）を、アプリの画面に出す形（shared/lookback.ts の
// LookbackArticle、form 2）へ変える。文は 1 字も変えない（置き場の文を、決まった場所へ移すだけ）。
// 書く役が書いた物：title・lead・pos・find・flow・yo.p・sou・memo・end。
// 材料から移す物（書く役は書かない）：4 つの数（day）、一日の空の図（hours の天気の欄・気温・雨・日射量）、
// 前の日の予報（forecast の文・最高最低・3 時間ごと）と同じ時間帯の記録（sameSpan）、見た記録の一覧（data）。
// 役の返し（runs）から移す物：この記事を作った AI のモデルの名前（write・review・read の model）。

import { expandSketch } from "./lookback-sketch-map.mjs";

/** 気象庁の時別値の「天気」の欄を、画面の 6 つにまとめる。読めない言葉・記録の無い時刻は null。 */
export function skyOf(word) {
  if (typeof word !== "string" || word === "") return null;
  if (/雷/.test(word)) return "thunder";
  if (/みぞれ/.test(word)) return "sleet";
  if (/雪|あられ|ひょう/.test(word)) return "snow";
  if (/雨/.test(word)) return "rain";
  if (/曇|霧|煙|砂/.test(word)) return "cloud";
  if (/晴/.test(word)) return "clear";
  return null;
}

/** 予報の天気の言葉（発表の言葉：晴れ・くもり・雨・雪 など）を、同じ 6 つに。 */
export const fcSkyOf = (word) => skyOf(typeof word === "string" ? word.replace(/くもり/g, "曇") : word);

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const is24 = (a) => Array.isArray(a) && a.length === 24;
const text = (v) => (typeof v === "string" && v ? v : undefined);
/** 発表の文は全角の空きで区切られている。画面では半角の空き 1 つにする（言葉は変えない）。 */
const spaced = (s) => String(s).replace(/[\s\u3000]+/g, " ").trim();

/** 支える図の型（図の役が選ぶ。記事の figs に、型と選んだわけだけを書く。数は書かない）。 */
export const SIDE_FIGS = ["axis", "prev", "sketch"];
/** 図を入れる 5 つの基準（2026-12-26 渡辺さん）：時間的な関係・比較の関係・複数の事実の関係・意外性・季節や歴史の中での位置。 */
export const FIG_GAINS = ["time", "compare", "relation", "surprise", "position"];
export const hasFig = (article, kind) => Array.isArray(article.figs) && article.figs.some((f) => f && f.kind === kind);
/** "04:07" を「4時07分」に。 */
const clock = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? "")); return m ? `${+m[1]}時${m[2]}分` : null; };
/** 前の日との比べの図の元：材料の日ごとの値（days）の前の日の最高と、この日の最低・最高の時刻（times）。足りなければ作らない。 */
export function prevOf(article, material) {
  if (!hasFig(article, "prev")) return undefined;
  const days = Array.isArray(material.days) ? material.days : [];
  const i = days.findIndex((x) => x && x.date === material.date);
  const before = i > 0 ? days[i - 1] : null;
  const at = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(before?.date ?? ""));
  // 日ごとの値に欠けがあって、1 つ前の行が前の日でないときは作らない。
  if (before && Date.parse(`${material.date}T00:00:00Z`) - Date.parse(`${before.date}T00:00:00Z`) !== 86400000) return undefined;
  const minAt = clock(material.times?.min?.at), maxAt = clock(material.times?.max?.at);
  if (!at || num(before.max) === null || !minAt || !maxAt || num(material.day?.max) === null || num(material.day?.min) === null) return undefined;
  // この時季の幅は、型（usualOf、最高気温）が出した「真ん中の半分」をそのまま移す。無ければ付けない。
  const u = (Array.isArray(material.facts) ? material.facts : []).find((f) => f?.type === "usualOf" && f.ok && f.claim?.scale?.key === "max")?.claim.scale.usual;
  const band = Array.isArray(u) && u.length === 2 && num(u[0]) !== null && num(u[1]) !== null && u[0] < u[1] ? [u[0], u[1]] : null;
  return { date: `${+at[1]}月${+at[2]}日`, max: before.max, minAt, maxAt, ...(band ? { band } : {}) };
}

/** 前の日の予報の段。予報の文か、書く役の文が無ければ作らない。 */
function forecastOf(article, material) {
  const f = material.forecast, p = text(article.yo?.p);
  if (!f || typeof f.weather !== "string" || !f.weather || !p) return undefined;
  // 発表の日時（"2026-12-12T17:00+09:00"）を「12月12日17時」に。読めなければ、予報の段を作らない。
  const at = /^\d{4}-(\d{2})-(\d{2})T(\d{2}):/.exec(String(f.issuedAt ?? ""));
  if (!at) return undefined;
  const th = f.threeHourly ?? {};
  const wind = new Map((Array.isArray(th.windDir) ? th.windDir : []).map((w) => [w.hour, w.v]));
  const temp = new Map((Array.isArray(th.temp) ? th.temp : []).map((w) => [w.hour, w.v]));
  const three = (Array.isArray(th.weather) ? th.weather : [])
    .filter((w) => Number.isInteger(w.hour) && typeof w.v === "string")
    .map((w) => ({ h: w.hour, sky: w.v, wind: typeof wind.get(w.hour) === "string" ? wind.get(w.hour) : "", ...(num(temp.get(w.hour)) !== null ? { temp: temp.get(w.hour) } : {}), ...(fcSkyOf(w.v) ? { as: fcSkyOf(w.v) } : {}) }));
  const same = material.sameSpan ?? {};
  // 同じ軸の図は、図の役が選び（figs の axis）、3 時間ごとの天気と気温の予報が 8 つそろう日だけ。
  const axis = hasFig(article, "axis") && three.length === 8 && three.every((t) => t.temp !== undefined);
  return { ...(axis ? { axis: true } : {}), issued: `${+at[1]}月${+at[2]}日${+at[3]}時`, text: spaced(f.weather), p, max: num(f.max), min: num(f.min), sameMax: num(same.max9to18), sameMin: num(same.min0to9), three };
}

/** 人か AI が絵を見て書いた行（材料の .txt）があれば、その絵は「使った」。 */
const NOTE = { chart: /^天気図（/m, radar: /^雨雲（/m, satellite: /^雲の画像（/m };
const sawNote = (notes, name) => notes.split("\n").some((l) => l.startsWith(`見た（${name}）：`) && l.trim().length > `見た（${name}）：`.length);
/**
 * 絵のほかの物は「見た（〈名前〉）：…」の行で「使った」になる。出たときだけの物が出ていた日（out）は、出ていた名前の全部が、
 * 記事の文（body）にあるか、「見た（雷注意報）：…」の行（書かないわけ）がなければ、見ていないまま。
 */
export const withNotes = (data, notes, body = "") =>
  data.map((d) => {
    const left = d.out?.filter((name) => !body.includes(name) && !sawNote(notes, name));
    const seen = left ? !left.length : NOTE[d.id]?.test(notes) || (d.state === "unseen" && !!d.when && sawNote(notes, d.name));
    return seen ? { id: d.id, name: d.name, words: d.words, state: "used" } : left ? { ...d, out: left } : d;
  });
/** 画面に出る記事の文（根拠の控え・選んだ理由・図の選びは入れない）。 */
export const bodyOfArticle = ({ memo: _memo, view: _view, figs: _figs, ...body }) => JSON.stringify(body);
/**
 * 「この記事で見たデータ」：材料の data の欄を、状態ごとの id に。毎日かならず見る物（when の無い物）を見ていなければ、わけを返す
 * （手元にある物を見ないまま記事を出さない。docs/lookback.md 6章）。取りに行って取れなかった物（why がある）は、そう出す。
 */
export function dataOfWire(data, notes, body = "") {
  const rows = withNotes(data, notes, body);
  const left = rows.filter((d) => d.state === "unseen" && !d.when && !d.why);
  if (left.length) return { ok: false, why: `手元にあるのに見ていない物があります：${left.map((d) => (d.out ? `${d.name}（この日に出ていた：${d.out.join("・")}）` : d.name)).join("・")}` };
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
  const data = Array.isArray(material.data) ? dataOfWire(material.data, notes, bodyOfArticle(article)) : null;
  if (data && !data.ok) return no(data.why);
  const forecast = forecastOf(article, material);
  const prev = prevOf(article, material);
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
      // 0 時の気温＝前の日の 24 時の記録。予報の線は 0 時から始まるので、同じ時刻で比べられるように渡す。無ければ付けない（線は 1 時から）。
      ...(is24(material.prevHours?.temp) && num(material.prevHours.temp[23]) !== null ? { temp0: material.prevHours.temp[23] } : {}),
      temp: h.temp.map(num),
      rain: h.rain.map((v) => (num(v) !== null && v >= 0 ? v : null)),
      trace: is24(h.rainMark) ? h.rainMark.map((m) => m === "trace") : Array(24).fill(false),
      rad: is24(h.radiation) ? h.radiation.map((v) => (num(v) !== null && v >= 0 ? v : null)) : Array(24).fill(null),
    },
    find: { h: article.find.h, p: article.find.p, fig: article.find.fig, ...(text(article.find.note) ? { note: article.find.note } : {}) },
    flow: article.flow.map((s) => ({ h: s.h, p: s.p })),
    ...(prev ? { prev } : {}),
    ...(forecast ? { forecast } : {}),
    // 挿絵（考えを絵にした物）は、図の役が選び（figs の sketch）、仮説の節に絵の中身（sou.sketch）がある日だけ。絵の中の地図（t: "map"）は、ここで海の四角と陸の線にする。
    ...(sou ? { thinking: { q: sou.q, idea: sou.idea, against: sou.against, unknown: sou.unknown, ...(hasFig(article, "sketch") && sou.sketch && typeof sou.sketch === "object" ? { sketch: expandSketch(sou.sketch) } : {}) } } : {}),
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
