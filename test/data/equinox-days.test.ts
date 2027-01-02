// 暦の豆知識「春分の日と秋分の日は、どう決まる？」：文の数と、図の年ごとの瞬間。
// 日付は国立天文台の 2050 年までの表（よくある質問 3-1 の写し：春分の日が 21 日の年、秋分の日が 22 日の年）と照らす。計算（astronomy-engine）とは別の出どころ。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NAOJ_SOLAR_TERMS, SOLAR_TERM_SOURCES } from "../../shared/solarTerms";
import { EQUINOX_DAYS as E } from "../../src/reading/equinoxDays";
import { EquinoxYearsFig, equinoxYears, isLeap, KINDS, momentWords, stepWords } from "../../src/reading/equinoxYears";

const SPRING_21 = [2027, 2031, 2035, 2039, 2043, 2047];
const AUTUMN_22 = [2024, 2028, 2032, 2036, 2040, 2044, 2045, 2048, 2049];
const [spring, autumn] = KINDS.map(equinoxYears) as [ReturnType<typeof equinoxYears>, ReturnType<typeof equinoxYears>];
const all = [...E.intro, ...E.how.before, ...E.why.body].flat();
const text = (id: string) => all.find((s) => s.id === id)!.text.replace(/\s/g, "");

describe("年ごとの瞬間", () => {
  it("2024〜2050 年の日付は、国立天文台の表と同じ。0 時の前後 2 分に入る年は無い", () => {
    expect([spring.length, autumn.length]).toEqual([27, 27]);
    expect(spring.map((r) => r.date)).toEqual(spring.map((r) => `${r.year}-03-${SPRING_21.includes(r.year) ? 21 : 20}`));
    expect(autumn.map((r) => r.date)).toEqual(autumn.map((r) => `${r.year}-09-${AUTUMN_22.includes(r.year) ? 22 : 23}`));
  });
  it("点は 2 日の目盛りの中で、0 時の線のどちら側かが日付と合う", () => {
    KINDS.forEach((k, j) => [spring, autumn][j]!.forEach((r) => {
      expect(r.hour > 0 && r.hour < 48).toBe(true);
      expect(Number(r.date!.slice(8))).toBe(r.hour < 24 ? k.left : k.left + 1);
    }));
  });
  it("発表された年だけ言い切り、先の年は「ごろ」。日付の決まらない年は時刻を言わない", () => {
    expect(spring.filter((r) => r.official).map((r) => r.year)).toEqual(Object.keys(NAOJ_SOLAR_TERMS).map(Number).filter((y) => y >= 2024)); // 年は字で固定しない：暦要項の表に足した年は、自動で「発表された暦」になる
    expect(momentWords(spring[2]!)).toBe("23時46分");
    expect([...spring, ...autumn].filter((r) => r.official === momentWords(r).endsWith("ごろ"))).toEqual([]);
    // 国立天文台「二十四節気・雑節 長期版」の時刻（秒は四捨五入されている）
    expect([spring[6]!, spring[17]!, autumn[17]!, autumn[21]!].map(momentWords)).toEqual(["22時52分ごろ", "15時7分ごろ", "0時27分ごろ", "23時33分ごろ"]);
    expect(momentWords({ ...spring[9]!, date: null })).toBe("0時のすぐそば");
  });
  it("文の数：毎年 6 時間たらず遅く、うるう年に戻り、戻る先は四年前より 45 分ほど早い", () => {
    for (const rows of [spring, autumn])
      rows.forEach((r, i) => {
        if (i === 0) return;
        const d = r.hour - rows[i - 1]!.hour;
        if (isLeap(r.year)) expect([d < -17.9, d > -18.6, stepWords(rows, i)]).toEqual([true, true, "うるう年。前の年より、およそ18時間はやい"]);
        else expect([d > 5.4, d < 6.1, stepWords(rows, i)]).toEqual([true, true, "前の年より、およそ6時間おそい"]);
      });
    const back = [spring, autumn].flatMap((rows) => rows.flatMap((r, i) => (i >= 4 && isLeap(r.year) ? [(rows[i - 4]!.hour - r.hour) * 60] : [])));
    const mean = back.reduce((a, b) => a + b, 0) / back.length;
    expect(Math.abs(mean - 45)).toBeLessThan(5);
    expect([Math.min(...back) > 0, Math.max(...back) < 61]).toEqual([true, true]); // どのうるう年も、四年前より早い側（年ごとの幅は 20 分から 1 時間ほど）
    expect(E.how.caption).toContain("四年前より、平均して 45 分ほど早い");
    const d = [spring, autumn].flatMap((rows) => rows.slice(1).flatMap((r, i) => (isLeap(r.year) ? [] : [r.hour - rows[i]!.hour])));
    expect(Math.min(...d) > 5.5 && Math.max(...d) < 6.1 && Math.abs(d.reduce((a, b) => a + b, 0) / d.length - 5.81) < 0.05).toBe(true);
    expect(text("p-5")).toBe("春分から次の春分までは、平均して365日と6時間たらず。だから瞬間は、一年に6時間ほどずつ遅くなります。");
    expect(text("p-6")).toContain("うるう年の2月29日が、暦の日付を引きもどします");
    expect(text("p-2")).toContain("前の年の二月に決まります");
    expect(text("p-4")).toContain("越える瞬間が、春分と秋分です");
    expect(E.how.caption).toContain("塗った点は、発表された暦の時刻。白ぬきの点は、計算による予想です");
    expect(text("p-3")).toContain("春に南から北へ、秋に北から南へ");
    expect(text("p-7")).toContain("日本の夜の0時");
    expect(text("p-11")).toBe("発表された中では、2026年の春分が3月20日の23時46分。あと14分で、3月21日でした。");
  });
  it("0 時にいちばん近い年（p-9b・p-11）：計算の年では 2041 年と 2045 年の秋分（27 分ほどあとと前）、発表された年では 2026 年の春分。秒まで見て比べる", () => {
    const near = [...spring.map((r) => ({ ...r, id: "shunbun" as const })), ...autumn.map((r) => ({ ...r, id: "shubun" as const }))].map((r) => {
      const min = r.official ? r.h * 60 + r.m : ((SOLAR_TERM_SOURCES.compute(r.year, r.id)! / 60_000 + 540) % 1440);
      return { key: `${r.year} ${r.id}`, official: r.official, at: momentWords(r), d: Math.min(min, 1440 - min) };
    }).sort((a, b) => a.d - b.d);
    expect(near.find((x) => x.official)!.key).toBe("2026 shunbun");
    const [first, second, third] = near.filter((x) => !x.official);
    expect([first!.key, first!.at, second!.key, second!.at]).toEqual(["2041 shubun", "0時27分ごろ", "2045 shubun", "23時33分ごろ"]);
    expect([Math.round(first!.d), Math.round(second!.d)]).toEqual([27, 27]);
    expect(third!.d - second!.d).toBeGreaterThan(5); // 2 つだけを挙げてよい：3 番めははっきり遠い
    expect(first!.d).toBeGreaterThan(20); // 「考えにくい年ばかり」：いまの計算と暦要項の差（最大 1 分）よりずっと遠い
    expect(text("p-9b")).toContain("2041年と2045年の秋分。0時の27分ほどあとと、27分ほど前です。");
  });
  it("描いた図：0 時の線の左に前の日、右に次の日の字。線は日本の夜の 0 時と書く。塗った点は発表された年", () => {
    const svg = renderToStaticMarkup(createElement(EquinoxYearsFig));
    const x = (w: string) => Number(new RegExp(`<text x="([-0-9.]+)"[^>]*>${w}<`).exec(svg)![1]);
    const line = Number(/<line class="rd-dr-tick" x1="([-0-9.]+)"/.exec(svg)![1]);
    expect([x("日本の夜の0時"), x("3月20日") < line, x("3月21日") > line]).toEqual([line, true, true]);
    expect([...svg.matchAll(/<circle class="([^"]*)"/g)].map((m) => m[1])).toEqual(["rd-dr-sun", "rd-dr-sun", "rd-dr-sun"]); // はじめは 2026 年
    expect(svg).toContain("2026年。春分の瞬間は23時46分、春分の日は3月20日、日時のもとは発表された暦");
  });
  it("資料は全部どこかで使い、「今日・明日」を言わない", () => {
    const used = new Set(all.flatMap((s) => (s.support ?? []).flatMap((u) => (u.type === "資料" ? [u.id] : []))));
    expect(E.sources.map((s) => s.id).filter((x) => !used.has(x))).toEqual([]);
    expect(all.filter((s) => /今日|明日|昨日/.test(s.text))).toEqual([]);
  });
});
