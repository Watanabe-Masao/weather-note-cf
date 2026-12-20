// 比較の候補：この比較日が何を教えてくれるか（主語は比較日）。どんな日だったか（天気）・比べる条件・週の中で。
import { isInsufficient } from "../availability";
import { closingPending } from "../closing";
import { holidayName, weekdayOf } from "../holidays";
import { P } from "./params";
import type { Insight, PairInput, Sky } from "./types";
import { cap, diff, f1, md, n, s1 } from "./words";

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

  // 1文目：比較日がどんな日だったか（天気）。気温の差はここでは言わない：差の 1 文はグラフの読み取りの
  // 1か所（#573 diffSentence）にする。主語が逆の文を 2 つ並べない（渡辺さん 11/29）。
  if (x.compareSky != null) {
    const end = b.type === "forecast" ? "の見込みです" : "でした";
    const sky = SKY[x.compareSky];
    // 見込みは予報の側に付ける（12/13 段2 の再審査 SA-R2-06：対象日が予報でも「（今日は晴れ）」と見込みが落ちていた）。
    // 両方の値の種類が同じなら「今日と同じ」でまとめ、違えば側ごとに言う。
    const aFcSky = a?.type === "forecast";
    const sameKind = aFcSky === (b.type === "forecast");
    const text =
      x.targetSky == null
        ? `${ymd}は、${sky}${end}。`
        : x.targetSky === x.compareSky && sameKind
          ? `${ymd}は、${T}と同じ${sky}${end}。`
          : `${ymd}は、${sky}${end}（${T}${x.targetSky === x.compareSky ? "も" : "は"}${SKY[x.targetSky]}${aFcSky ? "の見込み" : ""}）。`;
    out.push({ kind: "pair.sky", section: "day", score: P.pair.premiseScore, must: true, facts: {}, text });
  }

  // 比べる条件：曜日が違えばいつも言う（渡辺さん 11/29）。祝日は片方だけのとき。
  const da = weekdayOf(x.target);
  const db = weekdayOf(x.compare);
  if (da !== db) out.push({ kind: "pair.weekday", section: "premise", score: P.pair.premiseScore, must: true, facts: {}, text: `曜日が違います（${T}は${da}曜、比較日は${db}曜）。`, rows: [{ k: "曜日", v: `${T} ${da}曜／比較日 ${db}曜` }] });
  const ha = holidayName(x.target);
  const hb = holidayName(x.compare);
  if (!!ha !== !!hb) out.push({ kind: "pair.holiday", section: "premise", score: P.pair.premiseScore, must: true, facts: {}, text: hb ? `比較日は${holidayWord(hb)}、${T}は祝日ではありません。` : `${T}は${holidayWord(ha)}、比較日は祝日ではありません。`, rows: [{ k: "祝日", v: hb ? `比較日だけ（${holidayWord(hb)}）` : `${T}だけ（${holidayWord(ha)}）` }] });
  if (x.typhoon && x.typhoon.target !== x.typhoon.compare) out.push({ kind: "pair.typhoon", section: "premise", score: P.pair.premiseScore, must: true, facts: {}, text: x.typhoon.compare ? `比較日は台風の日です。` : `${T}は台風の日です。`, rows: [{ k: "台風", v: x.typhoon.compare ? "比較日だけ" : `${T}だけ` }] });
  // 値の種類が違えば、どちらの向きでも言う（12/12 渡辺さん、外の審査 R-05：前は対象日が予報のときだけ）。
  if (a && (a.type === "forecast") !== (b.type === "forecast")) {
    const [ta, tb] = a.type === "forecast" ? ["予報", "実績"] : ["実績", "予報"];
    out.push({ kind: "pair.quality", section: "premise", score: P.pair.premiseScore, must: true, facts: {}, text: `比較日は${tb}、${T}は${ta}です。`, rows: [{ k: "値の種類", v: `${T} ${ta}／比較日 ${tb}` }] });
  }

  // ほかの違い：雨の有無、日照。
  const ra = n(a?.rain);
  const rb = n(b.rain);
  // 雨の有無の境目は見せる桁の数で（s1、D7。探り P10：0.96 と 1.04 を「1.0mm 降り／1.0mm」と違いとして言っていた）。
  if (ra != null && rb != null && s1(ra) >= P.pair.rain !== s1(rb) >= P.pair.rain) {
    // 見込みの印は、予報の側の値に付ける（12/13 段2 の審査 SA-03・SB-10：行の終わりに 1 つ付けていたので、
    // 「今日 雨なし／比較日 5.1mm 見込み」と比較日の実績に付いて見えた）。比較日だけ予報・両方予報も同じ決まり。
    // 「雨なし」と言えるのは、実績で気象庁の表が「--」（現象なし、品質 none）のときだけ（DS-10。12/13 段2 の再審査 SA-R2-05：
    // 実績の 0.0 も 0.5mm も「雨なし」と言っていた）。ほかは量を言う（0.0 は 0.5mm に届かない雨を含む）。予報の 0 も量で言う。
    const aFc = a?.type === "forecast";
    const bFc = b.type === "forecast";
    const fcWord = (fc: boolean) => (fc ? "（見込み）" : "");
    const noneA = !aFc && a?.quality?.rain === "none";
    const noneB = !bFc && b.quality?.rain === "none";
    const short = (v: number, none: boolean) => (none ? "雨なし" : `${f1(v)}mm`);
    const wetA = s1(ra) >= P.pair.rain;
    const textA = `${T}は${noneA ? "雨なし" : `雨が${f1(ra)}mm`}${aFc ? "の見込み" : ""}です。`;
    const textB = !wetA ? `比較日は雨が${f1(rb)}mm${bFc ? "の見込み" : "降り"}、` : `比較日は${noneB ? "雨なし" : `雨が${f1(rb)}mm`}${bFc ? "の見込み" : ""}、`;
    out.push({
      kind: "pair.rain", section: "other", must: true, score: cap(Math.max(1, Math.max(ra, rb) / P.pair.rainStep)), facts: { rain: Math.max(ra, rb) },
      text: `${textB}${textA}`,
      rows: [{ k: "雨", v: `${T} ${short(ra, noneA)}${fcWord(aFc)}／比較日 ${short(rb, noneB)}${fcWord(bFc)}` }],
    });
  }
  const sa = n(a?.sun);
  const sb = n(b.sun);
  // 日照の差の境目も、見せる数どうしの差で（diff、N9）。
  if (sa != null && sb != null && Math.abs(diff(sb, sa)) >= P.pair.sun) {
    // 見込みは予報の側の値に付ける（SA-R2-06）。主語は日照のまま（rd-25、12/18：「日照は比較日が◯時間の見込み」は主語が比較日にずれた）。
    const aFc = a?.type === "forecast";
    const bFc = b.type === "forecast";
    const fc = (on: boolean) => (on ? "の見込み" : "");
    const mark = (on: boolean) => (on ? "（見込み）" : "");
    out.push({ kind: "pair.sun", section: "other", score: P.pair.sunW * cap(Math.abs(sb - sa) / P.pair.sun), facts: { sunB: sb, sunA: sa }, text: `日照は${T} ${f1(sa)}時間${fc(aFc)}、比較日 ${f1(sb)}時間${fc(bFc)}。`, rows: [{ k: "日照", v: `${T} ${f1(sa)}時間${mark(aFc)}／比較日 ${f1(sb)}時間${mark(bFc)}` }] });
  }

  // 前後7日（前は「週で見ると」）：表の7日どうしの最高の差。
  // どちらかの日が資料不足（「]」、DS-10）か 0 時の締めの前の速報（下限、S2）なら、その日は数えない（値のある日の数にも入れない）。
  // この先 3 日の答え（src/aheadAnswer.ts direction）と同じ決まり（保守 12/20 ⚠3）。前は値があれば高い・低いに数えていた。
  const usable = (r: PairInput["targetWeek"][number]) => !isInsufficient(r, "max") && !closingPending(r, "max");
  const ds: number[] = [];
  for (let i = 0; i < 7; i++) {
    const ra = x.targetWeek[i];
    const rb = x.compareWeek[i];
    const p = n(ra?.max);
    const q = n(rb?.max);
    if (p != null && q != null && usable(ra) && usable(rb)) ds.push(diff(q, p));
  }
  // 7 日のうち予報の日があれば「見込み」（12/13 段2 に足した 7 つの 1、探り P3。22:28 渡辺さん a）：予報を含む週を言い切らない。
  const weekFc = [...x.targetWeek, ...x.compareWeek].some((r) => r?.type === "forecast" && n(r.max) != null);
  if (ds.length >= P.pair.weekMin) {
    const up = ds.filter((d) => d > 0).length;
    const down = ds.filter((d) => d < 0).length;
    const mean = +(ds.reduce((s, d) => s + d, 0) / ds.length).toFixed(1);
    const days = ds.length === 7 ? "前後7日" : `前後${ds.length}日（値のある日）`;
    const top = Math.max(up, down);
    if (top >= Math.ceil((ds.length * P.pair.week) / 7))
      out.push({
        kind: "week.trend", section: "week", score: P.pair.weekW * cap(Math.max(1, Math.abs(mean) / P.pair.weekStep)), facts: { days: top, mean: Math.abs(mean), n: ds.length },
        // 見出し（前後7日）と同じことを文の頭で繰り返さず、結論から（rd-25、12/18 渡辺さん「勧めで」：前は「週で見ると」の下に「前後7日で見ても、…ほうが…」）。
        text: `最高は${ds.length === 7 ? "" : "値のある"}${ds.length}日${top === ds.length ? "とも" : `のうち${top}日、`}比較日の週が${up > down ? "高い" : "低い"}。差は平均 ${f1(Math.abs(mean))}℃${weekFc ? "（見込み）" : ""}。`,
        rows: [{ k: `${days}の最高気温`, v: `${top === ds.length ? `${ds.length}日すべて` : `${top}日は`}比較日の週が${up > down ? "高い" : "低い"}`, d: `差は平均${f1(Math.abs(mean))}℃`, ...(weekFc ? { fc: true } : {}) }],
      });
    else out.push({ kind: "week.trend", section: "week", score: P.pair.weekW * P.pair.weekFlat, facts: { up, down, n: ds.length }, text: `最高は${ds.length === 7 ? "" : "値のある"}${ds.length}日のうち、比較日の週が高い日 ${up}日、低い日 ${down}日。週としての差ははっきりしない${weekFc ? "（見込み）" : ""}。`, rows: [{ k: `${days}の最高気温`, v: `比較日の週が高い日 ${up}日／低い日 ${down}日`, d: "差ははっきりしない", ...(weekFc ? { fc: true } : {}) }] });
  }
  return out;
}
