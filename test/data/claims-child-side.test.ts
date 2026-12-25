// @vitest-environment jsdom
// 主張へ移した所の「子の側」の守り（12/14 段2 の完了審査 A の SA-C-05、B の C11・C12・S4・S4c）。
// 移したあと、前の関数を守る試験は通り続けるが、画面が通る道は主張の言葉・主張を作る所に替わった。そこが注記やわけを落としても
// 落ちる試験が無かった。ここでは、主張の言葉と、主張を作る所（店から作る・部品が渡す）を直に確かめる。答えは手で書いた。
// （「]」を落とす C11・M19 は下の「日のカードの欄」と、食い違い 0 の資料不足の日（台帳 C22-f）。12/14 試験の見直し C で 1 か所にした）
import { noonOf } from "../support/x1";
import { describe, it } from "vitest";
import { LEAP_DAY_TEXT } from "../../shared/calendar";
import { dayValueClaim } from "../../shared/claims/day";
import { dayInsights } from "../../shared/insightText";
import { dayOwn } from "../support/insightText";
import type { Claim } from "../../shared/claims/types";
import type { WeatherRow } from "../../shared/types";
import { claimCellText } from "../../src/claimPeriodWords";
import { claimDiffText } from "../support/signedText";
import { claimValueText } from "../../src/claimWords";
import { claimMissingText, dayClaimOf } from "../../src/data/dayClaimOf";
import { dayInputOf } from "../../src/data/insightInput";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const ST = "47893";
const TODAY = "2026-12-13";
const noop = () => undefined;
/** 外れたら出た文字をそのまま知らせる（expect の比べは途中で切られる）。 */
function same(got: unknown, want: unknown) {
  if (got !== want) throw new Error(`出た：${String(got)}\n要る：${String(want)}`);
}
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;

describe("店から作る日の主張：値が無いわけ（M24・M23）", () => {
  const why = (store: unknown, date: string) => {
    const c = dayClaimOf(store as never, ST, date, TODAY, "max");
    return `${c.value.why}｜${claimMissingText(c, TODAY) ?? "（言わない）"}`;
  };
  it("読み込み中の日は「読み込み中」で、無いとは言わない（DS-10「まだ分からないを、ないと同じに見せない」）", () => {
    same(why(storeWith(FIXED, {}, {}, { days: { "2026-12-10": "empty" } }), "2026-12-10"), "loading｜（言わない）");
  });
  it("過ぎた日で行が無い：見つからない（まだ出ていないのか、観測していないのかは分からない）", () => {
    same(why(storeWith(FIXED, {}), "2026-12-10"), "undetermined｜この日の記録が見つかりません（まだ出ていないのか、観測していないのかは分かりません）");
  });
  it("先の日で行が無い：予報の範囲の外なので「この日の予報はありません」（過ぎた日の言い方にしない）", () => {
    same(why(storeWith(FIXED, {}), "2026-12-30"), "outside｜この日の予報はありません");
  });
  it("取得に失敗した日：取れませんでした", () => {
    same(why(storeWith(FIXED, {}, {}, { days: { "2026-12-10": "error" } }), "2026-12-10"), "failed｜この日の記録を取れませんでした");
  });
  it("行の無い今日：問いは 1 日の予報なので保証も予報。言い方は今までどおり「記録が見つかりません」（12/15 渡辺さん「おすすめで」、day.target@2）", () => {
    const c = dayClaimOf(storeWith(FIXED, {}) as never, ST, TODAY, TODAY, "max");
    same(`${c.key.def}｜${c.guarantee}`, "day.max.forecast｜forecast");
    same(why(storeWith(FIXED, {}), TODAY), "undetermined｜この日の記録が見つかりません（まだ出ていないのか、観測していないのかは分かりません）");
    same(why(storeWith(FIXED, {}, {}, { days: { [TODAY]: "error" } }), TODAY), "failed｜この日の記録を取れませんでした");
  });
});

