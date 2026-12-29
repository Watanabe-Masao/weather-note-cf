// 文を作る所の登録（段2 工程6、12/13 段2 に足した 7 つ）。登録した所に、共通の確かめ（packages/sentences.ts の K1〜K5）を当てる。
// 場面は登録ごとに作る。入力は表と同じ店（fakeStore）から、画面と同じ入口（insightInput.ts の dayInputOf・pairInputOf）を通す
// （材料の入口で資料不足を外すかも、ここで当たる。外部の n16）。答えは手で書いた。
// 見張り：数と単位を文に埋める所（テンプレートの ${…}℃・${…}mm）は、登録するか、sentence-sites.json に理由つきで載せる。
// 載っていない所が増えたら落ちる（登録し忘れ。外部の勧めの「一覧どうしを照らす試験」）。
import { gapGroups, gapLine, gapMore } from "../../src/gapWords";
import type { NextLow } from "../support/todaySplitText";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { noonOf } from "../support/x1";
import { describe, expect, it } from "vitest";
import { dayInsights } from "../../shared/insightText";
import { pairInsights } from "../../shared/insights";
import type { Insight } from "../../shared/insights/types";
import { INSIGHT_KINDS } from "../../shared/insights/roles";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf, pairInputOf } from "../../src/data/insightInput";
import { dayStormOf, tempHeadOf } from "../../shared/claims/dayTile";
import { inMonthSpanSaid, monthSpanSaid, stormSaid, tempHeadSaid } from "../../shared/words/dayTile";
import { summaryLines } from "../support/daySummaryText";
import { dayValueClaim } from "../../shared/claims/day";
import type { Claim } from "../../shared/claims/types";
import { claimValueText, dayMaxHead } from "../../src/claimWords";
import { rainShapeOf } from "../../shared/claims/rainShape";
import { readSaid } from "../../shared/said";
import { dryDayOf } from "../../shared/claims/dryDay";
import { DRY_LINES } from "../../shared/dryAir";
import { drySaid, dryWhySaid } from "../../shared/words/dryDay";
import { feelFlowsOf } from "../../shared/claims/feelFlow";
import { feelReasonOf, feelStepsOf, isGap } from "../../shared/claims/feelReason";
import { cozySaid, cozyWhenSaid } from "../../shared/words/cozySun";
import { FLOW_AHEAD, flowSaid } from "../../shared/words/feelFlow";
import { contrastSaid, feelSaid, daysSaid, spanSaid, spansSaid, stepSaid, valueSaid } from "../../shared/words/feelReason";
import { AHEAD_WAIT, DAY_LABEL, DAY_MEAN, DECK_HEAD, dayLengthSaid, FLOW_HEAD, flowLinesSaid } from "../../shared/words/todayBoard";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { degreeSaid, hourDegreeSaid, nightSourceSaid, hourTopSaid, yearDotDegreeSaid, yearDotHoursSaid, yearDotRainSaid } from "../../shared/words/plotDay";
import { edgeMax } from "../../worker/src/cards/edgeMax";
import { edgeMin } from "../../worker/src/cards/edgeMin";
import { nightFall } from "../../worker/src/cards/nightFall";
import { rainShape } from "../../worker/src/cards/rainShape";
import { spreadDew } from "../../worker/src/cards/spreadDew";
import { spreadRange } from "../../worker/src/cards/spreadRange";
import { spreadSun } from "../../worker/src/cards/spreadSun";
import { sinceMax } from "../../worker/src/cards/sinceMax";
import { sinceMin } from "../../worker/src/cards/sinceMin";
import { sinceRain } from "../../worker/src/cards/sinceRain";
import { rainShapeWords } from "../../shared/words/rainShape";
import { frameKey, type Level, type RainFrame } from "../../shared/rainNow";
import { radarBrief, rainOutlookText } from "../support/rainText";
import { issueInsights, type IssueInput } from "../../shared/insights/issue";
import { standoutsOf, standoutText } from "../../src/monthReport";
import { diffSentence, restAheadOf } from "../support/dayDiffText";
import { todayText } from "../support/todayText";
import { restWord, shownOf, splitToday } from "../support/todaySplitText";
import { DIGIT_UNITS } from "../../src/design/format";
import { FIXED, storeWith } from "../support/store";
import { airGistText, airSummaryText } from "../../src/airSummary";
import { measuredLabel, measuredMissing, verdictText } from "../support/airText";
import { checkSentences, SENTENCES, type SentenceScenes, UI_REGISTERED } from "../support/packages/sentences";

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;
/** from から n 日の行（to 以降は予報）。over で日ごとに上書き。 */
function rows(from: string, n: number, over: Record<string, Record<string, unknown>> = {}): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    out[d] = R(d, d > TODAY ? "forecast" : "actual", over[d] ?? {});
  }
  return out;
}
/** 数を含む文だけ（予報の印を見るのは、値を言う文）。 */
const withNumber = (ts: string[]) => ts.filter((t) => /\d/.test(t));
/** 場面に出た気づきの種類（kinds。段3 の最初の条件 4：場面が種類を覆うか）。 */
const SEEN = new Set<string>();
/**
 * 候補を丸ごと（段3 の最初の条件 4、B 5 章）：文（text）・見出し（head）・見出しの条件（note）・短い形（rows の「何と／どうか／一言」）。
 * 前は文だけを見ていて、見出しと短い形の数は確かめていなかった。
 */
const whole = (list: Insight[], forecastOnly = false) =>
  list.flatMap((i) => {
    SEEN.add(i.kind.startsWith("day.monthRank.") ? "day.monthRank" : i.kind);
    // K1 の予報の場面：文・見出しと、その日の値を言う短い形。範囲の注（note）と、ほかの日の値の短い形（前後の日：k が「1日前」「明日」
    // などで始まる。その日の値が実績か予報かは行の fc が言う）は、予報の日の値を言う所ではないので外す。fc が付いていない行は「見込み」無しで読まれる。
    if (forecastOnly)
      return [
        i.text,
        i.head ?? "",
        ...(i.rows ?? []).filter((r) => !/^(1日前|1週前|昨日|一昨日|1日後|1週後|明日|明後日)/.test(r.k)).map((r) => `${r.k} ${r.v}${r.d ? ` ${r.d}` : ""}${r.fc ? "の見込み" : ""}`),
      ].filter(Boolean);
    // 短い形は、画面が読み上げる形（src/ui/DayDetail.tsx の rows の aria：「何と どうか 一言」、予報の行は「の見込み」）で 1 つの文にする。
    return [i.text, i.head ?? "", i.note ?? "", ...(i.rows ?? []).map((r) => `${r.k} ${r.v}${r.d ? ` ${r.d}` : ""}${r.fc ? "の見込み" : ""}`)].filter(Boolean);
  });
const dayTexts = (store: unknown, date: string) => whole(dayInsights(dayInputOf(store as never, ST, date, TODAY, null, noonOf(TODAY))));
/**
 * 予報の日の、その日のことを言う文（K1）。「この1か月の流れ」（day.trend）は前の 30 日の観測した日の流れの文で、
 * その日の文ではないので外す（12/14 渡辺さん b：流れは観測した日だけで作る。test/insights/trend-observed.test.ts）。
 */
