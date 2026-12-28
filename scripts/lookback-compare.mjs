// 記事を人や AI が見直すための、機械の下ごしらえ 2 つ（決まり：docs/lookback.md 2-2章）。どちらも合否は決めない。
//   1. radarSide：本文の雨雲の文を、その時刻の機械の読みと並べる
//   2. changedOf・staleOf：記事を書いたあとに材料が変わったら、読み直しを知らせる
import { createHash } from "node:crypto";
import { textsOf2 } from "./lookback-check-form2.mjs";
import { hoursIn, RING_KM } from "./lookback-radar.mjs";

// ── 1. 雨雲の文と機械の読み
const RADAR = /雨雲|雨の域|雨の帯|レーダー/;
const far = (km) => (km < 10 ? km.toFixed(1) : km.toFixed(0));
const inRing = (r) => r.near != null && r.near.km <= RING_KM;

/** ある時刻の読みを短く：「7時 真上に無い・輪にかかる、いちばん近い域は東へ0.4km、四国の約31%」 */
function shortOf(hour, r) {
  if (!r) return `${hour}時 毎正時の読みが無い`;
  if (r.none) return `${hour}時 絵が無い`;
  const at = r.at == null ? "真上は色が読めない" : r.at >= 0 ? "真上にかかる" : inRing(r) ? "真上に無い・輪にかかる" : "真上にも輪にも無い";
  const near = r.at != null && r.at >= 0 ? "" : r.near ? `、いちばん近い域は${r.near.dir}へ${far(r.near.km)}km` : "、絵の中に雨の域が無い";
  const land = r.shikoku.length + r.small ? `四国の${r.share ? `約${r.share}%` : "1%未満"}` : "四国に無い";
  return `${hour}時 ${at}${near}、${land}`;
}

/** これより多い時刻を書いた文は、1 時刻 1 行にせず、まとめる。 */
const EACH = 6;
/** 時刻の並びの読み。多ければ「かかる時刻」と「いちばん近かった時刻」にまとめる。 */
function readsOf(hours, at) {
  if (hours.length <= EACH) return hours.map((h) => shortOf(h, at.get(h)));
  const rs = hours.map((h) => at.get(h)).filter((r) => r && !r.none);
  const near = rs.filter((r) => r.near).sort((a, b) => a.near.km - b.near.km)[0];
  return [`${hours.length}こまのうち ${summary(hours.map((h) => at.get(h) ?? { hour: h, none: true }))}${near ? `／いちばん近かったのは ${shortOf(near.hour, near)}` : ""}`];
}
const list = (rs) => rs.map((r) => r.hour).join("・") || "無し";
const summary = (rs) => `真上にかかる時刻 ${list(rs.filter((r) => !r.none && r.at != null && r.at >= 0))}／輪だけにかかる時刻 ${list(rs.filter((r) => !r.none && r.at === -1 && inRing(r)))}／絵が無い時刻 ${list(rs.filter((r) => r.none))}`;

/**
 * 本文（図の字も。根拠の控えは入れない）の雨雲の文と、機械の読み。day は一日のまとめで、「7時だけ」のような、ほかの時刻も見ないと決まらない文のため。
 * 雨雲の文が無い記事・読みの無い材料は null。「調べたのは…」の文は、見た物の並びなので入れない。
 */
export function radarSide(a, radar) {
  if (!radar || a.form !== 2) return null;
  const items = Array.isArray(a.sou?.sketch?.items) ? a.sou.sketch.items : [];
  const texts = [...textsOf2(a).filter((t) => !t.where.startsWith("memo")), ...items.map((x, i) => ({ where: `sou.sketch.items[${i}]`, text: x?.s }))].filter((t) => typeof t.text === "string" && RADAR.test(t.text));
  const at = new Map(radar.hours.map((r) => [r.hour, r]));
  const rows = texts.flatMap(({ where, text }) => text.normalize("NFKC").split("。").map((s) => s.trim()).filter((s) => (RADAR.test(s) || /域|時の絵|かかる絵/.test(s)) && !s.startsWith("調べた"))
    .map((s) => ({ where, text: s, reads: readsOf(hoursIn(s), at) }))
    // 時刻の無い文は、降る・かかる・無いを言う物だけ（一日の読みと見比べる）
    .filter((x) => x.reads.length || /降|かか|無|な[いく]|ません|だけ/.test(x.text)));
  if (!rows.length) return null;
  const day = summary(radar.hours);
  return { day, rows };
}

