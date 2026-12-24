// 差の 1 文と「ここまで」の添え書き（shared/claims/dayDiff.ts の状態と shared/words/dayDiff.ts の言葉）。
// 12/24 まで、文は src/ui/chartDiff.ts の 1 つの関数が、項目の名前と相手の名前を文字で受け取って作っていた。前の作り方を試験の中に書き、
// 同じ文になることを総当たりで見る。
import { describe, expect, it } from "vitest";
import { dayDiff, type DayScope, restAheadOf } from "../../shared/claims/dayDiff";
import { formatNumber, roundJma } from "../../shared/numbers";
import { type RestTemp, restOutlook } from "../../shared/restTemp";
import { readSaid, say } from "../../shared/said";
import { dayDiffSaid, LEAD_NAME, restSaid } from "../../shared/words/dayDiff";
import { graphSeries } from "../../src/chartMetrics";
import { boardNote, partnerDay, partnerNoun } from "../../src/dayDiff";
import { shortDay } from "../../src/design/format";
import { METRICS } from "../../src/metrics";

const WORDS: Record<string, [string, string]> = { "℃": ["高い", "低い"], mm: ["多い", "少ない"], cm: ["多い", "少ない"], "%": ["高い", "低い"], "m/s": ["強い", "弱い"], h: ["長い", "短い"], hPa: ["高い", "低い"], km: ["長い", "短い"] };
/** 前の差の 1 文。 */
function sentenceBefore(label: string, unit: string, a: number | null, b: number | null, digits: number, who: string, future: boolean, cap?: number, apart = false, insufficient = false, note?: string): string | null {
  const words = WORDS[unit];
  if (!words || (a == null && b == null)) return null;
  if (insufficient && a != null && b != null) return `${label}は資料不足の値があるため、差は出せません`;
  if (a == null || b == null) return `${b == null ? `${who}の` : "この日の"}${label}を確認できず、差は出せません`;
  if (apart) return `${label}は、観測の方法が違う日どうしなので比べません`;
  const [capA, capB] = [cap != null && a >= cap, cap != null && b >= cap];
  const tail = future ? "見込み" : note ? `（${note}）` : "";
  if (capA && capB) return `${label}は両日とも${cap} ${unit}以上。差は分かりません`;
  if (capA || capB) {
    const word = capA ? words[0] : words[1];
    const least = Math.floor((capA ? cap! - b : cap! - a) * 10 ** digits + 1e-9) / 10 ** digits;
    return least <= 0 ? `${label}は${who}より${word}（差は分かりません）${tail}` : `${label}は、${who}より少なくとも${formatNumber(least, digits)} ${unit}${word}${tail}`;
  }
  const d = roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  if (d === 0) return `${label}はどちらも ${formatNumber(roundJma(a, digits), digits)}${unit}${note ? `（${note}）` : ""}`;
  return `${label}は${who}より ${formatNumber(Math.abs(d), digits)}${unit} ${d > 0 ? words[0] : words[1]}${tail}`;
}
/** 前の添え書き。 */
function restBefore(key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): string | undefined {
  const parts: string[] = [];
  if (rest && rest.min != null && rest.max != null) {
    const range = roundJma(rest.min, digits) === roundJma(rest.max, digits) ? formatNumber(rest.min, digits) : `${formatNumber(rest.min, digits)}〜${formatNumber(rest.max, digits)}`;
    parts.push(`${rest.from}〜${rest.to}時の予報は ${range}℃`);
  }
  const outlook = restOutlook(key, so, rest, digits);
  const ahead = outlook === "crosses" ? (key === "min" ? "まだ下がりそう" : "まだ上がりそう") : outlook === "open" ? "このあと変わることがある" : null;
  if (ahead) parts.push(parts.length ? `気温は${ahead}` : ahead);
  return parts.length ? parts.join("、") : undefined;
}

const VALUES = [null, -3.25, -0.04, 0, 0.05, 2.44, 2.46, 11.95, 12.04, 19.97, 20, 24.3];
const REST: (RestTemp | null)[] = [null, ...[true, false].flatMap((complete) => [[null, null], [-2.04, -1.96], [2.44, 2.41], [8, 15], [20, 20]].map(([min, max]) => ({ from: 14, to: 24, min: min!, max: max!, complete })))];