const dayForecastTexts = (store: unknown, date: string) => withNumber(whole(dayInsights(dayInputOf(store as never, ST, date, TODAY, null, noonOf(TODAY))).filter((i) => i.kind !== "day.trend"), true));
/** 前後 1 か月の順位の候補の文と見出し（集まりに予報が入るかの場面。見出しも同じ印が要る）。 */
const rankTexts = (store: unknown, date: string) =>
  whole(dayInsights(dayInputOf(store as never, ST, date, TODAY, null, noonOf(TODAY))).filter((i) => i.kind.startsWith("day.monthRank")), true);
/** 観測だけの場面（12/14 試験の見直し B：K1 の反対側）：日の行を全部観測にし、今日を先に置く（前後 1 か月の集まりにも予報が入らない）。 */
const LATER = "2027-01-30";
function actualRows(from: string, n: number, over: Record<string, Record<string, unknown>> = {}): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    out[d] = R(d, "actual", over[d] ?? {});
  }
  return out;
}
const observedDayTexts = (store: unknown, date: string) => whole(dayInsights(dayInputOf(store as never, ST, date, LATER, null, noonOf(LATER))));
const pairTexts = (store: unknown, a: string, b: string, typhoon: { target: boolean; compare: boolean } | null = null) => whole(pairInsights(pairInputOf(store as never, ST, a, b, typhoon, TODAY)));
// 雨の行の日の量は、画面（useSummaryLines）と同じく日の主張を渡す（12/15 渡辺さん (a)。渡さないと、資料不足の場面が画面と違う文で通る）。
const summaryTexts = (row: WeatherRow, past: boolean) =>
  summaryLines({ row, hours: [], feelWord: null, nextMin: null, daytime: { from: 516, to: 1045 }, sun: { rise: "6:45", set: "16:59" }, past, rainDay: dayValueClaim(row, ST, "rain") }).map((l) => l.text);

