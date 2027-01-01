// @vitest-environment jsdom
// 差や比べの文を作る所の登録（12/15 再審査 3 回目の傾向 1、計画の順 2。工程表 rd-20）。登録した所に、共通の確かめ（packages/comparisons.ts の A・B）を当てる。
// 場面の入力はどの所も同じ：
//   A 今日ここまで：今日 12/13、予報 15℃、9 時 20℃・13 時 17℃ の観測（test/data/chart-today-lead.test.ts と同じ）。今日ここまでの最高は 20.0℃。
//     相手（昨日・先週の日曜・前年同曜日 2025/12/14）は 24℃（今日より高い：差 4.0）と 12℃（今日より低い：差 8.0）の 2 つ。
//   B 資料不足：12/12 の最高 17.5・雨 7.5 が資料不足（「]」）。相手（前後の日・前年同曜日 2025/12/13）は最高 13.0・雨 3.0。どちらも差は 4.5。
// 所ごとに、今日の最高（B は最高と雨）と相手を比べて言う文・行を、画面と同じ入口（部品を描く・insightInput.ts）から取り出して渡す。
// 決まりは手で書いた（今の出力を写していない）。手の決まりと今の出力が違う所は it.fails で固定し、PR のコメントに書いた（直すのはメイン）。
// 見張り：差を作る関数を呼ぶファイルは、登録するか、NOT_REGISTERED に理由つきで載せる（test/quality/sentences.test.ts と同じ形）。
import { nameFor, say } from "../../shared/said";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import { LINE_OFF } from "../../src/lineup";
import { dayInsights } from "../../shared/insightText";
import { pairInsights } from "../../shared/insights";
import type { Insight } from "../../shared/insights/types";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf, pairInputOf } from "../../src/data/insightInput";
import { overlayObserved } from "../../src/data/observed";
import { METRICS } from "../../src/metrics";
import { checkInsufficient, checkSoFar, COMPARISONS, type ComparisonScenes } from "../support/packages/comparisons";
import { accName } from "../support/accName";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";
import { noonOf } from "../support/x1";

// 今日のページの配置（TodayBoard）は平年値を読む（札の帯）。台帳は文を見るので、平年値は無しで描く。
vi.mock("../../src/data/normals", () => ({ useNormals: () => null }));
vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }), useAirDays: () => new Map() }));
// test/quality の型の確かめ（tsconfig）は jsx を読まないので、部品（.tsx）は名前を式で作って読み込む（型は見ない。描いた文字で確かめる）。
const part = async (name: string) => (await import(/* @vite-ignore */ `../../src/ui/${name}.tsx`))[name] as unknown;
const DayGlance = await part("DayGlance");
const DaySummaryCard = await part("DaySummaryCard");
const CompareSummary = await part("CompareSummary");
const CompareBoard = await part("CompareBoard");
const LineFlow = (await import(/* @vite-ignore */ `../../src/ui/chart/${"LineFlow"}.tsx`)).LineFlow as unknown;
const Chart = await part("Chart");
const TodayAnswer = (await import(/* @vite-ignore */ `../../src/ui/today/${"TodayBoard"}.tsx`)).TodayBoard as unknown;

// ---- 場面の入力 ----
const T = "2026-12-13"; // 今日（日曜）
const P = addDays(T, -364); // 前年同曜日 2025/12/14
const SAME_DATE = "2025-12-13"; // 前年の同じ日付（今日の答えの相手）
const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const HOURS = [obs(9, 20), obs(13, 17)];
// 最低の予報は 7℃（相手との差 8.0 と同じ数にしない：12/15 決定 ① で、差の数を見て「見込み」で言っていないかを確かめるため）。
const SO_FAR = overlayObserved(day(T, "forecast", 15, 7, 3), HOURS)!;
/** A の店：昨日・先週の日曜・前年同曜日の最高が pm。ほかの日は 14℃（前年の周りは 16℃）、明日から先は予報 13℃。 */
function soFarStore(pm: number, hours: WeatherRow[] = HOURS, today: WeatherRow = SO_FAR, sameDate = false) {
  const rows: Record<string, WeatherRow> = { [T]: today };
  for (let i = 1; i <= 40; i++) rows[addDays(T, -i)] = day(addDays(T, -i), "actual", i === 1 || i === 7 ? pm : 14, 6, 0);
  for (let i = 1; i <= 7; i++) rows[addDays(T, i)] = day(addDays(T, i), "forecast", 13, 5, 0);
  for (let i = -8; i <= 8; i++) rows[addDays(P, i)] = day(addDays(P, i), "actual", i === 0 ? pm : 16, 7, 0);
  // 今日の答え（src/todayAnswer.ts）の相手は前年の同じ日付（2025/12/13）。その所の場面だけ、同じ日付の最高も pm にする（ほかの所の場面は変えない）。
  if (sameDate) rows[SAME_DATE] = day(SAME_DATE, "actual", pm, 7, 0);
  return storeWith(FIXED, rows, { [T]: hours });
}
/**
 * 12/16 指示書 3（23:42 の実機）：このあとの予報の添え書き。最高で見る（相手は 24℃）。時計を場面ごとに合わせる。
 *   - 夜：23:42、1〜23 時が観測（14 時 17.0℃ が最高、予報の最高も 17 なので観測に替わる＝指示書 1）、24 時の予報 12℃（越えない）
 *   - 朝：6:30、1〜6 時が観測（最高 16.0℃、予報の最高 15 を越えたので観測に替わる）、7〜24 時の予報は 18℃ まで（越える）
 *   - 欠け：夜と同じで、23 時の観測がまだ届いていない（観測待ちの時間が残る）
 */