describe("差の 1 文と添え書き：前の作り方と同じ文", () => {
  it("単位・桁・上限・方法違い・資料不足・見込みの総当たり", () => {
    const wrong: string[] = [];
    let n = 0;
    for (const unit of [...Object.keys(WORDS), "MJ/㎡"])
      for (const digits of [0, 1])
        for (const cap of [undefined, 20])
          for (const apart of [false, true])
            for (const insufficient of [false, true])
              for (const future of [false, true])
                for (const a of VALUES)
                  for (const b of VALUES) {
                    const d = dayDiff(a, b, unit, digits, { target: future ? "forecast" : "settled" }, { cap, apart, insufficient });
                    const now = d && readSaid(dayDiffSaid(d, LEAD_NAME.visibilityMin, say`前年`));
                    const before = sentenceBefore("最小視程", unit, a, b, digits, "前年", future, cap, apart, insufficient);
                    n++;
                    if (now !== before) wrong.push(`前：${before}／今：${now}`);
                  }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(n).toBe(9 * 2 * 2 * 2 * 2 * 2 * 12 * 12);
  });
  it("今日ここまでの最高・最低の添え書きと、それを付けた文（このあとの予報 11 通り × 値の組）", () => {
    const wrong: string[] = [];
    for (const key of ["max", "min"] as const)
      for (const rest of REST)
        for (const a of VALUES) {
          const r = restAheadOf(key, a, rest, 1);
          const said = r && restSaid(r);
          const note = restBefore(key, a, rest, 1);
          if ((said ? readSaid(said) : undefined) !== note) wrong.push(`前：${note}／今：${said && readSaid(said)}`);
          const scope: DayScope = { target: "soFar", rest: r };
          for (const b of VALUES) {
            const d = dayDiff(a, b, "℃", 1, scope);
            const now = d && readSaid(dayDiffSaid(d, LEAD_NAME[key], say`昨日`));
            const before = sentenceBefore(`今日ここまでの${key === "max" ? "最高" : "最低"}`, "℃", a, b, 1, "昨日", false, undefined, false, false, note);
            if (now !== before) wrong.push(`前：${before}／今：${now}`);
          }
        }
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});

describe("名前", () => {
  it("差の 1 文の主語は、グラフの線の名前と同じ（上限のある視程は、項目の名前まで）", () => {
    // 主語になるのは、細い線（平均など）と肌感のほかの線。日射（MJ/㎡）は差の言葉を持たないので文が無い。
    const lines = METRICS.flatMap((m) => graphSeries(m).filter((s) => !s.thin && s.key !== "feel" && m.unit !== "MJ/㎡").map((s) => [s.key, m.id === "visibility" ? `${s.label}${m.label}` : s.label]));
    expect(Object.fromEntries(Object.entries(LEAD_NAME).map(([k, v]) => [k, readSaid(v)]))).toEqual(Object.fromEntries(lines));
  });
  it("相手の日付は、画面のほかの所の日付（shortDay）と同じ書き方", () => {
    for (const [d, day] of [["2025-12-25", "2026-12-24"], ["2026-12-20", "2026-12-24"], ["2005-01-01", "2026-12-24"], ["2024-02-29", "2024-03-01"]]) expect(readSaid(partnerDay(d!, day!))).toBe(shortDay(d!, day!, { weekday: true }));
  });
  it("相手の呼び方：今日を見ているときと、ほかの日を見ているとき", () => {
    const of = (day: string) => (["sameDate", "sameWeekday", "yesterday", "lastWeek", "nextWeek", "custom"] as const).map((m) => { const s = partnerNoun(m, day, "2026-12-24"); return s && readSaid(s); });
    expect(of("2026-12-24")).toEqual(["前年", "前年", "昨日", "先週", "来週", null]);
    expect(of("2026-12-20")).toEqual(["前年", "前年", "1日前", "1週前", "1週後", null]);
  });
});

describe("比べる表の下の 1 行", () => {
  it("今日ここまでの項目だけを並べ、添え書きは項目の名前で言う", () => {
    const max: DayScope = { target: "soFar", rest: { item: "max", range: null, later: "open" } };
    const min: DayScope = { target: "soFar", rest: null };
    const line = (items: Parameters<typeof boardNote>[0]) => { const s = boardNote(items); return s && readSaid(s); };
    expect(line([{ item: "max", scope: max }, { item: "min", scope: min }])).toBe("今日の最高・最低は今日ここまでの値で、差は今日ここまでの最高・最低との差。今日ここまでの最高は、このあと変わることがある");
    expect(line([{ item: "max", scope: max }, { item: "min", scope: { target: "soFar", rest: { item: "min", range: null, later: "crosses" } } }])).toBe("今日の最高・最低は今日ここまでの値で、差は今日ここまでの最高・最低との差。今日ここまでの最高は、このあと変わることがある。今日ここまでの最低は、まだ下がりそう");
    expect(line([{ item: "rain", scope: { target: "soFar", rest: { item: "rain", range: null, later: "open" } } }])).toBe("今日の降水量は今日ここまでの値で、差は今日ここまでの降水量との差。今日ここまでの降水量は、このあと増えることがある");
    expect(line([{ item: "max", scope: { target: "forecast" } }])).toBeNull();
    expect(line([])).toBeNull();
  });
});