/** 登録：文を作る所と、その所の場面。files は見張りで「登録済み」とみなすファイル。 */
const REGISTRY: { name: string; files: string[]; scenes: () => SentenceScenes }[] = [
  {
    name: "1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）",
    files: ["shared/words/dayInsight.ts", "shared/words/nearGap.ts"],
    scenes: () => {
      const base = rows("2026-10-20", 70);
      return {
        // 予報の日（12/16）：雨の日と、日差しのある寒暖差の大きい日。
        forecast: [
          ...dayForecastTexts(storeWith(FIXED, { ...base, "2026-12-16": R("2026-12-16", "forecast", { rain: 35 }) }), "2026-12-16"),
          ...dayForecastTexts(storeWith(FIXED, { ...base, "2026-12-16": R("2026-12-16", "forecast", { sun: 9.04, max: 25.04, min: 10.06 }) }), "2026-12-16"),
          // 見ている日は実績（12/12 の最高 5.0）で、前後 1 か月の集まりに先の 7 日の予報が入る：順位の文と見出しも「見込み」
          // （12/14 渡辺さん a、段2 完了審査 A の SA-C-03）。順位の候補だけを見る（ほかの文はその日の観測のこと）。
          ...rankTexts(storeWith(FIXED, { ...base, "2026-12-12": R("2026-12-12", "actual", { max: 5.04 }) }), "2026-12-12"),
          // 予報の日の強風（最大風速 20・最大瞬間 30）：「…の見込み。」（x13。12/14 試験の見直し B で場面に足した）。
          ...dayForecastTexts(storeWith(FIXED, { ...base, "2026-12-16": R("2026-12-16", "forecast", { windMax: 20, gust: 30 }) }), "2026-12-16"),
        ],
        // 観測だけの場面：雨の日・日差しの寒暖差の大きい日・いちばん低い日（順位の文と見出し）・強風の日。どれにも「見込み」を付けない。
        observed: [
          ...observedDayTexts(storeWith(FIXED, actualRows("2026-10-20", 102, { "2026-12-10": { rain: 35 } })), "2026-12-10"),
          ...observedDayTexts(storeWith(FIXED, actualRows("2026-10-20", 102, { "2026-12-10": { sun: 9.04, max: 25.04, min: 10.06 } })), "2026-12-10"),
          ...observedDayTexts(storeWith(FIXED, actualRows("2026-10-20", 102, { "2026-12-12": { max: 5.04 } })), "2026-12-12"),
          ...observedDayTexts(storeWith(FIXED, actualRows("2026-10-20", 102, { "2026-12-10": { windMax: 20, gust: 30 } })), "2026-12-10"),
        ],
        // ふつうの場面：過ぎた日と、今日（明日は予報で最高 24・最低 4 の整数。文でも 24.0℃ と書く、P2）。
        // 台風の文（day.typhoon）は呼ぶ側が作った文をそのまま出す（shared/words/dayInsight.ts）。ここでは種類が場面に出ることだけを見る。
        plain: [
          ...dayTexts(storeWith(FIXED, base), "2026-12-10"),
          ...dayTexts(storeWith(FIXED, { ...base, "2026-12-14": R("2026-12-14", "forecast", { max: 24, min: 4 }) }), TODAY),
          ...whole(dayInsights(dayInputOf(storeWith(FIXED, base) as never, ST, "2026-12-10", TODAY, "台風の暴風域に入るおそれがありました。", noonOf(TODAY)))),
        ],
        // 12/10 の最高 22.14、前の日 19.26：表は 22.1 と 19.3 で差 2.8（引いてから丸めると 2.9）。
        diff: { texts: dayTexts(storeWith(FIXED, { ...base, "2026-12-09": R("2026-12-09", "actual", { max: 19.26 }), "2026-12-10": R("2026-12-10", "actual", { max: 22.14 }) }), "2026-12-10"), want: "2.8℃", wrong: "2.9℃" },
        // 12/10 の最低 3.44 は資料不足（気象庁の表の「]」）：文の材料から外す（冷え込みの文に 3.4 を出さない）。
        insufficient: {
          texts: [...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44, quality: { min: "insufficient" } }) }), "2026-12-09"), ...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44, quality: { min: "insufficient" } }) }), "2026-12-10")],
          value: "3.4",
          control: [...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44 }) }), "2026-12-09"), ...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44 }) }), "2026-12-10")],
        },
      };
    },
  },
  {
    name: "比較日の気づき（shared/insights/pair.ts、材料は pairInputOf）",
    files: ["shared/insights/pair.ts"],
    scenes: () => {
      const base = { ...rows("2025-12-01", 30), ...rows("2026-12-01", 30) };
      const wet = { ...base, "2026-12-17": R("2026-12-17", "forecast", { rain: 12.04 }) };
      return {
        // 対象日も比較日も予報（12/17 と 12/24）：雨の違いと週の差。
        forecast: withNumber(pairTexts(storeWith(FIXED, { ...wet, ...Object.fromEntries([-3, -2, -1, 0, 1, 2, 3].map((k) => [addDays("2026-12-24", k), R(addDays("2026-12-24", k), "forecast", { max: 23.04 })])) }), "2026-12-17", "2026-12-24")),
        plain: [
          ...pairTexts(storeWith(FIXED, base), "2026-12-10", "2025-12-10"),
          // 種類を覆う場面（kinds）：日照の違い・祝日の違い・台風の日の違い・値の種類の違い（対象日は予報、比較日は実績）。
          ...pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { sun: 9.04 }), "2025-12-10": R("2025-12-10", "actual", { sun: 0.04 }) }), "2026-12-10", "2025-12-10"),
          ...pairTexts(storeWith(FIXED, { ...rows("2026-11-15", 20) }), "2026-11-23", "2026-11-30"),
          ...pairTexts(storeWith(FIXED, base), "2026-12-10", "2025-12-10", { target: true, compare: false }),
          ...pairTexts(storeWith(FIXED, base), "2026-12-17", "2025-12-17"),
        ],
        // 観測だけの場面：12/10 と前年の 12/10（どちらの前後 7 日も観測）。雨の違いのある組も。
        // 比較日の週が 7 日とも 3.0℃ 高い組（週の差を言い切る文）も入れる。
        observed: [
          ...pairTexts(storeWith(FIXED, base), "2026-12-10", "2025-12-10"),
          ...pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { rain: 12.04 }) }), "2026-12-10", "2025-12-10"),
          ...pairTexts(storeWith(FIXED, { ...base, ...Object.fromEntries([-3, -2, -1, 0, 1, 2, 3].map((k) => [addDays("2025-12-10", k), R(addDays("2025-12-10", k), "actual", { max: 23.04 })])) }), "2026-12-10", "2025-12-10"),
        ],
        // 対象日の雨 8.44 が資料不足：比べの文に出さない。
        insufficient: {
          texts: pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { rain: 8.44, quality: { rain: "insufficient" } }) }), "2026-12-10", "2025-12-10"),
          value: "8.4",
          control: pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { rain: 8.44 }) }), "2026-12-10", "2025-12-10"),
        },
      };
    },
  },
  {
    name: "1 日のまとめの文（src/daySummaryLines.ts summaryLines）",
    files: ["src/daySummaryLines.ts", "shared/words/daySummary.ts"],
    scenes: () => ({
      // 予報の日（12/16）の雨と空・光の行は「見込み」（12/13 渡辺さん a。段2 完了審査 B 4 章の 1）。風・大気の行は段3（一覧の整理のとき）。
      forecast: [R("2026-12-16", "forecast", { rain: 12.6, sun: 9.04 }), R("2026-12-16", "forecast", { rain: 0, sun: 0.4 })].flatMap((row) =>
        summaryLines({ row, hours: [], feelWord: null, nextMin: null, daytime: { from: 516, to: 1045 }, sun: { rise: "6:45", set: "16:59" }, past: false })
          .filter((l) => (l.label === "雨" && /\d/.test(l.text)) || l.label === "空・光")
          .map((l) => l.text),
      ),
      plain: summaryTexts(R("2026-12-10", "actual", { rain: 4.5 }), true),
      // 観測だけの場面：過ぎた日の雨と日照は言い切る。
      observed: summaryTexts(R("2026-12-10", "actual", { rain: 12.6, sun: 9.04 }), true),
      // 前は最高 23.44 の資料不足で確かめていたが、過ぎた日の気温の行は時間ごとの値が無いと「—」で、印が無くても 23.4 は出ない（空振り。
      // 段2 完了審査 A）。雨と日照は日の値を言うので、雨 12.64・日照 7.44 の資料不足で確かめる（対照では 12.6・7.4 が出る）。
      insufficient: {
        texts: summaryTexts(R("2026-12-10", "actual", { rain: 12.64, sun: 7.44, quality: { rain: "insufficient", sun: "insufficient" } }), true),
        value: "12.6",
        control: summaryTexts(R("2026-12-10", "actual", { rain: 12.64, sun: 7.44 }), true),
      },
    }),
  },
  {
    // 予報の値の見出し（今日の札）と予報の日の強風の印は「見込み」。根拠の行の数は表と同じ桁。資料不足は札の側（日の主張の「]」、test/data/insufficient-tiles.test.ts）。
    name: "1 日の概要の札の見出しと根拠の行（shared/words/dayTile.ts）",
    files: ["shared/words/dayTile.ts"],
    scenes: () => {
      const head = (type: "actual" | "forecast") => readSaid(tempHeadSaid(tempHeadOf(R(TODAY, type), ST, TODAY, TODAY, "temp")));
      const storm = (type: "actual" | "forecast") => {
        const s = dayStormOf(R(TODAY, type, { windMax: 20.4, gust: 31 }));
        return s ? readSaid(stormSaid(s)) : "（印が出ない）";
      };
      return {
        forecast: [head("forecast"), storm("forecast")],
        observed: [head("actual"), storm("actual")],
        plain: [monthSpanSaid, inMonthSpanSaid].map((f) => readSaid(f({ lo: -1.26, hi: 22 }))),
      };
    },
  },
  {
    // 段3 の最初の条件 4（12/14）：計画が名指しした差の 1 文。単位は呼ぶ側が渡す（表の単位）。
    name: "グラフの読み取りの差の 1 文（shared/words/dayDiff.ts dayDiffSaid）",
    files: ["shared/words/dayDiff.ts"],
    scenes: () => {
      // 対象日の最高 22.14、比較日 19.26：表は 22.1 と 19.3 で差 2.8（引いてから丸めると 2.9）。
      const d = (future: boolean, ins = false, a = 22.14, b = 19.26, label = "最高気温", unit = "℃") => diffSentence(label, unit, a, b, 1, "比較日", future, undefined, false, ins) ?? "";
      // 今日ここまでの添え書き（restSaid、12/16 指示書 3）：このあとの予報は「予報」と言い、ここまでの観測に「見込み」を付けない。
      const so = (rest: Parameters<typeof restAheadOf>[2]) => diffSentence("最高", "℃", 17.04, 19.26, 1, "比較日", false, undefined, false, false, restAheadOf("max", 17.04, rest, 1)) ?? "";
      return {
        forecast: [d(true), d(true, false, 5.04, 0, "雨", "mm")],
        observed: [d(false), d(false, false, 5.04, 0, "雨", "mm"), so({ from: 23, to: 24, min: 12.04, max: 12.04, complete: true }), so({ from: 6, to: 24, min: 15.04, max: 18.04, complete: true }), so(null)],
        plain: [d(false), d(false, false, 5.04, 0, "雨", "mm"), d(false, false, 20.04, 20.01)],
        diff: { texts: [d(false)], want: "2.8℃", wrong: "2.9℃" },
        // 最高 23.44 が資料不足：差の文に 23.4 を出さない。比較日を 23.41 にして、守りが無ければ「どちらも 23.4℃」と値が文に出る形にする
        // （差だけの文では値が出ず、K4 が空振りする。段2 完了審査 A：1 日のまとめの K4 は空振りだった）。
        insufficient: { texts: [d(false, true, 23.44, 23.41)], value: "23.4", control: [d(false, false, 23.44, 23.41)] },
      };
    },
  },
  {
    // 値 1 つの書き方と見出し。予報の印は部品の側（札の「予報」）、差は無い。資料不足は値を残して「]」を添える（test/data/claims-vs-record.test.ts）。
    name: "1 つの値の「少なくとも」「以下」と、今日ここまでの見出し（shared/words/claimValue.ts、入口 src/claimWords.ts）",
    files: ["shared/words/claimValue.ts"],
    scenes: () => {
      const at = (kind: "fixed" | "lower" | "upper", v: number, marks: object = {}) => ({ value: { kind, v }, marks, conds: {} }) as unknown as Claim;
      return { plain: [...(["fixed", "lower", "upper"] as const).flatMap((k) => [claimValueText(at(k, 12.06), 1, "℃"), claimValueText(at(k, 12.06, { insufficient: true }), 1)]), dayMaxHead("高知", at("lower", 12.06, { soFar: true })), dayMaxHead("高知", at("fixed", 12.06))] };
    },
  },
  {
    // 12/24：今日の答えの札を状態から作る形にしたので、diffSentence とは別に登録する。
    name: "今日の答えの文と札（shared/words/todayPair.ts）",
    files: ["shared/words/todayPair.ts"],
    scenes: () => {
      // 今日 12/13 と前年の同じ日付。最高 22.14 と 19.26 は、表が 22.1 と 19.3 で差 2.8（引いてから丸めると 2.9）。
      const cards = (type: "forecast" | "actual", over: Record<string, unknown> = {}, b: Record<string, unknown> = {}) =>
        todayText(TODAY, { row: R(TODAY, type, { max: 22.14, min: 5.04, rain: 5.04, ...over }), state: "ready" }, { row: R("2025-12-13", "actual", { max: 19.26, min: 3.04, rain: 0, ...b }), state: "ready" }).cards;
      const says = (...a: Parameters<typeof cards>) => cards(...a).map((c) => c.say);
      const tiles = (...a: Parameters<typeof cards>) => cards(...a).map((c) => `${c.label} ${c.value}${c.unit ?? ""} ${c.delta ?? ""} ${c.note}`);
      const ins = { max: 23.44, quality: { max: "insufficient" } };
      return {
        forecast: [...says("forecast"), ...tiles("forecast")],
        observed: [...says("actual"), ...tiles("actual"), ...says("forecast", { rain: null, observed: { upTo: 12, max: { n: 12 }, min: { n: 5 } } }, { rain: null })],
        plain: [...says("actual"), ...tiles("actual")],
        diff: { texts: says("actual"), want: "2.8℃", wrong: "2.9℃" },
        // 最高 23.44 が資料不足、前年が 23.41：守りが無ければ「どちらも 23.4℃」と値が文と札に出る。
        insufficient: { texts: [...says("actual", ins, { max: 23.41 }), ...tiles("actual", ins, { max: 23.41 })], value: "23.4", control: says("actual", { max: 23.44 }, { max: 23.41 }) },
      };
    },
  },
  {
    // 12/24：今日のページの札の見出しと添え書き。気象の値を言うのは昼の長さ（計算）だけで、予報・差・資料不足の場面は無い。
    name: "今日のページの札の見出しと添え書き（shared/words/todayBoard.ts）",
    files: ["shared/words/todayBoard.ts"],
    scenes: () => ({ plain: [DECK_HEAD, FLOW_HEAD, flowLinesSaid(null), flowLinesSaid(DAY_MEAN), ...Object.values(DAY_LABEL), dayLengthSaid(9.96), DAY_MEAN, AHEAD_WAIT].map(readSaid) }),
  },
  {
    // 2026-12-29：空気がよく乾いた日。値は最小湿度と実効湿度だけ。
    name: "空気がよく乾いた日（shared/words/dryDay.ts、状態は shared/claims/dryDay.ts）",
    files: ["shared/words/dryDay.ts"],
    scenes: () => {
      const texts = (type: "actual" | "forecast") => {
        const d = dryDayOf(R(TODAY, type, { humidity: 50, humidityMin: 30.4 }), Array.from({ length: DRY_LINES.days }, () => R("2025-12-13", "actual", { humidity: 50 })))!;
        return [[drySaid(d), dryWhySaid(d)].map(readSaid).join("、")];
      };
      return { plain: texts("actual"), observed: texts("actual"), forecast: texts("forecast") };
    },
  },
  {
    // 12/28：体感が変わったわけ。体感の差は文に書かず（図と表の数）、文の数は実際の値と時間。
    name: "体感が変わったわけ（shared/words/feelReason.ts、状態は shared/claims/feelReason.ts）",
    files: ["shared/words/feelReason.ts"],
    scenes: () => {
      const hours = (date: string, type: "actual" | "forecast", o: Record<string, unknown>) => Array.from({ length: 24 }, (_, i) => ({ ...R(date, type, { temp: 13.04, humidity: 50, wind: 3.04, rain: 0, sun: i > 6 && i < 17 ? 1 : 0, ...o }), n: i + 1 }) as WeatherRow);
      const texts = (after: WeatherRow[]) =>
        feelReasonOf(ST, TODAY, hours(addDays(TODAY, -1), "actual", {}), after)!.bands.flatMap((b) =>
          isGap(b) ? [] : (["sun", "shade"] as const).map((e) => { const t = valueSaid("temp", b.values.temp); return [...feelSaid(b[e].say, e === "shade", b.over), spanSaid(b), t.after, t.unit].map(readSaid).join(""); }));
      const steps = (after: WeatherRow[], pair: "yesterday" | null = null) =>
        feelStepsOf(ST, TODAY, hours(addDays(TODAY, -1), "actual", {}), after)!.bands.flatMap((b) =>
          isGap(b) ? [] : (["sun", "shade"] as const).map((e) => { const t = valueSaid("temp", b.values.temp, true); return [...stepSaid(b[e].say, b.base!, e === "shade", b.over, pair), spanSaid(b, pair), t.after, t.unit].map(readSaid).join(""); }));
      // 選んだ 2 日の比べ（「比べる」のページ）
      const pairs = (after: WeatherRow[]) =>
        feelReasonOf(ST, TODAY, hours(addDays(TODAY, -1), "actual", {}), after)!.bands.flatMap((b) =>
          isGap(b) ? [] : (["sun", "shade"] as const).map((e) => { const t = valueSaid("temp", b.values.temp); return [...daysSaid(b[e].say, "sameDate", e === "shade", b.over), spanSaid(b, "sameDate"), t.after, t.unit].map(readSaid).join(""); }));
      const cold = { temp: 6.04, sun: 0 };
      // 朝は暖かく、昼過ぎは寒い日：はじめの一言が対比になる
      const split = (type: "actual" | "forecast") => {
        const r = feelReasonOf(ST, TODAY, hours(addDays(TODAY, -1), "actual", {}), hours(TODAY, type, {}).map((x) => ({ ...x, sun: x.n > 6 && x.n < 18 ? 1 : 0, temp: x.n < 9 ? 20.04 : x.n > 11 && x.n < 16 ? 5.04 : 13.04 }) as WeatherRow))!;
        const at = (id: string) => r.bands.flatMap((b) => (b.id === id && !isGap(b) ? [b] : []))[0]!;
        return [...contrastSaid(r.head.sun.contrast!, r.head.sun.band, false, at(r.head.sun.band).over), spansSaid(at("morning"), at("noon"))].map(readSaid).join("");
      };
      const [seen, ahead] = [[...texts(hours(TODAY, "actual", cold)), split("actual"), ...steps(hours(TODAY, "actual", cold)), ...steps(hours(TODAY, "actual", cold), "yesterday"), ...pairs(hours(TODAY, "actual", cold))], [...texts(hours(TODAY, "forecast", cold)), split("forecast"), ...steps(hours(TODAY, "forecast", cold)), ...pairs(hours(TODAY, "forecast", cold))]];
      return { plain: seen, observed: seen, forecast: ahead };
    },
  },
  {
    // 12/30：風をよけられる日なたの一言。文の数は時間だけ。
    name: "風をよけられる日なた（shared/words/cozySun.ts、状態は shared/claims/cozySun.ts）",
    files: ["shared/words/cozySun.ts"],
    scenes: () => {
      const texts = (over: boolean, forecast: boolean) => { const c = { from: 11, to: 15, over, forecast }; return [[...cozySaid(c), cozyWhenSaid(c)].map(readSaid).join("")]; };
      return { plain: texts(true, false), observed: texts(true, false), forecast: texts(false, true) };
    },
  },
  {
    // 12/30：体感の一日の流れ。文に数は無い。過ぎた区間は「はず」、予報の区間は「感じられそう」で、要因を言わない。
    name: "体感の一日の流れ（shared/words/feelFlow.ts、状態は shared/claims/feelFlow.ts）",
    files: ["shared/words/feelFlow.ts"],
    scenes: () => {
      const base = addDays(TODAY, -1);
      const day = (date: string, type: "actual" | "forecast", temp: (n: number) => number) => Array.from({ length: 24 }, (_, i) => ({ ...R(date, type, { humidity: 50, wind: 3.04, rain: 0, sun: i > 6 && i < 17 ? 1 : 0, temp: temp(i + 1) }), n: i + 1 }) as WeatherRow);
      const before = day(base, "actual", () => 13.04);
      const texts = (type: "actual" | "forecast") =>
        [(n: number) => (n < 18 ? 18.04 : 6.04), (n: number) => (n > 11 && n < 16 ? 4.04 : 13.04), () => 13.04, (n: number) => (n < 9 ? 20.04 : n > 11 && n < 16 ? 5.04 : 13.04)].flatMap((temp) => {
          const after = day(TODAY, type, temp);
          const flows = feelFlowsOf({ station: ST, base, target: TODAY, before, after }, feelReasonOf(ST, TODAY, before, after)!);
          // 予報の時間帯には、文のすぐ下の図に「見込み」と書く
          return (["sun", "shade"] as const).map((e) => [...flowSaid(flows[e], e, null).lines, ...(type === "forecast" ? [FLOW_AHEAD] : [])].map(readSaid).join(""));
        });
      return { plain: texts("actual"), observed: texts("actual"), forecast: texts("forecast") };
    },
  },
  {
    // 段3 の最初の条件 4（12/14）：月の報告の目立った日（第7版 3 章 4 の急ぐ所）。材料は月の行（資料不足は standoutsOf が外す）。
    name: "月の報告の目立った日（src/monthReport.ts standoutsOf・standoutText）",
    files: ["src/monthReport.ts"],
    scenes: () => {
      const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
      const md = (x: string) => `${+x.slice(5, 7)}/${+x.slice(8)}`;
      const texts = (rows: WeatherRow[]) => standoutsOf(rows, days).map((s) => standoutText(s, md)).filter(Boolean);
      const base = days.map((d, i) => R(d, "actual", { max: 18.04 + i * 0.5, min: 8.06 + (i % 3), rain: i === 4 ? 12.04 : 0 }));
      return {
        observed: texts(base),
        plain: texts(base),
        // 11/7 の最高 30.44 は資料不足：いちばん暑い日に選ばず、文に 30.4 を出さない。
        insufficient: {
          texts: texts(base.map((r, i) => (i === 6 ? R(r.date, "actual", { max: 30.44, min: 8.06, rain: 0, quality: { max: "insufficient" } }) : r))),
          value: "30.4",
          control: texts(base.map((r, i) => (i === 6 ? R(r.date, "actual", { max: 30.44, min: 8.06, rain: 0 }) : r))),
        },
      };
    },
  },
  {
    // 欠けた日と理由（12/23 段5）。言うのは日数・日付・理由だけで、値は言わない（値を受け取らないので K4 の対照は作れない）。
    name: "月・年の概要の欠けた日と理由（src/gapWords.ts gapLine・gapMore）",
    files: ["src/gapWords.ts"],
    scenes: () => {
      const days = Array.from({ length: 5 }, (_, i) => `2026-11-0${i + 1}`);
      const rows = days.map((d, i) => R(d, "actual", { max: 20.04, min: 8, temp: 14, rain: 0, sun: 5, ...(i === 2 ? { quality: { max: "insufficient" } } : {}) }));
      const groups = gapGroups(days, rows, { temp: days, max: days.filter((_, i) => i !== 2), min: days, rain: days, sun: days }, () => false, "2026-12-23");
      const texts = [gapLine(groups), ...gapMore(groups)];
      return { observed: texts, plain: texts };
    },
  },
  {
    // 段3 の最初の条件 4（12/14）：発表と実績の結論の文（第7版 3 章 4 の急ぐ所）。予報の値は気象庁の整数なので、引いてから丸めても表の差と
    // 同じになり、差の場面（K3）は作れない。資料不足は呼ぶ側が実績を渡す前に外す（この関数は品質を受けない）ので K4 も当てない。
    // 先の日（予報がどう動いたか）は発表そのものを言う文で、値を事実として言わないので K1 の予報の場面も当てない。
    name: "発表と実績の結論の文（shared/insights/issue.ts issueInsights）",
    files: ["shared/insights/issue.ts"],
    scenes: () => {
      const slot = (word: string, max: number, min: number) => ({ word, kind: "VPFD51" as const, max, min });
      const x = (o: Partial<IssueInput>): IssueInput => ({ when: "past", slots: [slot("3日前17時", 17, 8), slot("2日前17時", 18, 9), slot("前日17時", 20, 10)], focus: slot("前日17時", 20, 10), actual: { max: 22.14, min: 9.36 }, actualMaxOf: { VPFD51: 22.14 }, soFar: null, changes: { temp: 1, rain: 0, pairs: 3 }, ...o });
      const t = (o: Partial<IssueInput>) => whole(issueInsights(x(o)));
      return {
        observed: t({}),
        // 今日は 15 時を過ぎてから「ここまでの実績」を言う（issue.soFar）。過ぎた日は発表が 3 つ以上で「いちばん近かった発表」（issue.closest）。
        plain: [...t({}), ...t({ when: "today", actual: null, soFar: { upTo: 16, max: 21.06 } }), ...t({ when: "ahead", actual: null })],
      };
    },
  },
  {
    // 12/24：空気質の文を状態と言葉の層に分けて登録した。元は 1 時間ごとの CAMS と介良局の値で、品質の印も差も無いので K3・K4 は当てない。
    // 数字を並べる文（airSummaryText）とひとことの予測は「CAMS の予測」「CAMS」と言うので、K1 の予報の場面は要点の文だけ。
    name: "空気質のまとめの 1 行とひとこと（shared/words/airSummary.ts・airVerdict.ts）",
    files: ["shared/words/airSummary.ts", "shared/words/airVerdict.ts"],
    scenes: () => {
      const usual = { from: "2026-11-13", to: "2026-12-12", items: { pm2_5: { n: 720, q: [3, 10, 14, 18] as [number, number, number, number] }, dust: { n: 720, q: [0, 2, 5, 10] as [number, number, number, number] } }, days: { pm2_5: { n: 30, p90: 12 }, dust: { n: 30, p90: 6 } } };
      const hours = (pm: number, dust: number, n = 24) => Array.from({ length: n }, (_, h) => ({ h, pm2_5: pm, pm10: null, dust: h === 13 ? dust : 1, aod: null }));
      const gist = (kind: "past" | "forecast") => [airGistText({ kind, hours: hours(8, 1), usual })!, airGistText({ kind, hours: hours(40.4, 20.4), usual })!, airGistText({ kind, hours: hours(8, 20.4, 15), usual })!];
      const vis = Array.from({ length: 24 }, (_, i) => ({ ...R(TODAY, "actual", { visibility: i < 9 ? 3 : 20 }), n: i + 1 }) as unknown as WeatherRow);
      const facts = verdictText({ hours: hours(40.4, 20.4), usual }, null, vis).facts.flatMap((f) => [f.text, f.who]);
      return {
        forecast: gist("forecast"),
        observed: gist("past"),
        plain: [airSummaryText({ kind: "past", hours: hours(8, 20.4), usual })!, airSummaryText({ kind: "forecast", hours: hours(8, 1, 12) })!, ...facts, verdictText(null, null, null).quiet!, measuredLabel({ n: 21 }, true), measuredMissing(TODAY, "2026-12-12 22")],
      };
    },
  },
  {
    // 1978 年からの順位の札（12/28）。過ぎた日だけなので予報の場面は無く、差は言わない（K3）。昨日の値が無い日は札ごと出ない（K4 の代わりに test/data/since-rank-card.test.ts の SR6）。
    name: "1978 年からの順位の札（shared/words/sinceRank.ts、図の字は shared/words/plotDay.ts）",
    files: ["shared/words/sinceRank.ts", "shared/words/plotDay.ts"],
    scenes: () => {
      const past = (o: Partial<PastDay>): PastDay[] => {
        const out: PastDay[] = [];
        for (let d = "1978-01-01"; d < TODAY; d = addDays(d, 1)) out.push({ date: d, max: 15, min: 5, rain: 3, sun: null, from: "table", ...(d === addDays(TODAY, -1) ? o : {}) });
        return out;
      };
      const f = (o: Partial<PastDay>) => ({ today: dayOf(TODAY), station: stationIdOf(ST)!, now: clockOf(noonOf(TODAY)), recent: [], hours: [], nights: [], ten: [], ahead: [], past: past(o) });
      const say = (o: Partial<PastDay>) => [sinceMax(f(o)), sinceMin(f(o)), sinceRain(f(o))].flatMap((c) => (c ? [readSaid(c.main) + c.more.map(readSaid).join(""), ...c.basis.map(readSaid)] : []));
      const all = [...say({ max: 21, min: 9, rain: 85 }), ...say({ max: 8, min: -2, rain: 4 }), ...say({ max: 15.1, min: 5.2, from: "quick" })];
      return { observed: all, plain: [...all, readSaid(yearDotDegreeSaid(21)), readSaid(yearDotRainSaid(85))] };
    },
  },
  {
    // いつもと違う時間に出た日の札（12/29）。過ぎた日だけなので予報の場面は無く、差の数は言わない（K3）。10 分ごとの値が 1 つでも無い日は札ごと出ない（K4 の代わりに test/data/edge-time-card.test.ts の ET5）。
    name: "いつもと違う時間に出た日の札（shared/words/edgeTimeCard.ts、図の字は shared/words/plotDay.ts）",
    files: ["shared/words/edgeTimeCard.ts"],
    scenes: () => {
      const say = (max: string, min: string) => {
        const ten = [{ date: addDays(TODAY, -1), temps: Array.from({ length: 144 }, () => 12), max: { v: 15.2, at: max }, min: { v: 6, at: min } }];
        const f = { today: dayOf(TODAY), station: stationIdOf(ST)!, now: clockOf(noonOf(TODAY)), recent: [], hours: [], nights: [], ten, ahead: [], past: [] };
        return [edgeMax(f), edgeMin(f)].flatMap((c) => (c ? [readSaid(c.main) + c.more.map(readSaid).join(""), ...c.basis.map(readSaid)] : []));
      };
      const all = [...say("01:34", "23:00"), ...say("02:00", "22:05")];
      return { observed: all, plain: [...all, readSaid(degreeSaid(6))] };
    },
  },
  {
    // 夜の冷え方の札（12/29）。過ぎた夜だけなので予報の場面は無く、下がりはいつも正の数（K3）。1 時間でも値が無ければ札ごと出ない（K4 の代わりに test/data/night-fall-card.test.ts の NF4）。
    name: "夜の冷え方の札（shared/words/nightFallCard.ts、図の字は shared/words/plotDay.ts）",
    files: ["shared/words/nightFallCard.ts"],
    scenes: () => {
      const say = (low: number) => {
        const nights = Array.from({ length: 32 }, (_, i) => i).flatMap((ago) => Array.from({ length: 24 }, (_, i) => ({ date: addDays(TODAY, -ago), n: i + 1, type: "actual", provider: "JMA-recent", raw: {}, quality: {}, temp: i === 5 ? (ago ? 10 : low) : 15 }) as WeatherRow));
        const c = nightFall({ today: dayOf(TODAY), station: stationIdOf(ST)!, now: clockOf(noonOf(TODAY)), recent: [], hours: [], nights, ten: [], ahead: [], past: [] });
        return c ? [readSaid(c.main) + c.more.map(readSaid).join(""), ...c.basis.map(readSaid)] : [];
      };
      const all = [...say(5.5), ...say(-2)];
      return { observed: all, plain: [...all, readSaid(hourDegreeSaid(7, -2)), readSaid(nightSourceSaid)] };
    },
  },
  {
    // 寒暖差・日照・湿りの端の日の札（12/29）。過ぎた日だけなので予報の場面は無く、寒暖差はいつも正の数（K3）。値が無い日は札ごと出ない（K4 の代わりに test/data/spread-card.test.ts の SP5）。
    name: "寒暖差・日照・湿りの端の日の札（shared/words/spreadCard.ts、図の字は shared/words/plotDay.ts）",
    files: ["shared/words/spreadCard.ts"],
    scenes: () => {
      const say = (max: number, sun: number, dew: number) => {
        const hours = Array.from({ length: 24 }, (_, i) => ({ date: addDays(TODAY, -1), n: i + 1, type: "actual", provider: "JMA-recent", raw: {}, quality: {}, dew }) as WeatherRow);
        const f = { today: dayOf(TODAY), station: stationIdOf(ST)!, now: clockOf(noonOf(TODAY)), recent: [], hours, nights: [], ten: [], ahead: [], past: [{ date: addDays(TODAY, -1), max, min: 0, rain: 0, sun, from: "table" as const }] };
        return [spreadRange(f), spreadSun(f), spreadDew(f)].flatMap((c) => (c ? [readSaid(c.main) + c.more.map(readSaid).join(""), ...c.basis.map(readSaid)] : []));
      };
      const all = [...say(25, 14.2, 28), ...say(0.5, 14.2, -20)];
      return { observed: all, plain: [...all, readSaid(yearDotHoursSaid(9.9))] };
    },
  },
  {
    // 昨日の雨の降り方の札（12/29）。過ぎた日だけなので予報の場面は無く、差は言わない（K3）。1 時間でも値が無い日は札ごと出ない（K4 の代わりに test/data/rain-shape-card.test.ts の RC4）。
    name: "昨日の雨の降り方の札（shared/words/rainShapeCard.ts、図の字は shared/words/plotDay.ts）",
    files: ["shared/words/rainShapeCard.ts"],
    scenes: () => {
      const say = (vs: number[]) => {
        const hours = [2, 1].flatMap((ago) => Array.from({ length: 24 }, (_, i) => ({ date: addDays(TODAY, -ago), n: i + 1, type: "actual", provider: "JMA-recent", provisional: true, raw: {}, quality: {}, rain: ago === 1 ? (vs[i - 9] ?? 0) : 0 }) as unknown as WeatherRow));
        const c = rainShape({ today: dayOf(TODAY), station: stationIdOf(ST)!, now: clockOf(noonOf(TODAY)), recent: [], hours, nights: [], ten: [], ahead: [], past: [] });
        return c ? [readSaid(c.main) + c.more.map(readSaid).join(""), ...c.basis.map(readSaid)] : [];
      };
      const all = [[5, 5, 5, 5], [1, 2, 4, 6, 8], [8, 6, 4, 2, 1], [1, 12.5, 1], [1, 1, 7, 9, 8, 1], [2, 3, 5, 5, 8, 7, 4, 2], [2, 3, 8, 3, 2, 2, 3, 8, 3, 2]].flatMap(say);
      return { observed: all, plain: [...all, readSaid(hourTopSaid(12.5, "only")), readSaid(hourTopSaid(8, "top"))] };
    },
  },
  {
    // 雨の降り方（12/23）。差は言わない（K3 は当てない）。1 時間でも資料不足なら「分かっている N 時間」とだけ言い、量を言わない（K4）。
    name: "雨の降り方（shared/words/rainShape.ts rainShapeWords）",
    files: ["shared/words/rainShape.ts"],
    scenes: () => {
      const say = (vs: number[], type: "actual" | "forecast", o: (n: number) => Record<string, unknown> = () => ({})) => {
        const hours = Array.from({ length: 24 }, (_, i) => ({ date: TODAY, n: i + 1, type, provider: "JMA", raw: {}, quality: {}, rain: vs[i - 9] ?? 0, ...o(i + 1) }) as unknown as WeatherRow);
        const r = rainShapeOf({ station: ST, date: TODAY, frame: { s: 0, e: 24 }, nowH: type === "forecast" ? 0 : 24, rows: hours });
        return r.kind === "ok" ? rainShapeWords(r, { baseDate: TODAY }).map(readSaid) : [];
      };
      // 9 時から：無し・弱い・短い・同じ強さ・強まる・弱まる・1 時間に集中・3 時間に集中・ピーク・山 2 つ・途中で弱まる・2 回・降ったりやんだり
      const all = [[], [0.3, 0.4], [1.26, 2], [5, 5, 5.24, 5], [1, 2, 4, 6, 8], [8, 6, 4, 2, 1], [1, 12.34, 1], [1, 1, 7, 9, 8, 1], [2, 3, 5, 5, 8, 7, 4, 2], [2, 3, 8, 3, 2, 2, 3, 8, 3, 2], [1, 2, 0, 1], [1, 2, 0, 0, 0, 1], [1, 0, 1, 0, 1]];
      const bad = (q: boolean) => say([1, 12.34, 1], "actual", (n) => (q && n === 11 ? { quality: { rain: "insufficient" } } : {}));
      return {
        forecast: all.flatMap((v) => say(v, "forecast")),
        observed: all.flatMap((v) => say(v, "actual")),
        plain: all.flatMap((v) => say(v, "actual")),
        insufficient: { texts: bad(true), value: "12.3", control: bad(false) },
      };
    },
  },
  {
    // 雨雲レーダー（12/24）。値でなく画像の色から読んだ段で言うので、差（K3）と資料不足の値（K4）は当てない。段の幅（「1〜5mm/h」「10〜20mm」）は
    // 気象庁の色の段の定義の数で、表の値ではないので、桁（K2）の場面には帯の上の字を入れない（段の字は test/words/rain-radar.test.ts が確かめる）。
    // 雨の見込みの言葉（12/25）は、雨があれば 1 行目が「◯の見込み」なので、K1 の予報の場面に入れる。
    name: "雨雲レーダーの短い言葉と、雨の見込みの言葉（shared/words/rainRadar.ts・rainOutlook.ts）",
    files: ["shared/words/rainRadar.ts", "shared/words/rainOutlook.ts"],
    scenes: () => {
      const now = "20261213030000"; // 12:00
      const ms = Date.UTC(2026, 11, 13, 3, 0);
      const f = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: now, member: "none", validtime: `${m}` });
      const frames = [f(0, "obs"), ...Array.from({ length: 12 }, (_, i) => f((i + 1) * 5, "nowcast"))];
      const hours = [120, 180, 240].map((m) => f(m, "hourly"));
      const lv = (at: (m: number) => Level) => new Map([...frames, ...hours].map((x) => [frameKey(x), at(x.m)]));
      const brief = (at: (m: number) => Level) => radarBrief(now, frames, hours, lv(at), ms);
      const ahead = (at: (m: number) => Level) => rainOutlookText(now, frames, hours, lv(at), ms).say.split("／");
      const wet = [(m: number) => (m >= 30 && m < 45 ? 3 : -1), (m: number) => (m === 180 ? 2 : -1)];
      const dry = [() => -1, (m: number) => (m === 30 ? "missing" : -1)] as ((m: number) => Level)[];
      return { forecast: wet.flatMap((at) => [brief(at), ahead(at)[0]!]), observed: [brief(() => 1)], plain: [...dry, ...wet].flatMap((at) => [brief(at), ...ahead(at)]) };
    },
  },
  {
    // 段3 の最初の条件 4（12/14）：今日のまとめの「ここまで・このあと」の言葉（第7版 3 章 4 の急ぐ所）。材料は今日の時間ごとの行。
    // 雨・風の言葉は「Xmm の予報」と予報の言葉で言うので、K1 の予報の場面（「見込み」）には入れず、桁（K2）だけを見る。
    // 資料不足は時間ごとの行の印を見ない作り（このあとは時間の値。12/16 B02 から日の値を入れない）なので、K4 は当てない（日の行の資料不足は日の画面の側）。
    name: "今日のまとめの「ここまで・このあと」（src/todaySplit.ts restWord）",
    files: ["src/todaySplit.ts", "shared/words/todaySplit.ts", "shared/words/nextMorning.ts"],
    scenes: () => {
      const hourRows = (temps: number[], obsUpTo: number, rain: (n: number) => number = () => 0) =>
        temps.map((temp, i) => ({ date: TODAY, n: i + 1, type: i + 1 <= obsUpTo ? "actual" : "forecast", provider: "JMA", raw: {}, quality: {}, temp, rain: rain(i + 1) }) as unknown as WeatherRow);
      const say = (rows: WeatherRow[], group: "temp" | "rainwind", day = { max: null as number | null, min: null as number | null }, nextMin: NextLow | null = null, nowTemp: number | null = null) => {
        const sp = splitToday(rows);
        return sp ? [restWord(shownOf(sp), group, nextMin, nowTemp)].filter(Boolean) : [];
      };
      const temps = Array.from({ length: 24 }, (_, i) => 10.06 + Math.sin(((i - 8) / 24) * Math.PI * 2) * 5);
      const sentencesOf = (w: string[]) => w.join("").split("。").filter(Boolean).map((x) => `${x}。`);
      return {
        // 12/16 B02 から、気温の言葉は「今日ここまでの最高は…℃（観測）。このあと（…時）は …℃ の見込み（予報）」の 2 文。
        // 文ごとに場面を分ける：「このあと」の文は予報の場面（「見込み」が要る）、「今日ここまで」の文は観測だけの場面（付けない）。
        forecast: sentencesOf(say(hourRows(temps, 10), "temp")).filter((x) => x.startsWith("このあと")),
        observed: sentencesOf(say(hourRows(temps, 18), "temp")).filter((x) => x.startsWith("今日ここまで")),
        plain: [
          // 明日の朝は 2 つの言い方（今の観測が明日の最低より高い → 下がりそう、同じか低い → 予報の値だけ。shared/nextMorning.ts、12/16）
          ...say(hourRows(temps, 10), "temp", { max: 18.04, min: 5.06 }, { v: 4, text: "4.0" }, 11.7),
          ...say(hourRows(temps, 10), "temp", { max: 18.04, min: 5.06 }, { v: 12, text: "12.0" }, 11.7),
          ...say(hourRows(temps, 18), "temp", { max: 14.06, min: 5.06 }),
          ...say(hourRows(temps, 10, (n) => (n > 12 ? 1.26 : 0)), "rainwind"),
        ],
      };
    },
  },
];

