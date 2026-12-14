// 文を作る所の登録（段2 工程6、12/13 段2 に足した 7 つ）。登録した所に、共通の確かめ（packages/sentences.ts の K1〜K5）を当てる。
// 場面は登録ごとに作る。入力は表と同じ店（fakeStore）から、画面と同じ入口（insightInput.ts の dayInputOf・pairInputOf）を通す
// （材料の入口で資料不足を外すかも、ここで当たる。外部の n16）。答えは手で書いた。
// 見張り：数と単位を文に埋める所（テンプレートの ${…}℃・${…}mm）は、登録するか、sentence-sites.json に理由つきで載せる。
// 載っていない所が増えたら落ちる（登録し忘れ。外部の勧めの「一覧どうしを照らす試験」）。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dayInsights, pairInsights } from "../../shared/insights";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf, pairInputOf } from "../../src/data/insightInput";
import { summaryLines } from "../../src/daySummaryLines";
import { DIGIT_UNITS } from "../../src/design/format";
import { FIXED, storeWith } from "../support/store";
import { checkSentences, SENTENCES, type SentenceScenes } from "../support/packages/sentences";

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
const dayTexts = (store: unknown, date: string) => dayInsights(dayInputOf(store as never, ST, date, TODAY, null)).map((i) => i.text);
/**
 * 予報の日の、その日のことを言う文（K1）。「この1か月の流れ」（day.trend）は前の 30 日の観測した日の流れの文で、
 * その日の文ではないので外す（12/14 渡辺さん b：流れは観測した日だけで作る。test/insights/trend-observed.test.ts）。
 */
const dayForecastTexts = (store: unknown, date: string) => withNumber(dayInsights(dayInputOf(store as never, ST, date, TODAY, null)).filter((i) => i.kind !== "day.trend").map((i) => i.text));
/** 前後 1 か月の順位の候補の文と見出し（集まりに予報が入るかの場面。見出しも同じ印が要る）。 */
const rankTexts = (store: unknown, date: string) =>
  dayInsights(dayInputOf(store as never, ST, date, TODAY, null))
    .filter((i) => i.kind.startsWith("day.monthRank"))
    .flatMap((i) => [i.text, i.head ?? ""])
    .filter(Boolean);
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
const observedDayTexts = (store: unknown, date: string) =>
  dayInsights(dayInputOf(store as never, ST, date, LATER, null)).flatMap((i) => [i.text, i.head ?? ""]).filter(Boolean);
const pairTexts = (store: unknown, a: string, b: string) => pairInsights(pairInputOf(store as never, ST, a, b, null, TODAY)).map((i) => i.text);
const summaryTexts = (row: WeatherRow, past: boolean) =>
  summaryLines({ row, hours: [], feelWord: null, nextMin: null, daytime: { from: 516, to: 1045 }, sun: { rise: "6:45", set: "16:59" }, past }).map((l) => l.text);

/** 登録：文を作る所と、その所の場面。files は見張りで「登録済み」とみなすファイル。 */
const REGISTRY: { name: string; files: string[]; scenes: () => SentenceScenes }[] = [
  {
    name: "1 日の気づき（shared/insights の dayOwn・dayFlow・dayMonth、材料は dayInputOf）",
    files: ["shared/insights/day.ts", "shared/insights/month.ts", "shared/insights/words.ts"],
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
        plain: [...dayTexts(storeWith(FIXED, base), "2026-12-10"), ...dayTexts(storeWith(FIXED, { ...base, "2026-12-14": R("2026-12-14", "forecast", { max: 24, min: 4 }) }), TODAY)],
        // 12/10 の最高 22.14、前の日 19.26：表は 22.1 と 19.3 で差 2.8（引いてから丸めると 2.9）。
        diff: { texts: dayTexts(storeWith(FIXED, { ...base, "2026-12-09": R("2026-12-09", "actual", { max: 19.26 }), "2026-12-10": R("2026-12-10", "actual", { max: 22.14 }) }), "2026-12-10"), want: "2.8℃", wrong: "2.9℃" },
        // 12/10 の最低 3.44 は資料不足（気象庁の表の「]」）：文の材料から外す（冷え込みの文に 3.4 を出さない）。
        insufficient: { texts: [...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44, quality: { min: "insufficient" } }) }), "2026-12-09"), ...dayTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { min: 3.44, quality: { min: "insufficient" } }) }), "2026-12-10")], value: "3.4" },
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
        plain: pairTexts(storeWith(FIXED, base), "2026-12-10", "2025-12-10"),
        // 観測だけの場面：12/10 と前年の 12/10（どちらの前後 7 日も観測）。雨の違いのある組も。
        // 比較日の週が 7 日とも 3.0℃ 高い組（週の差を言い切る文）も入れる。
        observed: [
          ...pairTexts(storeWith(FIXED, base), "2026-12-10", "2025-12-10"),
          ...pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { rain: 12.04 }) }), "2026-12-10", "2025-12-10"),
          ...pairTexts(storeWith(FIXED, { ...base, ...Object.fromEntries([-3, -2, -1, 0, 1, 2, 3].map((k) => [addDays("2025-12-10", k), R(addDays("2025-12-10", k), "actual", { max: 23.04 })])) }), "2026-12-10", "2025-12-10"),
        ],
        // 対象日の雨 8.44 が資料不足：比べの文に出さない。
        insufficient: { texts: pairTexts(storeWith(FIXED, { ...base, "2026-12-10": R("2026-12-10", "actual", { rain: 8.44, quality: { rain: "insufficient" } }) }), "2026-12-10", "2025-12-10"), value: "8.4" },
      };
    },
  },
  {
    name: "1 日のまとめの文（src/daySummaryLines.ts summaryLines）",
    files: ["src/daySummaryLines.ts"],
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
      insufficient: { texts: summaryTexts(R("2026-12-10", "actual", { max: 23.44, quality: { max: "insufficient" } }), true), value: "23.4" },
    }),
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
  const registered = new Set(REGISTRY.flatMap((r) => r.files));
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