// ── 2. 材料が変わったか
/** 記事の根拠になる物の名前。ここに無い物（作った時刻・出どころ・欠けのわけ）が変わっても知らせない。 */
const NAMES = {
  day: "一日の値", sameSpan: "予報と同じ時間帯の値", hours: "1時間ごとの値", prevHours: "前の日の1時間ごとの値", days: "日ごとの値", forecast: "前日の予報", records: "観測史上の順位", models: "モデルの計算",
  after: "次の日の値", nextForecast: "次の朝の予報", ten: "10分ごとの最高・最低", times: "分までの時刻", neighbors: "周りの地点", neighborDiffs: "周りの地点の前の日との差", upper: "上空の観測", upperDiffs: "上空の前の回・前の日との差", aloft: "真上の風", sea: "海面水温", issues: "予報の出し直し", pictures: "見られる絵の時刻", radar: "雨雲の機械の読み",
  rain: "解析雨量の機械の読み", warnings: "警報・注意報", outlook: "警報の見通し", typhoons: "台風の発表",
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const markOf = (article) => createHash("sha256").update(article).digest("hex").slice(0, 16);

/** 雨雲の読みの、変わった時刻。言えること（shortOf）で比べる：道具の欄や km の丸め方が変わっただけでは、変わったと言わない。 */
const radarHours = (a, b) => {
  const now = new Map((b?.hours ?? []).map((r) => [r.hour, r]));
  return (a?.hours ?? []).filter((r) => shortOf(r.hour, r) !== shortOf(r.hour, now.get(r.hour))).map((r) => r.hour);
};

/**
 * 材料を作り直したとき、前の材料と違う物。材料の JSON の changed に入れる：{ article：そのときの記事の印, from：前の材料を作った時刻, what：変わった物の名前 }。
 * 前の材料に欄そのものが無かった物（道具が増えた）と、あとから入る「次の日」の物は、記事の根拠を変えないので数えない。
 * 記事が直されないまま 2 度作り直したら、前の知らせに足す。記事が無い・何も変わっていなければ null。
 */
export function changedOf(prev, next, article) {
  if (!prev || article == null) return null;
  const kept = prev.changed?.article === markOf(article) ? prev.changed : null;
  const what = Object.keys(NAMES).filter((k) => prev[k] !== undefined && !(prev[k] === null && (k === "after" || k === "nextForecast")) && !same(prev[k], next[k])).flatMap((k) => {
    if (k !== "radar" || !prev.radar) return NAMES[k];
    const hours = radarHours(prev.radar, next.radar);
    return hours.length ? `${NAMES[k]}（${hours.join("・")}時）` : [];
  });
  const idOf = (f) => `${f.type}|${f.of}|${f.from ?? ""}`;
  const now = new Map((next.facts ?? []).map((f) => [idOf(f), f]));
  for (const f of prev.facts ?? []) if (!same(f, now.get(idOf(f)))) what.push(`型の事実「${f.of}」`);
  const all = [...new Set([...(kept?.what ?? []), ...what])];
  return all.length ? { article: markOf(article), from: kept?.from ?? prev.madeAt, what: all } : null;
}

/** 記事が、変わる前の材料で書いたままなら、その知らせ。記事を直せば消える。 */
export function staleOf(data, article) {
  const c = data?.changed;
  if (!c || c.article !== markOf(article)) return null;
  return `前の材料（${c.from}）で書いた記事のまま。変わった物：${c.what.join("・")}。本文と控えを読み直す`;
}