describe(`層 2 ${SENTENCES.name}（文の登録）`, () => {
  for (const r of REGISTRY)
    it(`${r.name}：${SENTENCES.checks.length} つの確かめ`, () => {
      const errors = checkSentences(r.scenes());
      // 文は長いので、外れた所をそのまま知らせる（expect の比べは途中で切られる）。
      if (errors.length) throw new Error(errors.join("\n"));
    });
});

// 見張り：数と単位を文に埋める所（段3 の最初の条件 4：単位の表から作る。前は ℃・mm の直書きだけを探していた。SA-C-06）。
// 拾う形：テンプレートの ${…} のすぐ後に単位の表（DIGIT_UNITS）の単位か、単位の変数（${unit} など）。単位の表の「h」「%」は CSS の
// 長さにも当たるので、その行に日本語の字があるときだけ文と見る（℃・mm は前と同じく行を問わない）。
const SITES = join(__dirname, "sentence-sites.json");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const UNIT_AFTER = new RegExp(`\\$\\{[^}]*\\}(?:${DIGIT_UNITS.map(esc).join("|")}|\\$\\{[^}]*(?:unit|Unit|u)\\})`);
const ALWAYS = /\$\{[^}]*\}(℃|mm)/;
const JP = /[ぁ-んァ-ヶ一-龠]/;
/** 数と単位を文に埋める行がある（コメントは除く）。 */
const embedsNumber = (src: string) => src.split("\n").some((l) => ALWAYS.test(l) || (UNIT_AFTER.test(l) && JP.test(l.replace(/\/\/.*$/, ""))));
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}
type Site = { area: "画面の文" | "β・試作" | "管理" | "文でない"; when: string; why: string };
const AREAS = ["画面の文", "β・試作", "管理", "文でない"];
describe("場面が気づきの種類を覆う（kinds。段3 の最初の条件 4）", () => {
  it("種類の表（shared/insights/roles.ts INSIGHT_KINDS）のどの種類も、どれかの場面に出ている", () => {
    for (const r of REGISTRY) r.scenes();
    const missing = INSIGHT_KINDS.filter((k) => !SEEN.has(k));
    if (missing.length) throw new Error(`場面に出ない種類：${missing.join("・")}`);
  });
});

