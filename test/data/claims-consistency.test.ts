// @vitest-environment jsdom
// 食い違い 0 の確かめ（段2 工程6、設計 第5版 7 章「食い違い・深さ：どちらも 0」）：同じ主張の鍵（その日の最高・最低・雨）の言葉を、
// 出す所ごとに取り出し、主張の言葉（src/claimWords.ts）とどれも同じかを数える。期待する出力先の集まりは先に固定する（下の PARTS）。
// 丸めの境目（19.96 → 20.0、9.84 → 9.8）・予報の日を置き、どこか 1 か所だけ別の計算・別の桁になると落ちる。答えは主張の言葉と、手で書いた値の両方。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import type { WeatherRow } from "../../shared/types";
import { claimValueText } from "../../src/claimWords";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";

const ST = "47893";
const noop = () => undefined;
const R = (date: string, type: "actual" | "forecast", max: number, min: number, quality: Record<string, string> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality, max, min, temp: (max + min) / 2, rain: 0, sun: 5.2, humidity: 62 }) as unknown as WeatherRow;
const nextOf = (d: string) => `${d.slice(0, 8)}${String(+d.slice(8) + 1).padStart(2, "0")}`;

/** 出す所（先に固定する集まり）と、そこから最高・最低の言葉を取り出すやり方。 */
const PARTS: { name: string; read: (row: WeatherRow, today: string) => { max?: string; min?: string } }[] = [
  {
    name: "ひと目",
    read: (row) => {
      const t = renderPart(DayGlance, { store: storeWith(FIXED, { [row.date]: row }), station: ST, date: row.date, kind: "fixed" });
      // 最高と最低は別の札（12/19 札の骨組みにそろえた）。
      return { max: t.match(/最高 ([\d.—]+\]?)℃/)?.[1], min: t.match(/最低 ([\d.—]+\]?)℃/)?.[1] };
    },
  },
  {
    name: "まとめの札",
    read: (row) => {
      // 比較日を置いた形（表の「最高℃」の行に今日と比較日が並ぶ）。比較日は別の値。
      const other = R("2025-11-03", "actual", 12.3, 4.5);
      const t = renderPart(DaySummaryCard, { store: storeWith(FIXED, { [row.date]: row, [other.date]: other }), station: ST, ask: { date: row.date, other: other.date }, typhoons: [] as never, onClose: noop });
      return { max: t.match(/最高℃ ([\d.—]+\]?)/)?.[1], min: t.match(/最低℃ ([\d.—]+\]?)/)?.[1] };
    },
  },
  {
    name: "1 日の画面の最高気温の行",
    read: (row, today) => {
      // 次の日：過ぎた日なら観測、先の日なら予報（X1 の比べは、日付で知り方を決める。12/17 PR 5b。前は過ぎた日の次の日も予報の行だった）。
      const next = R(nextOf(row.date), nextOf(row.date) < today ? "actual" : "forecast", 15, 7);
      const t = renderPart(DayDetail, { store: storeWith(FIXED, { [row.date]: row, [next.date]: next }), station: ST, date: row.date, today, metric: "temp" as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop }, (b) => (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click());
      return { max: t.match(/最高気温 ([\d.—]+\]?)℃/)?.[1] };
    },
  },
];

const SCENES: { name: string; row: WeatherRow; today: string; want: { max: string; min: string }; skip?: string[] }[] = [
  { name: "過ぎた日・丸めの境目", row: R("2025-11-10", "actual", 19.96, 9.84), today: "2026-12-13", want: { max: "20.0", min: "9.8" } },
  { name: "予報の日", row: R("2026-12-15", "forecast", 15.44, 6.25), today: "2026-12-13", want: { max: "15.4", min: "6.3" } },
  // 資料不足の日（気象庁の表の「]」、DS-10）：値は表のまま「]」を添える（12/14 試験の見直し C で、前の insufficient-mark.test.ts から移した場面）。
  // 1 日の画面の最高気温の行は、先頭の一言を押して開く文字のまとめの中にある。資料不足の最高は気づきの材料から外れ（DS-10）、
  // 先頭の一言が無いので開けない。この場面では見ない（確かめられないこと）。
  { name: "資料不足の日（最高が「]」）", row: R("2025-11-12", "actual", 23.44, 9.84, { max: "insufficient" }), today: "2026-12-13", want: { max: "23.4]", min: "9.8" }, skip: ["1 日の画面の最高気温の行"] },
];

describe("食い違い 0：同じ主張の言葉は、どの出す所でも同じ（段2 工程6）", () => {
  for (const s of SCENES)
    it(s.name, () => {
      const claim = { max: claimValueText(dayValueClaim(s.row, ST, "max"), 1), min: claimValueText(dayValueClaim(s.row, ST, "min"), 1) };
      // 主張の言葉そのものも手で書いた値と同じ（外れたら文字で知らせる。expect の比べは途中で切られる）
      const off = (["max", "min"] as const).filter((k) => claim[k] !== s.want[k]).map((k) => `主張の言葉：${k} ${claim[k]}（要る ${s.want[k]}）`);
      if (off.length) throw new Error(off.join("\n"));
      const mismatches = PARTS.filter((p) => !s.skip?.includes(p.name)).flatMap((p) => {
        const got = p.read(s.row, s.today);
        return (["max", "min"] as const).flatMap((k) => (got[k] !== undefined && got[k] !== claim[k] ? [`${p.name}の${k}：${got[k]}（主張は ${claim[k]}）`] : got[k] === undefined && k === "max" ? [`${p.name}の${k}：取り出せない`] : []));
      });
      if (mismatches.length) throw new Error(mismatches.join("\n"));
    });
});
