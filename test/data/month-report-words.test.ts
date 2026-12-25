// 月のレポートの文（12/12 意味修正、段1 月年 rd-1c）：寒暖差の日数の「少なくとも」と、同じ量の旬を「いちばん」と言わない。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { MonthReport } from "../../src/ui/month/MonthReport";
import { statsOf } from "../../src/monthStats";
import { fakeStore } from "../support/store";
import { sameWeekdayBack } from "../../shared/prevYear";

const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 12, rain: 0, sun: 7, ...o }) as WeatherRow;
type Extra = Partial<Pick<Parameters<typeof MonthReport>[0], "picked" | "typhoonKnown">> & { ds?: string[]; states?: Record<string, "empty"> };
const text = (rows: (WeatherRow | null)[], x: Extra = {}) => {
  const ds = x.ds ?? days;
  const daysB = ds.map((d) => sameWeekdayBack(d));
  const store = fakeStore({ days: Object.fromEntries(ds.map((d, i) => [d, rows[i]])), ...(x.states ? { states: x.states } : {}), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
  return renderToStaticMarkup(createElement(MonthReport, { station: "47893", days: ds, daysB, parts: null, mo: statsOf(store, "47893", ds), moB: statsOf(store, "47893", daysB), picked: x.picked ?? false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: x.typhoonKnown ?? null, store }))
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
  it("差は見せる桁（0.1℃）にそろえて比べる：16.4℃ と 6.4℃（そのまま引くと 9.999…）は 10.0℃ なので数え、9.9℃ は数えない（12/25）", () => {
    expect(16.4 - 6.4).toBeLessThan(10);
    const at = (max: number, min: number) => sentence(text(days.map((d, i) => (i === 4 ? row(d, { max, min }) : row(d)))), "寒暖差");
    expect(at(16.4, 6.4)).toBe("寒暖差 10℃以上の日が 1日。");
    expect(at(16.4, 6.5)).toBeUndefined();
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
  // 12/13 試験の在り方の外の審査 T1-06：台帳 Y4-c の「わけ」（雨が 0 日の枝）を、その枝を通る入力で見る。
  it("雨の値が欠けた日があり、取れた日に雨が無ければ「取れた N日の中では」（「雨の日はなかった」と言い切らない）", () => {
    const r = days.map((d, i) => row(d, { rain: i === 20 ? (null as unknown as number) : 0 }));
    expect(sentence(text(r), "雨の日はなかった") ?? sentence(text(r), "取れた")).toBe("取れた 29日の中では、雨（1mm以上）の日はなかった。");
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

// 強風・暴風の日数（12/13 段1 の完了審査 R1-01・R1-02）：品質を見た 3 値（shared/storm.ts の stormDays）。
describe("月のレポート：強風・暴風の日", () => {
  const calm = (d: string) => row(d, { windMax: 5, gust: 10 } as Partial<WeatherRow>);
  it("資料不足の最大風速 16 m/s では強風の日にしない（R1-01）", () => {
    const r = days.map((d, i) => (i === 3 ? ({ ...row(d, { windMax: 16, gust: 10 } as Partial<WeatherRow>), quality: { windMax: "insufficient" } } as WeatherRow) : calm(d)));
    expect(sentence(text(r), "強風・暴風")).toBeUndefined();
  });
  it("最大瞬間風速が欠けた日（最大風速 5 m/s）が残れば「少なくとも」（R1-02）", () => {
    const r = days.map((d, i) => (i === 3 ? row(d, { windMax: 16, gust: 20 } as Partial<WeatherRow>) : i === 10 ? row(d, { windMax: 5, gust: null } as unknown as Partial<WeatherRow>) : calm(d)));
    expect(sentence(text(r), "強風・暴風")).toBe("強風・暴風（風の目安）の日は 少なくとも 1日。");
  });
  it("全部の日が判定できれば確かな数", () => {
    const r = days.map((d, i) => (i === 3 ? row(d, { windMax: 16, gust: 20 } as Partial<WeatherRow>) : calm(d)));
    expect(sentence(text(r), "強風・暴風")).toBe("強風・暴風（風の目安）の日は 1日。");
  });
});

// 晴れの続いた日数（12/13 完了審査 R1-03・F-01、渡辺さん J3）：日照の欠けた日があれば「少なくとも」（雨と同じ）。
describe("月のレポート：晴れの続いた日数", () => {
  const sunText = (r: WeatherRow[]) => sentence(text(r), "日照 6時間以上の晴れの日は");
  it("11/4 の日照が欠けたら「いちばん続いたのは 少なくとも 3日」（11/4 も晴れなら 4 日続いていた）", () => {
    const r = days.map((d, i) => row(d, { sun: i < 3 ? 7 : i === 3 ? (null as unknown as number) : 0 }));
    expect(sunText(r)).toBe("日照 6時間以上の晴れの日は 少なくとも 3日、いちばん続いたのは 少なくとも 3日（11/1〜11/3）。");
  });
  it("そろえば確かな数", () => {
    const r = days.map((d, i) => row(d, { sun: i < 3 ? 7 : 0 }));
    expect(sunText(r)).toBe("日照 6時間以上の晴れの日は 3日、いちばん続いたのは 3日（11/1〜11/3）。");
  });
});

// 読み込み中の日（12/13 完了審査 F-03、渡辺さん J2 (a)）：読めた日の中に読み込み中の日を混ぜる（2b 章）。
describe("月のレポート：読み込み中の日", () => {
  const states = Object.fromEntries(days.slice(12).map((d) => [d, "empty" as const]));
  const r = days.map((d, i) => (i < 12 ? row(d, { rain: 0, sun: 7 }) : null));
  it("当月に読み込み中の日が残る間は、日数・続いた日数・目立った日の文を出さず、そろってから出すと言う", () => {
    const t = text(r, { states });
    expect(sentence(t, "読み込み中の日があるので")).toBe("読み込み中の日があるので、日数・続いた日数・目立った日は、そろってから出します。");
    expect(sentence(t, "取れた")).toBeUndefined();
    expect(sentence(t, "日照 6時間以上の晴れの日は")).toBeUndefined();
  });
  it("前年同曜日の側だけ読み込み中でも出さない（相手の側を空のままにしない）", () => {
    const t = text(days.map((d) => row(d, { rain: 0, sun: 7 })), { states: { [sameWeekdayBack(days[0])]: "empty" } });
    expect(sentence(t, "夏日（25℃以上）は")).toBeUndefined();
  });
  it("そろえば今までどおり言う", () => {
    expect(sentence(text(days.map((d) => row(d, { rain: 0, sun: 7 }))), "夏日（25℃以上）は")).toBe("夏日（25℃以上）は 0日。");
  });
});

// 12/13 段1 完了審査 段 3：壊しても落ちなかった所（RM05b・RM29・RM30）に、固定の入力の試験を足す。
describe("月のレポート：月が終わってから「いちばん多かった旬」を言う（台帳 Y2）", () => {
  const r = (n: number) => days.slice(0, n).map((d, i) => row(d, { rain: i === 1 ? 12 : 0 }));
  it("月の途中（11/1〜11/25、下旬はまだ途中）なら言わない", () => {
    expect(sentence(text(r(25), { ds: days.slice(0, 25) }), "雨がいちばん多かったのは")).toBeUndefined();
  });
  it("月がそろえば言う", () => {
    expect(sentence(text(r(30)), "雨がいちばん多かったのは")).toBe("雨がいちばん多かったのは上旬（12mm）。");
  });
});

describe("月のレポート：晴れの続いた日数の線は日照 6 時間（台帳 Y4）", () => {
  it("日照 2 時間の日は晴れの続きに入れない", () => {
    const r = days.map((d, i) => row(d, { sun: i < 3 ? 7 : i < 6 ? 2 : 0 }));
    expect(sentence(text(r), "日照 6時間以上の晴れの日は")).toBe("日照 6時間以上の晴れの日は 3日、いちばん続いたのは 3日（11/1〜11/3）。");
  });
});

describe("月のレポート：資料不足の日照は晴れの日に数えない（台帳 Y3、DS-10）", () => {
  it("11/2 の日照 7 時間が資料不足なら、晴れの日は 少なくとも 2日", () => {
    const r = days.map((d, i) => row(d, { sun: i < 3 ? 7 : 0, ...(i === 1 ? { quality: { sun: "insufficient" } } : {}) }) as WeatherRow);
    expect(sentence(text(r), "日照 6時間以上の晴れの日は")).toBe("日照 6時間以上の晴れの日は 少なくとも 2日。");
  });
});