describe("見張りの拾い方そのもの（見張りの確かめ）", () => {
  // 答えは手で書いた。単位の表の単位ごとに、文の形なら拾い、CSS の長さなら拾わない。
  it("単位の表のどの単位も、文の形なら拾う", () => {
    const miss = DIGIT_UNITS.filter((u) => !embedsNumber(`const t = \`雨は \${v}${u} でした\`;`));
    if (miss.length) throw new Error(`拾わない単位：${miss.join("・")}`);
  });
  it("単位が変数の差の 1 文（chartDiff の形）も拾う", () => {
    if (!embedsNumber("return `${label}は${who}より ${formatNumber(d, digits)}${unit} 高い`;")) throw new Error("単位が変数の形を拾わない");
  });
  it("CSS の長さ（日本語の無い行の % や h）は拾わない", () => {
    if (embedsNumber("const w = `${pct}%`; const h = `${n}h`;")) throw new Error("CSS の長さを文と見た");
  });
  it("コメントの中の日本語だけでは文と見ない", () => {
    if (embedsNumber("const w = `${pct}%`; // 幅の割合")) throw new Error("コメントの日本語で文と見た");
  });
});

describe("文の登録の見張り（登録し忘れを落とす）", () => {
  const list = JSON.parse(readFileSync(SITES, "utf8")) as { max: number; sites: Record<string, Site> };
  const listed = list.sites;
  const registered = new Set([...REGISTRY.flatMap((r) => r.files), ...UI_REGISTERED]);
  const hits = ["src", "shared", "worker"].flatMap(files).filter((p) => embedsNumber(readFileSync(p, "utf8"))).map((p) => p.replace(/\\/g, "/"));
  it("数と単位を文に埋める所は、登録したか、理由つきで一覧に載っている", () => {
    const missing = hits.filter((f) => !registered.has(f) && !listed[f]);
    if (missing.length) throw new Error(`登録も一覧も無い：${missing.join("、")}`);
  });
  it("一覧に載せた所は今もある（消えた・登録した所は一覧から外す）", () => {
    const stale = Object.keys(listed).filter((f) => !hits.includes(f) || registered.has(f));
    if (stale.length) throw new Error(`一覧から外す：${stale.join("、")}`);
  });
  it("一覧のどの行にも、どこに出る文か・いつ登録するか・何の文かがある", () => {
    const bad = Object.entries(listed).filter(([, v]) => !AREAS.includes(v.area) || !v.when || !v.why).map(([f]) => f);
    if (bad.length) throw new Error(`欄が足りない：${bad.join("、")}`);
  });
  it("一覧は増やさない（max。登録したら外して max も下げる）", () => {
    const n = Object.keys(listed).length;
    if (n > list.max) throw new Error(`一覧が ${n} 行（上限 ${list.max}）`);
    if (n < list.max) throw new Error(`一覧が ${n} 行に減った。max を ${n} に下げる（ラチェット）`);
  });
});