describe("日のカードの欄（月の日ごとの面。M19、B の C11）", () => {
  it("雨の量が資料不足でも「]」（入口は項目によらない）", () => {
    same(claimValueText(dayValueClaim(R("2026-12-10", "actual", { rain: 8.44, quality: { rain: "insufficient" } }), ST, "rain"), 1), "8.4]");
  });
  it("ひと目の降水の札：雨の量が資料不足なら「8.4]」（部品も同じ入口を通る）", () => {
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { "2026-12-10": R("2026-12-10", "actual", { rain: 8.44, quality: { rain: "insufficient" } }) }), station: ST, date: "2026-12-10", kind: "確定" });
    same(t.match(/降水 (?:雨あり )?([\d.]+\]?)mm/)?.[1], "8.4]");
  });
  it("資料不足の値の「]」は 1 つ（欄の言葉も値の言葉の入口を通る。「]]」にしない）", () => {
    const ins = R("2026-12-10", "actual", { max: 23.44, quality: { max: "insufficient" } });
    same(claimCellText(dayValueClaim(ins, ST, "max"), 1), "23.4]");
  });
});

describe("組の差の文字（月・年のタイル。M17・M18、B の C12）", () => {
  const claim = (pairA: number, pairB: number, conds: Record<string, unknown> = {}) =>
    ({ key: {}, value: { kind: "fixed", v: pairA - pairB, unit: "mm" }, marks: {}, conds: { pairA, pairB, ...conds }, guarantee: "observed", source: "" }) as unknown as Claim;
  it("差は見せる桁どうし（22.1 − 21.3 = 0.8。引いてから丸めると 0.9）", () => {
    same(claimDiffText(claim(22.14, 21.26), 1), "+0.8");
  });
  it("組が欠けたら比べた日数を添える", () => {
    same(claimDiffText(claim(30, 20, { pairs: 27, expectedPairs: 30 }), 1), "+10.0（27日で）");
  });
  it("相手の無い日（うるう日）を足していれば、その断りも添える", () => {
    same(claimDiffText(claim(30, 20, { pairs: 364, expectedPairs: 365, onlyUsed: ["2028-02-29"] }), 1), `+10.0（364日と${LEAP_DAY_TEXT}で）`);
  });
});

describe("1 日のまとめの札：比べる側には比べる日の値（M11）", () => {
  it("12/10 の最高 20.0 と 12/3 の最高 15.0：2 つの欄は別の数", () => {
    const store = storeWith(FIXED, { "2026-12-10": R("2026-12-10", "actual"), "2026-12-03": R("2026-12-03", "actual", { max: 15.04, min: 8.06, rain: 3.04 }) });
    const t = renderPart(DaySummaryCard, { store, station: ST, ask: { date: "2026-12-10", other: "2026-12-03" }, typhoons: [] as never, onClose: noop });
    same(`${t.match(/最高℃ ([\d.—]+) ([\d.—]+)/)?.slice(1).join(" ")}｜${t.match(/最低℃ ([\d.—]+) ([\d.—]+)/)?.slice(1).join(" ")}｜${t.match(/降水mm ([\d.—]+) ([\d.—]+)/)?.slice(1).join(" ")}`, "20.0 15.0｜12.1 8.1｜0.0 3.0");
  });
});

describe("短い形の予報の印（B の S4・S4c）", () => {
  it("前後 1 か月の順位：集まりに予報が入れば、短い形の行にも予報の印", () => {
    const rows: Record<string, WeatherRow> = {};
    for (let i = 0; i < 70; i++) {
      const d = new Date(Date.UTC(2026, 9, 20 + i)).toISOString().slice(0, 10);
      rows[d] = R(d, d > TODAY ? "forecast" : "actual", d === "2026-12-12" ? { max: 5.04 } : {});
    }
    const i = dayInsights(dayInputOf(storeWith(FIXED, rows) as never, ST, "2026-12-12", TODAY, null, noonOf(TODAY))).find((q) => q.kind === "day.monthRank.max");
    same(i?.rows?.[0]?.fc, true);
  });
  it("予報の日の寒暖差：短い形の行にも予報の印", () => {
    const own = dayOwn({ date: "2026-12-15", today: TODAY, row: R("2026-12-15", "forecast", { max: 25.04, min: 10.06 }), prev: null, next: null, prevWeek: null, nextWeek: null, before: [], after: [] } as never);
    same(own.find((q) => q.kind === "day.diurnal")?.rows?.[0]?.fc, true);
  });
});
