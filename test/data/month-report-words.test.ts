// 月のレポートの文（12/12 意味修正、段1 月年 rd-1c）：寒暖差の日数の「少なくとも」と、同じ量の旬を「いちばん」と言わない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReport } from "../../src/ui/MonthReview";
import type { WeatherStore } from "../../src/data/store";
import { sameWeekdayBack } from "../../shared/prevYear";

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 7, ...o }) as WeatherRow;
type Extra = Partial<Pick<Parameters<typeof MonthReport>[0], "picked" | "typhoonKnown">> & { ds?: string[] };
const text = (rows: (WeatherRow | null)[], x: Extra = {}) => {
  const ds = x.ds ?? days;
  const daysB = ds.map((d) => sameWeekdayBack(d));
  const by = new Map<string, WeatherRow | null>(ds.map((d, i) => [d, rows[i]] as const));
  const store = { getDay: (_s: string, d: string) => ({ date: d, state: "ready", row: by.get(d) ?? null, kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") }) } as unknown as WeatherStore;
  return renderToStaticMarkup(createElement(MonthReport, { station: "47893", days: ds, daysB, parts: null, rows, rowsB: ds.map(() => null), picked: x.picked ?? false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: x.typhoonKnown ?? null, store }))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
};

/** 文の中の、head で始まる 1 文（。まで）。無ければ undefined（落ちたときに、出た文がそのまま見えるように）。 */
const sentence = (t: string, head: string) => t.match(new RegExp(`${head}[^。]*。`))?.[0];

describe("月のレポート：寒暖差 10℃ 以上の日数", () => {
  const wide = (d: string) => row(d, { max: 25, min: 10 });
  it("そろえば日数だけ", () => {
    expect(sentence(text(days.map((d, i) => (i < 3 ? wide(d) : row(d)))), "寒暖差")).toBe("寒暖差 10℃以上の日が 3日。");
  });
  it("最低が欠けた日があれば「少なくとも」（欠けた日を寒暖差の小さい日と数えない）", () => {
    expect(sentence(text(days.map((d, i) => (i < 3 ? wide(d) : i === 10 ? row(d, { min: null as unknown as number }) : row(d)))), "寒暖差")).toBe("寒暖差 10℃以上の日が 少なくとも 3日。");
  });
});

describe("月のレポート：いちばん雨の多かった旬", () => {
  it("1 つに決まれば言う（上旬 12 mm）", () => {
    const r = days.map((d, i) => row(d, { rain: i === 1 ? 12 : i === 15 ? 5 : 0 }));
    expect(sentence(text(r), "雨がいちばん多かったのは")).toBe("雨がいちばん多かったのは上旬（12mm）。");
  });
  it("見せる桁（mm の整数）で同じ量の旬が並べば言わない", () => {
    const r = days.map((d, i) => row(d, { rain: i === 1 ? 12.2 : i === 15 ? 11.9 : 0 }));
    expect(sentence(text(r), "雨がいちばん多かったのは")).toBeUndefined();
  });
});

describe("月のレポート：旬の区切り（上旬 1〜10 日・中旬 11〜20 日・下旬 21 日〜末日）", () => {
  it("10 日は上旬、11 日は中旬、20 日は中旬、21 日は下旬", () => {
    const r = days.map((d, i) => row(d, { max: i < 10 ? 10 : i < 20 ? 20 : 30 }));
    expect(text(r)).toMatch(/上旬 10\.0 .*中旬 20\.0 .*下旬 30\.0 /);
  });
});

describe("月のレポート：いちばん続いた日数", () => {
  it("選んだ日（日曜と月曜）では、日付が続く範囲だけで数える（11/1〜2 と 11/8〜9 は 2日）", () => {
    const ds = ["2026-11-01", "2026-11-02", "2026-11-08", "2026-11-09"];
    expect(sentence(text(ds.map((d) => row(d, { rain: 5 })), { ds, picked: true }), "雨（1mm以上）がいちばん続いたのは")).toBe("雨（1mm以上）がいちばん続いたのは 2日（11/1〜11/2）。");
  });
  it("雨の値が欠けた日があれば「少なくとも」", () => {
    const r = days.map((d, i) => row(d, { rain: i < 3 ? 5 : i === 20 ? (null as unknown as number) : 0 }));
    expect(sentence(text(r), "雨（1mm以上）がいちばん続いたのは")).toBe("雨（1mm以上）がいちばん続いたのは 少なくとも 3日（11/1〜11/3）。");
  });
});

describe("月のレポート：台風の記録がまだ無い日", () => {
  it("記録に入っていない日があれば、そう言い、「台風なし」とは言わない", () => {
    const record = { storms: [], ranges: [{ from: "2026-01-01", to: "2026-11-20", source: "best" as const }] };
    const t = text(days.map((d) => row(d)), { typhoonKnown: { none: false, record } });
    expect(sentence(t, "11/21〜11/30の台風は")).toBe("11/21〜11/30の台風は、まだ記録に入っていません。");
    expect(t).not.toContain("台風なし");
  });
});