const REST = (() => {
  const hr = (n: number, temp: number, type: "actual" | "forecast") => ({ ...day(T, type, 0, 0, 0), n, temp, provider: type === "actual" ? "JMA-amedas" : "JMA" }) as unknown as WeatherRow;
  const nightObs = Array.from({ length: 23 }, (_, i) => hr(i + 1, i + 1 === 14 ? 17 : 10 + ((i + 1) % 5) / 10, "actual"));
  const kinds = {
    夜: { clock: `${T}T23:42:00+09:00`, hours: [...nightObs, hr(24, 12, "forecast")], dayMax: 17, diff: "7.0", want: "23〜24時の予報は 12.0℃", tail: null, quiet: true },
    朝: { clock: `${T}T06:30:00+09:00`, hours: [...[12, 13, 14, 15, 15.5, 16].map((t, i) => hr(i + 1, t, "actual")), ...Array.from({ length: 18 }, (_, i) => hr(i + 7, 16.5 + (i % 4) / 2, "forecast"))], dayMax: 15, diff: "8.0", want: "6〜24時の予報は 16.5〜18.0℃、気温はまだ上がりそう", tail: "（まだ上がりそう）", quiet: false },
    欠け: { clock: `${T}T23:42:00+09:00`, hours: [...nightObs.filter((r) => r.n !== 23), hr(24, 12, "forecast")], dayMax: 17, diff: "7.0", want: "23〜24時の予報は 12.0℃、気温はこのあと変わることがある", tail: "（このあと変わることがある）", quiet: false },
  };
  return Object.entries(kinds).map(([name, k]) => ({ name, ...k }));
})();
/**
 * REST の場面を、時計を合わせて作る（make は店から所の出力を取り出す）。short は 1 日の画面の気づき（文の中に括弧で添える短い形：
 * 「このあと（◯〜24時）の予報は」を言わず、まだ上がりそう・このあと変わることがある だけ。12/17 渡辺さん「おすすめで」）。
 */
const restScenes = (make: (store: unknown) => string[], short = false, sameDate = false) =>
  REST.map((k) => {
    vi.setSystemTime(new Date(k.clock));
    const today = overlayObserved({ ...day(T, "forecast", k.dayMax, 5, 3) } as WeatherRow, k.hours)!; // 最低の予報 5℃（差 7.0・8.0 と同じ数にしない）
    const texts = make(soFarStore(24, k.hours, today, sameDate));
    vi.setSystemTime(new Date(`${T}T05:00:00Z`));
    return { name: `このあとの予報（${k.name}）`, diff: k.diff, want: short ? (k.tail ?? undefined) : k.want, quiet: k.quiet, texts };
  });
const CASES = [
  { name: "相手 24℃（今日ここまでより高い）", pm: 24, diff: "4.0", undecided: true },
  { name: "相手 12℃（今日ここまでより低い）", pm: 12, diff: "8.0", undecided: false },
];

