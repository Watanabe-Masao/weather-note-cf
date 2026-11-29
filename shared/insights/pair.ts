// 比較の候補：この比較日が何を教えてくれるか（主語は比較日）。どんな日だったか・対象日との違い・比べる条件・週の中で。
import { holidayName, weekdayOf } from "../holidays";
import { P } from "./params";
import type { Insight, PairInput, Sky } from "./types";
import { cap, diff, f1, md, n } from "./words";

const SKY: Record<Exclude<Sky, null>, string> = { sun: "晴れ", cloud: "くもり", rain: "雨" };
/** 内閣府の一覧では、振替休日と国民の休日が「休日」。 */
const holidayWord = (name: string) => (name === "休日" ? "振替休日などの休日" : `祝日（${name}）`);

export function pairInsights(x: PairInput): Insight[] {
  const out: Insight[] = [];
  const a = x.targetWeek[3];
  const b = x.compareWeek[3];
  if (!b) return out;
  // 見ている日の呼び方（今日・明日・昨日・対象日）と比較日の日付の書き方は、比較の見出しと同じにする（#569・#573）。
  const T = x.targetName ?? "対象日";
  const ymd = x.compareLabel ?? `${x.compare.slice(0, 4)}/${md(x.compare)}（${weekdayOf(x.compare)}）`;
  const amax = n(a?.max);
  const amin = n(a?.min);
  const bmax = n(b.max);
  const bmin = n(b.min);

  // 1文目：どんな日だったか（天気）と、対象日との違い（最高・最低の差）。値そのものはすぐ上の表にあるので言わない。
  const sky = x.compareSky == null ? "" : x.targetSky == null ? `${SKY[x.compareSky]}で、` : x.targetSky === x.compareSky ? `同じ${SKY[x.compareSky]}で、` : `${SKY[x.compareSky]}（${T}は${SKY[x.targetSky]}）で、`;
  const head = `${ymd}は、${sky}`;
  const tail = b.type === "forecast" ? "見込みです" : "日でした";
  const facts: Record<string, number | string> = {};
  let body: string | null = null;
  let score = 1;
  if (a && amax != null && bmax != null) {
    const d = diff(bmax, amax);
    const dm = amin != null && bmin != null ? diff(bmin, amin) : null;
    facts.dMax = Math.abs(d);
    if (dm != null) facts.dMin = Math.abs(dm);
    const say = (v: number) => (Math.abs(v) < 1 ? "ほぼ同じ" : `${f1(Math.abs(v))}℃${v > 0 ? "高い" : "低い"}`);
    if (dm == null) body = `${T}より最高が${say(d)}${tail}。`;
    else if (Math.abs(d) < 1 && Math.abs(dm) < 1) body = `最高も最低も${T}とほぼ同じ${b.type === "forecast" ? "見込みです" : "でした"}。`;
    else if (Math.sign(d) === Math.sign(dm) && Math.abs(d) >= 1 && Math.abs(dm) >= 1) body = `${T}より最高が${f1(Math.abs(d))}℃、最低が${f1(Math.abs(dm))}℃${d > 0 ? "高い" : "低い"}${tail}。`;
    else body = `${T}より最高は${say(d)}、最低は${say(dm)}${tail}。`;
    score = Math.max(1, cap(Math.max(Math.abs(d), Math.abs(dm ?? 0)) / 3));
  }
  // 対象日の値がまだ無いときは、比べる文を出さない（「差なし」とは言わない）。
  if (body) out.push({ kind: "pair.temp", section: "day", score, must: true, facts, text: head + body });

  // 比べる条件：曜日が違えばいつも言う（渡辺さん 11/29）。祝日は片方だけのとき。
  const da = weekdayOf(x.target);
  const db = weekdayOf(x.compare);
  if (da !== db) out.push({ kind: "pair.weekday", section: "premise", score: 1, must: true, facts: {}, text: `曜日が違います（${T}は${da}曜、比較日は${db}曜）。` });
  const ha = holidayName(x.target);
  const hb = holidayName(x.compare);
  if (!!ha !== !!hb) out.push({ kind: "pair.holiday", section: "premise", score: 1, must: true, facts: {}, text: hb ? `比較日は${holidayWord(hb)}、${T}は祝日ではありません。` : `${T}は${holidayWord(ha)}、比較日は祝日ではありません。` });
  if (x.typhoon && x.typhoon.target !== x.typhoon.compare) out.push({ kind: "pair.typhoon", section: "premise", score: 1, must: true, facts: {}, text: x.typhoon.compare ? `比較日は台風の日です。` : `${T}は台風の日です。` });
  if (a && a.type === "forecast" && b.type !== "forecast") out.push({ kind: "pair.quality", section: "premise", score: 1, must: true, facts: {}, text: `比較日は実績、${T}は予報です。` });

  // ほかの違い：雨の有無、日照。
  const ra = n(a?.rain);
  const rb = n(b.rain);
  if (ra != null && rb != null && ra >= P.pair.rain !== rb >= P.pair.rain) {
    const aFc = a?.type === "forecast";
    out.push({
      kind: "pair.rain", section: "other", must: true, score: cap(Math.max(1, Math.max(ra, rb) / 10)), facts: { rain: Math.max(ra, rb) },
      text: rb >= P.pair.rain ? `比較日は雨が${f1(rb)}mm降り、${T}は雨なし${aFc ? "の見込み" : ""}です。` : `比較日は雨なし、${T}は雨が${f1(ra)}mm${aFc ? "の見込み" : ""}です。`,
    });
  }
  const sa = n(a?.sun);
  const sb = n(b.sun);
  if (sa != null && sb != null && Math.abs(sb - sa) >= P.pair.sun)
    out.push({ kind: "pair.sun", section: "other", score: 0.7 * cap(Math.abs(sb - sa) / P.pair.sun), facts: { sunB: sb, sunA: sa }, text: `日照は比較日が${f1(sb)}時間、${T}は${f1(sa)}時間です。` });

  // 週で見ると：表の7日どうしの最高の差。
  const ds: number[] = [];
  for (let i = 0; i < 7; i++) {
    const p = n(x.targetWeek[i]?.max);
    const q = n(x.compareWeek[i]?.max);
    if (p != null && q != null) ds.push(diff(q, p));
  }
  if (ds.length >= 5) {
    const up = ds.filter((d) => d > 0).length;
    const down = ds.filter((d) => d < 0).length;
    const mean = +(ds.reduce((s, d) => s + d, 0) / ds.length).toFixed(1);
    const days = ds.length === 7 ? "前後7日" : `前後${ds.length}日（値のある日）`;
    const top = Math.max(up, down);
    if (top >= Math.ceil((ds.length * P.pair.week) / 7))
      out.push({
        kind: "week.trend", section: "week", score: P.pair.weekW * cap(Math.max(1, Math.abs(mean) / 2)), facts: { days: top, mean: Math.abs(mean), n: ds.length },
        text: `${days}で見ても、${top === ds.length ? `${ds.length}日すべて` : `${top}日は`}比較日の週のほうが${up > down ? "高く" : "低く"}、最高の差は平均${f1(Math.abs(mean))}℃です。`,
      });
    else out.push({ kind: "week.trend", section: "week", score: P.pair.weekW * 0.8, facts: { up, down, n: ds.length }, text: `${days}では、比較日の週のほうが高い日が${up}日、低い日が${down}日で、週としての差ははっきりしません。` });
  }
  return out;
}
