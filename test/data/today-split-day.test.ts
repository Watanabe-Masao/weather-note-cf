// 今日の分け方の部品（TodaySplit.tsx）：このあとの値と言葉は、残りの時間の予報の値で言う（日の予報の値は入れない）。
// 12/16 外部の点検 B02（渡辺さん「する」）で、前の決まり（日の値にそろえる、2026-11-24「揃えてください」、段2 の受け口 R2-TS の RD14）を改めた。
// 日の最高 23.0℃（表の欄だけの値）と、時間の最高 18.0℃ を分けた入力で、部品が時間の値で言うことを確かめる。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TodaySplit } from "../../src/ui/TodaySplit";
import type { WeatherRow } from "../../shared/types";

const base = { date: "2026-11-10", provider: "JMA", raw: {}, quality: {}, rain: 0 };
const rows = [14, 16, 18, 17].map((temp, i) => ({ ...base, type: i < 2 ? "actual" : "forecast", n: i + 1, temp }) as unknown as WeatherRow);
const text = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const render = (r = rows) => text(renderToStaticMarkup(createElement(TodaySplit, { rows: r, station: "47893", group: "temp", nextMin: null, nowTemp: null })));

describe("今日の分け方の部品は、このあとを残りの時間の予報で言う（RD14、12/16 改め）", () => {
  it("このあとの欄の最高は、時間の最高 18.0（日の最高を入れない）", () => {
    expect(render().match(/予報 このあと [^最]*最高 ([\d.]+)/)?.[1]).toBe("18.0");
  });
  it("言葉は、ここまでの観測と、このあとの予報の幅を分けて言う", () => {
    // 受け取った値が長いと試験の知らせで切れるので、文ごとに見る（12/16 break-check）。
    expect(render()).toContain("今日ここまでの最高は2時の 16.0℃。このあと（");
    expect(render().match(/このあと（[^。]*/)?.[0]).toBe("このあと（2〜4時）は 17.0〜18.0℃ の見込み");
  });
  it("「もう過ぎました」と言い切らない（観測が予報より高くても）", () => {
    const tie = [15, 19, 15, 16].map((temp, i) => ({ ...base, type: i < 2 ? "actual" : "forecast", n: i + 1, temp }) as unknown as WeatherRow);
    expect(render(tie)).not.toContain("もう過ぎました");
    expect(render(tie).match(/今日ここまでの最高[^。]*/)?.[0]).toBe("今日ここまでの最高は2時の 19.0℃");
  });
  it("このあとが 1 点なら幅でなく 1 つの値", () => {
    const one = [14, 16, 18, 17].map((temp, i) => ({ ...base, type: i < 3 ? "actual" : "forecast", n: i + 1, temp }) as unknown as WeatherRow);
    expect(render(one).match(/このあと（[^）]*）は [^。]*/)?.[0]).toBe("このあと（3〜4時）は 17.0℃ の見込み");
  });
  it("予報の気温が欠けた時刻があれば、予報のある時間の分だと言う", () => {
    const gap = [...rows.slice(0, 3), { ...base, type: "forecast", n: 4, temp: null } as unknown as WeatherRow];
    expect(render(gap).match(/このあと（[^）]*）は [^。]*/)?.[0]).toBe("このあと（2〜4時）は 18.0℃ の見込み（予報のある 1 時間分）");
  });
});