const D = "2026-12-12"; // 資料不足の日（土曜）
const Q = addDays(D, -364); // 前年同曜日 2025/12/13
const ins = (r: WeatherRow, k: string) => ({ ...r, quality: { ...(r.quality as object), [k]: "insufficient" } }) as WeatherRow;
/** B の店：12/12 の最高 17.5・雨 7.5（mark なら資料不足）。ほかの日と前年は最高 13.0・最低 6.0・雨 3.0。12/6 は無い（12/13 の前との比べの相手を昨日だけにする）。 */
function insStore(mark: boolean) {
  const rows: Record<string, WeatherRow> = {};
  for (let i = -40; i <= 7; i++) rows[addDays(D, i)] = day(addDays(D, i), addDays(D, i) > T ? "forecast" : "actual", 13, 6, 3, { temp: 9.5 });
  for (let i = -8; i <= 8; i++) rows[addDays(Q, i)] = day(addDays(Q, i), "actual", 13, 6, 3, { temp: 9.5 });
  delete rows[addDays(D, -6)];
  const d = day(D, "actual", 17.5, 6, 7.5, { temp: 9.5 });
  rows[D] = mark ? ins(ins(d, "max"), "rain") : d;
  return storeWith(FIXED, rows);
}
/** 時計は今日の 14 時（日本時間）。部品は「今」を読むので（どの所の場面も、この時計で作る）。 */
const at14 = () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${T}T05:00:00Z`));
};
afterEach(() => vi.useRealTimers());

// ---- 出力から、比べを言う文・行を取り出す ----
const insightTexts = (list: Insight[]) => list.flatMap((i) => [i.text, i.head ?? "", ...(i.rows ?? []).map((r) => `${r.k} ${r.v}${r.d ? ` ${r.d}` : ""}${r.fc ? "の見込み" : ""}`)]).filter(Boolean);
/** 描いた文字の中の、表の 1 行（見出し 値 値 差）。見出しは label を含む言葉（「今日ここまでの最高℃」など）。 */
const tableRow = (text: string, label: string) => new RegExp(`\\S*${label} \\S+ \\S+ \\S+`).exec(text)?.[0] ?? "";
const metric = (id: string) => METRICS.find((m) => m.id === id)!;
const chartText = (store: unknown, target: string, id: string) =>
  renderPart(Chart as never, { store, station: STATION, target, partner: (x: string) => addDays(x, -364), metric: metric(id), roleOf: (x: string) => (x === T ? "今日" : x), nounOf: () => say`${nameFor("前年同曜日")}` } as never);
/** グラフ：差の 1 文（日付の前まで）と、表の行。 */
const chartLines = (store: unknown, target: string, id: string, label: string) => {
  const t = chartText(store, target, id);
  return [t.split(/\d+\/\d+（/)[0].trim(), tableRow(t, label)].filter(Boolean);
};
/** 今日ここまでの添え書き（「このあと上がることがある」、12/16 から「このあと（◯〜24時）の予報は ◯℃、まだ上がりそう」など）。 */
// 12/18 rd-25：括弧の二重をやめ（「このあと（◯〜◯時）の」→「◯〜◯時の」）、2 つ並べるときは「気温は」と主語を言う。
const NOTE = "(?:\\d+〜\\d+時の予報は [\\d.]+(?:〜[\\d.]+)?℃(?:、気温は(?:まだ(?:上がり|下がり)そう|このあと変わることがある))?|このあと(?:上がる|下がる|増える|変わる)ことがある)";
const cardText = (store: unknown, date: string, other: string) => renderPart(DaySummaryCard as never, { store, station: STATION, ask: { date, other }, typhoons: [], onClose: () => undefined } as never);
/** ひと目の最高気温の差の棒：読み上げのラベル（相手ごとに「名前（何と） 差か値」）。 */
const nearBars = (store: unknown, date: string) =>
  renderPart(DayGlance as never, { store, station: STATION, date, today: T, kind: "weekly" } as never, null, (b) => {
    const svg = b.querySelector(".nb svg");
    return svg ? (accName(svg) ?? "").split("、").join("\n") : "";
  }).split("\n").filter(Boolean);
/** ひと目の日の値の棒：相手の棒ごとに「図の説明 この日の名前 値 相手の名前 値 差」。 */
const glanceBars = (store: unknown, date: string, item?: string) =>
  renderPart(
    DayGlance as never,
    { store, station: STATION, date, today: T, kind: "weekly" } as never,
    item ? (b) => ([...b.querySelectorAll("button")].find((x) => x.textContent?.includes(item)) as HTMLElement | undefined)?.click() : null,
    (b) => {
      const fig = b.querySelector(".dg-bars");
      if (!fig) return "";
      const cap = fig.querySelector("figcaption")?.textContent?.trim() ?? "";
      // この日の棒は値の文字に me が付く（差の無い相手の棒と取り違えないため。資料不足の相手は差を出さないので、文字の数では分けられない）。
      const gs = [...fig.querySelectorAll("svg > g")].filter((g) => g.querySelector(".dg-bar-v"));
      const texts = (g: Element) => [...g.querySelectorAll("text")].map((x) => x.textContent?.trim() ?? "");
      const me = gs.find((g) => g.querySelector(".dg-bar-v.me"));
      const self = me ? texts(me) : [];
      // 図の説明（添え書き）は 1 行に分ける（12/16：添え書きがいつも出るようになり、説明の「今日ここまで」が棒の名前の代わりに読まれて、
      // この日の棒の名前を「今日」に戻しても通っていた。D16-a）。
      const bars = gs
        .filter((g) => g !== me)
        .map((g) => texts(g))
        .map((x) => (x.length === 3 ? x : [x[0], "", x[1]]))
        .map(([v, d, name]) => `${self[1] ?? ""} ${self[0] ?? ""} ${name} ${v} ${d}`.trim());
      return [cap, ...bars].join("\n");
    },
  )
    .split("\n")
    .filter(Boolean);
/** ひと目の気温の最低・平均の差の棒（12/18 案A）：読み上げのラベル（この日の値と、相手ごとに「名前（何の値） 差か出せないわけ」）。 */
const dayDiffBars = (store: unknown, date: string, item: string) =>
  renderPart(DayGlance as never, { store, station: STATION, date, today: T, kind: "weekly" } as never, (b) => ([...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === item) as HTMLElement | undefined)?.click(), (b) => {
    const svg = b.querySelector(".nb svg");
    return svg ? (accName(svg) ?? "").split("、").join("\n") : "";
  }).split("\n").filter(Boolean);
/** B の店（最低）：insStore と同じ日々で、12/12 の最低だけ 1.5（mark なら資料不足）。ほかの日の最低は 6.0（差 4.5）。 */
function insMinStore(mark: boolean) {
  const rows: Record<string, WeatherRow> = {};
  for (let i = -40; i <= 7; i++) rows[addDays(D, i)] = day(addDays(D, i), addDays(D, i) > T ? "forecast" : "actual", 13, 6, 3, { temp: 9.5 });
  delete rows[addDays(D, -6)];
  const d = day(D, "actual", 13, 1.5, 3, { temp: 9.5 });
  rows[D] = mark ? ins(d, "min") : d;
  return storeWith(FIXED, rows);
}
/** 比べのまとめ：列の名前（今日・昨日など）と、項目の行（値 見出し 差 値）。 */
const summaryLine = (store: unknown, target: string, other: string, label: string) => {
  const t = renderPart(CompareSummary as never, { store, station: STATION, target, other, today: T, all: true } as never);
  // 行の見出しは今日ここまでの観測なら「ここまでの最高」（決定 ①。12/16 に列の幅に合わせて「今日」を外した）。向きが決まらないときの添え書きは行の下の 1 行（cs-sofar）。
  const row = new RegExp(`\\S+ (?:今日)?(?:ここまでの)?${label} \\S+ \\S+`).exec(t)?.[0];
  const note = new RegExp(`(?:今日)?(?:ここまでの)?${label.replace(/[℃mm]+$/, "")}は、${NOTE}`).exec(t)?.[0];
  return row ? [`${t.split(" ")[0]} ${row}`, ...(note ? [note] : [])] : [];
};
/** 今日の答え：項目ごとの 1 文のうち、keep で始まる行（場面の項目だけ。ほかの項目は場面の入力を読まない）。枠（矢印の 3 枠、12/18）は文から作るので、枠の読み上げの文（.ta-say）を読む。 */
const answerLines = (store: unknown, keep = /^(?:今日ここまでの)?最高/) =>
  renderPart(TodayAnswer as never, { store, station: STATION, today: T } as never, null, (b) => [...b.querySelectorAll(".today-board .ta-say")].map((x) => x.textContent?.trim() ?? "").join("\n"))
    .split("\n")
    .filter((t) => keep.test(t));
/** B の今日の答えの店：今日 12/13 は予報（最高 13.0・最低 6.0・雨 3.0）、前年の同じ日付 2025/12/13 が最高 17.5・雨 7.5（mark なら資料不足）。 */
function insTodayStore(mark: boolean) {
  const d = day(SAME_DATE, "actual", 17.5, 6, 7.5, { temp: 9.5 });
  return storeWith(FIXED, { [T]: day(T, "forecast", 13, 6, 3, { temp: 9.5 }), [SAME_DATE]: mark ? ins(ins(d, "max"), "rain") : d });
}
/** 並べるの選んだ日の欄：項目の行と、図の下の添え書き。 */
const flowLines = (store: unknown, target: string, chosen: string, id: string, label: string) => {
  const slots = [chosen, target].sort().map((date) => ({ id: date, date, year: +date.slice(0, 4) }));
  const line = { lineup: { slots, look: chosen, k: 1, base: target }, state: { ...LINE_OFF, on: true, mode: "sameWeekday" }, onLine: () => {}, onPane: () => {}, last: addDays(T, 7) };
  return renderPart(LineFlow as never, { store, station: STATION, target, line, metric: metric(id) } as never, null, (b) => {
    const row = [...b.querySelectorAll(".lf-day dl > div")].find((x) => x.querySelector("dt")?.textContent === label);
    const note = [...b.querySelectorAll(".chart-note")].map((x) => x.textContent ?? "").find((x) => x.includes("今日ここまでの値"));
    // 添え書きは、比べる表と同じく行と一緒に読む形で前に置く（選んだ日が今日のとき、今日ここまでと言うのは添え書き）。
    return row ? `${note ? `${note}。` : ""}${[...row.children].map((x) => x.textContent?.trim()).join(" ")}` : "";
  }).split("\n").filter(Boolean);
};
/** 比べる表：対象の日の列の値と、比べる日の列の差（「最高差」など）を 1 つの行に。 */
const boardLine = (store: unknown, target: string, other: string, id: string, label: string) =>
  renderPart(
    CompareBoard as never,
    {
      store,
      view: { station: STATION, target, compare: other, linked: true, mode: "sameWeekday", offset: 0, metric: id, sun: false },
      today: T,
      last: T,
      bounds: { min: "2026-01-01", max: addDays(T, 7) },
      compareDate: other,
      metric: metric(id),
      onOpenCalendar: () => {},
      moveTarget: () => {},
      moveCompare: () => {},
      onToggleSun: () => {},
      onOpenDay: () => {},
      onOpenFeel: () => {},
    } as never,
    null,
    (b) => {
      const col = (d: string) => b.querySelector(`.cell-icon[data-summary^="${d}|"]`)?.closest(".cell-stack");
      const head = (c: Element | null | undefined) => c?.querySelector(".cell-date")?.textContent?.trim() ?? "";
      const value = (c: Element | null | undefined) => c?.querySelector(".cell-value:not(.cell-diff)")?.textContent?.trim() ?? "";
      const a = col(target);
      const o = col(other);
      if (!a || !o) return "";
      // 表の下の注（決定 ①：見出しは列ごとに分けられないので、今日ここまでの範囲は注で 1 回言う）は、表の行と一緒に読む形で前に置く。
      const note = b.querySelector(".board-sofar")?.textContent?.trim();
      return `${note ? `${note}。` : ""}${label} ${head(a)} ${value(a)} ${head(o)} ${value(o)} ${label}差 ${o.querySelector(".cell-diff")?.textContent?.trim() ?? ""}`;
    },
  );

// ---- 登録 ----
/** 登録：差や比べの文を作る所と、その所の場面。files は見張りで「登録済み」とみなすファイル。 */
const REGISTRY: { name: string; reads: string; files: string[]; scenes: () => ComparisonScenes }[] = [
  {
    name: "1 日の画面の前後の比べと前後 1 か月（shared/insights の dayFlow・dayMonth、材料は dayInputOf）",
    reads: "その日の最高（相手は前後の日・前後 1 か月）",
    files: ["shared/insights/day.ts", "shared/insights/month.ts", "shared/words/dayInsight.ts"],
    scenes: () => {
      const flow = (store: unknown, date: string) => dayInsights(dayInputOf(store as never, STATION, date, T, null, noonOf(T)));
      // B は差を言う種類だけ（ほかの種類は資料不足の値を読まない文で、向きの言葉が別の意味で出る）。
      const cmp = (store: unknown, date: string, kinds = /^day\.(flow|monthStep|monthRank\.max)/) => insightTexts(flow(store, date).filter((i) => kinds.test(i.kind)));
      // 12/13 は前日（12/12）が資料不足：前との比べと上がり下がりの幅だけ（先との比べ・順位は 12/12 を相手にしない）。
      const next = /^day\.(flowBack|monthStep)/;
      return {
        soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: insightTexts(flow(soFarStore(c.pm), T)) })), ...restScenes((st) => insightTexts(flow(st, T)), true)],
        insufficient: { texts: [...cmp(insStore(true), D), ...cmp(insStore(true), T, next)], value: "17.5", diff: "4.5", control: [...cmp(insStore(false), D), ...cmp(insStore(false), T, next)] },
      };
    },
  },
  {
    name: "比較日の気づき（shared/insights/pair.ts、材料は pairInputOf）",
    reads: "対象日と比較日の最高・雨",
    files: ["shared/insights/pair.ts"],
    scenes: () => {
      const pair = (store: unknown, a: string, b: string) => insightTexts(pairInsights(pairInputOf(store as never, STATION, a, b, null, T)));
      return {
        // 比較日の気づきは、週の比べ（前後 7 日で、比較日の週のほうが高い日・低い日の数）と雨の違い（値を並べる）。差の数は言わない。
        // 資料不足の 12/12（17.5）を週に数えると「低い日が1日」になる（対照）。数えなければ 0 日。向きの言葉は日の数の名前に出るので見ない。
        // A は当てない：今日ここまでの最高と相手の差を言う文が無い（週の比べは前後 7 日の日ごとの比べ。保留に書いた）。
        insufficient: { texts: pair(insStore(true), D, Q), value: "17.5", diff: "1日", direction: false, control: pair(insStore(false), D, Q) },
      };
    },
  },
  {
    name: "比較のグラフの差の 1 文と表（src/dayDiff.ts、src/ui/chartDiff.ts tableCells、src/ui/Chart.tsx）",
    reads: "見ている日と相手の最高・雨（今日は日の主張の範囲）",
    files: ["src/ui/chartDiff.ts", "src/dayDiff.ts", "shared/claims/dayDiff.ts", "shared/words/dayDiff.ts", "src/ui/Chart.tsx"],
    scenes: () => ({
      soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: chartLines(soFarStore(c.pm), T, "temp", "最高℃") })), ...restScenes((st) => chartLines(st, T, "temp", "最高℃"))],
      insufficient: {
        texts: [...chartLines(insStore(true), D, "temp", "最高℃"), ...chartLines(insStore(true), D, "rain", "降水量mm")],
        value: "7.5",
        diff: "4.5",
        control: [...chartLines(insStore(false), D, "temp", "最高℃"), ...chartLines(insStore(false), D, "rain", "降水量mm")],
      },
    }),
  },
  {
    name: "日のまとめの札の差（src/ui/DaySummaryCard.tsx）",
    reads: "その日と比較日の最高・雨（札の行）",
    files: ["src/ui/DaySummaryCard.tsx"],
    scenes: () => ({
      // 表の行と、表の下の添え書き（12/15 決定 ①：向きが決まらないとき「今日ここまでの最高は、このあと上がることがある」）。
      soFar: [
        ...CASES.map((c) => {
          const t = cardText(soFarStore(c.pm), T, P);
          return { name: c.name, diff: c.diff, undecided: c.undecided, texts: [tableRow(t, "最高℃"), new RegExp(`今日ここまでの最[高低]は、${NOTE}`).exec(t)?.[0] ?? ""].filter(Boolean) };
        }),
        ...restScenes((st) => {
          const t = cardText(st, T, P);
          return [tableRow(t, "最高℃"), new RegExp(`今日ここまでの最[高低]は、${NOTE}`).exec(t)?.[0] ?? ""].filter(Boolean);
        }),
      ],
      insufficient: {
        texts: [tableRow(cardText(insStore(true), D, Q), "最高℃"), tableRow(cardText(insStore(true), D, Q), "降水mm")].filter(Boolean),
        value: "7.5",
        diff: "4.5",
        control: [tableRow(cardText(insStore(false), D, Q), "最高℃"), tableRow(cardText(insStore(false), D, Q), "降水mm")].filter(Boolean),
      },
    }),
  },
  {
    // 12/17 X1 PR 5c：最高気温の棒は、前後の日の比べ（X1）の差の棒（下の NearBars）に移った（渡辺さん「C で」）。ここは最低・平均・ほかの項目の棒。
    // 今日ここまで（A）の場面は最高で作っているので、この所には当てない（最低の今日ここまでは個別：cannot の 1 つ目）。
    name: "ひと目の日の値の棒（src/ui/DayBars.tsx DayBars）",
    reads: "その日と先週・前日・翌日の雨・最低（棒の上の差）",
    files: ["src/ui/DayBars.tsx"],
    scenes: () => ({
      // 12/12 を開く（この日が資料不足）と、12/13 を開く（前日が資料不足）。降水の棒。
      insufficient: {
        texts: [...glanceBars(insStore(true), D, "降水"), ...glanceBars(insStore(true), T, "降水")],
        value: "7.5",
        diff: "4.5",
        control: [...glanceBars(insStore(false), D, "降水"), ...glanceBars(insStore(false), T, "降水")],
      },
    }),
  },
  {
    // ひと目の最高気温の差の棒（X1、12/17 渡辺さん「C で」）。前後の日の比べは X1 の主張から作る（今日ここまでの最高とは比べない）ので、
    // A（今日ここまで）は当てない。資料不足の日（B）は、日の最高が作れず差を出さない（src/data/x1/values.ts observedDayMax）。
    name: "ひと目の最高気温の差の棒（src/ui/nearBars/NearBars.tsx NearBars）",
    reads: "その日と先週・前日・翌日の最高（X1 の差）",
    files: ["src/ui/nearBars/NearBars.tsx"],
    scenes: () => ({
      insufficient: {
        texts: [...nearBars(insStore(true), D), ...nearBars(insStore(true), T)],
        value: "17.5",
        diff: "4.5",
        control: [...nearBars(insStore(false), D), ...nearBars(insStore(false), T)],
      },
    }),
  },
  {
    // 12/18 渡辺さん 案A「差の棒にそろえる」：気温の最低・平均の棒は、最高と同じ形の差の棒（その日 − この日を言葉で）。値は DayBars の dayBarsOf から。
    // A（今日ここまで）の場面は最高で作っているので当てない（最低の今日ここまでの名前と添え書きは test/data/glance-bars-observed.test.ts）。
    name: "ひと目の気温の最低・平均の差の棒（src/ui/nearBars/DayDiffBars.tsx DayDiffBars）",
    reads: "その日と先週・前日・翌日の最低・平均（差の棒）",
    files: ["src/ui/nearBars/DayDiffBars.tsx"],
    scenes: () => ({
      // 12/12 を開く（この日が資料不足：どの行も）と、12/13 を開く（前日が資料不足：昨日の行だけ。明日との「ほぼ同じ」は資料不足と関わらない）。最低の棒。
      insufficient: {
        texts: [...dayDiffBars(insMinStore(true), D, "最低"), ...dayDiffBars(insMinStore(true), T, "最低").filter((t) => t.startsWith("昨日"))],
        value: "1.5",
        diff: "4.5",
        control: [...dayDiffBars(insMinStore(false), D, "最低"), ...dayDiffBars(insMinStore(false), T, "最低").filter((t) => t.startsWith("昨日"))],
      },
    }),
  },
  {
    name: "比べのまとめ（src/ui/CompareSummary.tsx、src/compareSummaryRead.ts・chartDiff.ts summaryCells）",
    reads: "対象日と比較日の最高・雨（まとめの行）",
    files: ["src/ui/CompareSummary.tsx", "src/compareSummaryRead.ts"],
    scenes: () => ({
      soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: summaryLine(soFarStore(c.pm), T, P, "最高℃") })), ...restScenes((st) => summaryLine(st, T, P, "最高℃"))],
      insufficient: {
        texts: [...summaryLine(insStore(true), D, Q, "最高℃"), ...summaryLine(insStore(true), D, Q, "降水mm")],
        value: "7.5",
        diff: "4.5",
        control: [...summaryLine(insStore(false), D, Q, "最高℃"), ...summaryLine(insStore(false), D, Q, "降水mm")],
      },
    }),
  },
  {
    name: "比べる表の差の欄（src/ui/CompareBoard.tsx、src/compareBoardRead.ts boardDiffCell）",
    reads: "対象の日と比べる日の最高・雨（差の欄）",
    files: ["src/ui/CompareBoard.tsx", "src/compareBoardRead.ts"],
    scenes: () => ({
      soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: [boardLine(soFarStore(c.pm), T, P, "temp", "最高")].filter(Boolean) })), ...restScenes((st) => [boardLine(st, T, P, "temp", "最高")].filter(Boolean))],
      insufficient: {
        texts: [boardLine(insStore(true), D, Q, "temp", "最高"), boardLine(insStore(true), D, Q, "rain", "降水量")].filter(Boolean),
        value: "7.5",
        diff: "4.5",
        control: [boardLine(insStore(false), D, Q, "temp", "最高"), boardLine(insStore(false), D, Q, "rain", "降水量")].filter(Boolean),
      },
    }),
  },
  {
    name: "並べるの、選んだ日の欄（src/ui/chart/LineFlow.tsx）",
    reads: "選んだ日と対象日の最高・雨（差は、選んだ日 − 対象日）",
    files: ["src/ui/chart/LineFlow.tsx"],
    scenes: () => ({
      soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: [...flowLines(soFarStore(c.pm), T, P, "temp", "最高"), ...flowLines(soFarStore(c.pm), P, T, "temp", "最高")] })), ...restScenes((st) => flowLines(st, T, P, "temp", "最高"))],
      insufficient: {
        texts: [...flowLines(insStore(true), D, Q, "temp", "最高"), ...flowLines(insStore(true), D, Q, "rain", "降水量"), ...flowLines(insStore(true), Q, D, "rain", "降水量")],
        value: "7.5",
        diff: "4.5",
        control: [...flowLines(insStore(false), D, Q, "temp", "最高"), ...flowLines(insStore(false), D, Q, "rain", "降水量"), ...flowLines(insStore(false), Q, D, "rain", "降水量")],
      },
    }),
  },
  {
    name: "今日の答え（src/todayAnswer.ts・src/ui/today/TodayBoard.tsx、段3 の 1 つ目）",
    reads: "今日と前年の同じ日付の最高・最低・雨（項目ごとの 1 文）",
    files: ["src/todayAnswer.ts", "shared/claims/todayPair.ts", "shared/words/todayPair.ts", "src/ui/today/TodayBoard.tsx"],
    scenes: () => ({
      soFar: [...CASES.map((c) => ({ name: c.name, diff: c.diff, undecided: c.undecided, texts: answerLines(soFarStore(c.pm, HOURS, SO_FAR, true)) })), ...restScenes((st) => answerLines(st), true, true)],
      // ↑ 短い形（true）：最初の画面は結論と、向きがまだ決まらないときの短い言葉だけ。このあとの予報の値は奥の 1 文に（rd-25、12/18 渡辺さん「勧めで」）。
      insufficient: {
        texts: answerLines(insTodayStore(true), /^(?:最高|降水)/),
        value: "7.5",
        diff: "4.5",
        control: answerLines(insTodayStore(false), /^(?:最高|降水)/),
      },
    }),
  },
];

/**
 * 手の決まりと今の出力が違う所（12/15 に、この試験で見つけた。直すのはメインの単独の PR）。キーは「登録の名前 A／B」。
 * 持ち主：rd-20（直すのはメイン）。戻す条件：その所が、今日ここまで（A）・資料不足（B）の決まりで言うように直したら、ここから外す（it に戻る）。
 */
const KNOWN: Record<string, string> = {
  // 12/15 に見つけた 6 件（#1102 の 4 件と、決定 ① で外れた 2 件）は #1106・#1107・#1108 で直したので、今は無い。
};

describe(`層 2 ${COMPARISONS.name}（比べの登録）`, () => {
  for (const r of REGISTRY) {
    const scenes = r.scenes;
    const cases: [string, (s: ComparisonScenes) => string[] | null][] = [
      ["A", (s) => (s.soFar ? checkSoFar(s.soFar) : null)],
      ["B", (s) => (s.insufficient ? checkInsufficient(s.insufficient) : null)],
    ];
    for (const [k, check] of cases) {
      const key = `${r.name} ${k}`;
      const run = () => {
        at14(); // 部品は「今日」を時計から読む所がある。どの所も今日 12/13 の 14 時で描く。
        const errors = check(scenes());
        if (errors == null) throw new Error("この所には場面が無い（登録で外すなら、下の「当てない」に書く）");
        if (errors.length) throw new Error(errors.join("\n"));
      };
      // 当てない組：比較日の気づきの A（今日ここまでの最高と相手の差を言う文が無い。保留に書いた）。
      if (r.files.includes("shared/insights/pair.ts") && k === "A") continue;
      // 当てない組（12/17 X1 PR 5c）：ひと目の棒の A。最高の棒は X1 の差の棒（今日ここまでの最高とは比べない）、ほかの棒の A の場面は作っていない（最低は個別）。
      // 12/18 案A：最低・平均の差の棒（DayDiffBars）も同じ（A の場面は最高で作っている。最低の今日ここまでは個別）。
      if ((r.files.includes("src/ui/DayBars.tsx") || r.files.includes("src/ui/nearBars/NearBars.tsx") || r.files.includes("src/ui/nearBars/DayDiffBars.tsx")) && k === "A") continue;
      // 持ち主：rd-20（直すのはメイン）。戻す条件：その所を A・B の決まりのとおりに直したら、KNOWN から外す。
      if (KNOWN[key]) it.fails(`${key}：${KNOWN[key]}`, run);
      else it(`${key}：${COMPARISONS.checks.find((c) => c.startsWith(k))!.split("：")[0]}`, run);
    }
  }
  it("知っている食い違い（KNOWN）はどれも登録にある", () => {
    const names = new Set(REGISTRY.flatMap((r) => [`${r.name} A`, `${r.name} B`]));
    expect(Object.keys(KNOWN).filter((k) => !names.has(k))).toEqual([]);
  });
});

describe("このあとの予報の添え書き：todayLead を呼ぶ所が同じ添え書き（12/16 指示書 3）", () => {
  // 登録の A の場面（夜・朝・欠け）と同じ入力。ここでは所ごとに、夜の添え書きの文を 1 つ取り出して並べる（落ちたとき、どの所かが分かるように）。
  it("夜 23:42・このあとの予報 12℃・ここまでの最高 17.0℃：4 つの所の添え書きが、どれも「23〜24時の予報は 12.0℃」", () => {
    at14();
    const pick = (texts: string[]) => {
      const t = texts.join("／");
      return /\d+〜\d+時の予報は [\d.〜]+℃(?:、[^）／。\s]+)?|このあと(?:上がる|下がる|変わる)ことがある/.exec(t)?.[0] ?? `（添え書きなし）${t.slice(0, 60)}`;
    };
    const night = (make: (st: unknown) => string[]) => pick(restScenes(make)[0].texts);
    // ひと目の最高の棒は、12/17 から前後の日の比べ（X1、同じ時刻までどうし）の差の棒で、このあとの予報の添え書きは要らない（ここから外した）。
    const got = {
      グラフ: night((st) => chartLines(st, T, "temp", "最高℃")),
      日のまとめの札: night((st) => [new RegExp(`今日ここまでの最[高低]は、${NOTE}`).exec(cardText(st, T, P))?.[0] ?? ""]),
      比べのまとめ: night((st) => summaryLine(st, T, P, "最高℃")),
      比べる表: night((st) => [boardLine(st, T, P, "temp", "最高")]),
    };
    for (const [k, v] of Object.entries(got)) expect(v, k).toBe("23〜24時の予報は 12.0℃");
  });
  it("夜 23:42：1 日の画面の気づき（前との比べ・前後 1 か月）は、このあと変わりうると言わない（12/17 渡辺さん「おすすめで」）", () => {
    at14();
    const texts = restScenes((st) => insightTexts(dayInsights(dayInputOf(st as never, STATION, T, T, null, noonOf(T)))), true)[0].texts;
    const open = texts.map((t) => /（(?:このあと(?:上がる|下がる|変わる)ことがある|まだ(?:上がり|下がり)そう)）/.exec(t)?.[0]).filter(Boolean);
    expect([...new Set(open)].join("／") || "（なし）").toBe("（なし）");
  });
});

describe("並べるの、選んだ日の欄（src/ui/chart/LineFlow.tsx）", () => {
  it("対象日を読み込んでいる間は「値はない」と言わない。読み込んで無ければ言う", () => {
    at14();
    const with_ = (state: string) => {
      const st = insStore(false) as { getDay: (s: string, d: string) => unknown };
      const getDay = (s: string, d: string) => (d === D ? { state, row: null } : st.getDay(s, d));
      return flowLines(new Proxy(st, { get: (t, k, r) => (k === "getDay" ? getDay : Reflect.get(t, k, r)) }), D, Q, "temp", "最高").join();
    };
    expect(with_("empty")).toContain("対象日を読み込み中");
    expect(with_("error")).toContain("対象日は読み込めなかった");
    expect(with_("ready")).toContain("対象日の値はない");
  });
});

describe("共通の確かめそのもの（手で書いた例）", () => {
  it("A：今日ここまでの差は「今日ここまで」で言えば通り、1 日の最高として・見込みで言うと落ちる（決定 ①）。予報の値どうしの比べは見込みでよい", () => {
    const s = (texts: string[]) => checkSoFar([{ name: "例", diff: "4.0", texts }]);
    expect(s(["今日ここまでの最高は前年同曜日より 4.0℃ 低い", "今日ここまでの最高℃ 20.0 24.0 −4.0", "明日の最高は今日より 2.0℃ 低い見込み"])).toEqual([]);
    expect(s(["最高℃ 20.0 24.0 −4.0"]).length).toBe(1);
    expect(s(["最高は前年同曜日より 4.0℃ 低い"]).length).toBe(1);
    expect(s(["最高は前年同曜日より 4.0℃ 低い見込み"]).length).toBe(1);
  });
  it("A：向きがまだ決まらない場面は「このあと上がることがある」が要る（表の下の注でもよい）", () => {
    const s = (texts: string[]) => checkSoFar([{ name: "例", diff: "4.0", texts, undecided: true }]);
    expect(s(["今日ここまでの最高は前年同曜日より 4.0℃ 低い（このあと上がることがある）"])).toEqual([]);
    expect(s(["今日ここまでの最高℃ 20.0 24.0 −4.0", "今日ここまでの値は、このあと上がることがある"])).toEqual([]);
    expect(s(["今日ここまでの最高は前年同曜日より 4.0℃ 低い"]).length).toBe(1);
  });
  it("A：主語の無い文は前の文を引き継ぐ（今日ここまでの言い切りのあとならよい、1 日の最高のあとなら落ちる。#1088）", () => {
    const s = (t: string) => checkSoFar([{ name: "例", diff: "8.0", texts: [t] }]);
    expect(s("今日ここまでの最高気温は昨日より8.0℃高い。先週の日曜（12/6）より5.0℃高い。")).toEqual([]);
    expect(s("最高気温は昨日とほぼ同じ見込み。先週の日曜（12/6）より8.0℃高い。").length).toBe(1);
  });
  it("A：差を言う文が無い場面は空振りとして落ちる", () => expect(checkSoFar([{ name: "例", diff: "4.0", texts: ["雨が3.0mmの見込み"] }]).length).toBe(1));
  it("B：差・向き・印の無い値を落とし、「]」つきの値と「差は出せない」は通す", () => {
    const s = (texts: string[]) => checkInsufficient({ texts, value: "7.5", diff: "4.5", control: ["降水mm 7.5 3.0 +4.5"] });
    expect(s(["降水mm 7.5] 3.0 —", "降水量は資料不足の値があるため、差は出せません", "最高℃ 17.5] 13.0 —"])).toEqual([]);
    expect(s(["降水mm 7.5] 3.0 +4.5"]).length).toBe(1);
    expect(s(["降水量は前年同曜日より多い"]).length).toBe(1);
    expect(s(["降水 7.5 この日"]).length).toBe(1);
  });
  it("B：対照に差が無い場面は空振りとして落ちる", () => expect(checkInsufficient({ texts: [], value: "7.5", diff: "4.5", control: ["降水mm 7.5 3.0 —"] }).length).toBe(1));
});

// ---- 見張り：差を作る関数を呼ぶファイルは、登録するか、理由つきで NOT_REGISTERED に載せる ----
/** 差を作る関数（src/shownDiff.ts signedDiff、src/ui/chartDiff.ts、src/dayDiff.ts、src/compareBoardRead.ts、shared/claims/shownDiff.ts、shared/insights/words.ts の diff など）。 */
const DIFF_CALL = /\b(?:signedDiff|diffSentence|boardDiffCell|summaryCells|tableCells|pairDiffState|diffSaid|dayDiffSaid|shownDiffOf|signedText|weekDiff|pairSaid|pairRead|claimDiffText)\s*\(/;
/** shared/insights/words.ts の diff を呼ぶ（その部品を読み込むファイルだけ）。 */
const WORDS_CALL = /\bdiff\(/;
const importsWords = (src: string) => /from "(?:\.\/|\.\.\/(?:\.\.\/)?shared\/insights\/)words"/.test(src) && /import \{[^}]*\bdiff\b[^}]*\} from "[^"]*words"/.test(src);
const callsDiff = (src: string) => {
  const code = src.replace(/^\s*\/\/.*$/gm, "");
  return DIFF_CALL.test(code) || (importsWords(src) && WORDS_CALL.test(code));
};
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}
/** まだ登録しない所（手で書いた。どれも差を作る関数を呼ぶが、共通の場面の入力＝今日の日の行・資料不足の日の値を、この形では読まない）。 */
const NOT_REGISTERED: Record<string, string> = {
  "src/ui/today/FeelFlow.tsx": "体感（UTCI）の差の棒の数の符号。わけの札（FeelReason.tsx）と同じ計算の数",
  "src/ui/today/FeelReason.tsx": "体感（UTCI）の差の分け方（splitFeel）の数の符号。時間の値から作り、資料不足の時刻は計算に入れない（試験 test/data/feel-reason.test.ts）",
  "shared/claims/shownDiff.ts": "見せる差の状態そのもの（pairDiffState）。呼ぶ所の側で登録する",
  "shared/words/shownDiff.ts": "見せる差の書き方そのもの（diffSaid）。呼ぶ所の側で登録する",
  "src/shownDiff.ts": "見せる差の入口（shownDiffOf）。呼ぶ所の側で登録する",
  "src/hourCompareRead.ts": "時刻ごとの比べ（HourCompare）の差。時間の値",
  "src/ui/BandTrend.tsx": "時間区分の肌感の差。時間の値から作る",
  "src/claimPeriodWords.ts": "月・年の組の差の文字。集計の入口（aggregateOf・pairDiffOf）が資料不足を外す。今日の範囲は月・年の側の決まり",
  "src/monthWeek.ts": "曜日のページの差。集計の入口が資料不足を外す",
  "src/pairDiffRead.ts": "月・年の概要の組の差。集計の入口が資料不足を外す",
  "src/ui/month/MonthTile.tsx": "月の振り返りの札と表の差（pairSaid など）。集計の入口が資料不足を外す",
  "src/ui/month/MonthDayCard.tsx": "月の「日ごと」のなぞった日の差。どちらかが資料不足なら差を出さない",
  "src/ui/month/WeekDetail.tsx": "月の「曜日」の日数の割合の差。集計の入口が資料不足を外す",
};
const hits = ["src", "shared", "worker"].flatMap(files).map((p) => p.replace(/\\/g, "/")).filter((p) => callsDiff(readFileSync(p, "utf8")));
const registered = new Set(REGISTRY.flatMap((r) => r.files));

describe("比べの登録の見張り（登録し忘れを落とす）", () => {
  it("差を作る関数を呼ぶ所は、登録したか、理由つきで NOT_REGISTERED に載っている", () => {
    const missing = hits.filter((f) => !registered.has(f) && !NOT_REGISTERED[f]);
    if (missing.length) throw new Error(`登録も一覧も無い：${missing.join("、")}`);
  });
  it("NOT_REGISTERED に載せた所は今も差を作る関数を呼び、登録していない（消えた・登録した所は外す）", () => {
    const stale = Object.keys(NOT_REGISTERED).filter((f) => !hits.includes(f) || registered.has(f));
    if (stale.length) throw new Error(`一覧から外す：${stale.join("、")}`);
  });
  it("登録したファイルはどれもある", () => {
    const gone = [...registered].filter((f) => {
      try {
        return !statSync(f).isFile();
      } catch {
        return true;
      }
    });
    expect(gone).toEqual([]);
  });
  it("見張りの拾い方：差の関数の呼び出しを拾い、コメントの中の名前は拾わない", () => {
    expect([callsDiff("const t = signedDiff(a, b, 1);"), callsDiff("// signedDiff(a, b) で差"), callsDiff('import { diff } from "./words";\nconst d = diff(a, b);'), callsDiff("const d = diff(a, b);")]).toEqual([true, false, true, false]);
  });
});
