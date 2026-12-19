// 季節の中の最高気温の札（src/ui/todayAnswer/seasonCard.tsx、設計 第 3 版の C）：一言は言葉の層の head・word・tail のまま、
// 図は主張の交点・代表日・端をそのまま描く（図の側で計算し直さない、STP-05）、今日の最高は今日のページの最高の札と同じ行の同じ値（STP-09・T-ST16）、
// 予報 → 途中の観測 → 確定で言い方が変わり、寒い側の途中の観測では札が出ない（STP-01・STP-09）。平年は高知の本物。
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { num } from "../../src/design/format";
import { todayAnswer } from "../../src/todayAnswer";
import { curveWindow, SEASON_PAST_DAYS, SeasonTile, seasonCardOf, seasonPastOf } from "../../src/ui/todayAnswer/seasonCard";
import { answerTile, tileValue } from "../../src/ui/todayAnswer/tiles";
import { day, STATION } from "../support/stage2Examples";

const T = "2026-12-19";
const normals = {
  period: "1991〜2020",
  days: new Map(
    readFileSync("research/standing-normal/data/kochi_normals_1991-2020.csv", "utf8")
      .trim()
      .split("\n")
      .slice(1)
      .map((l) => l.split(","))
      .map(([md, , max]) => [md!, { md: md!, max: Number(max) }] as const),
  ),
};
const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
// 予報より観測が高くなった（予報に届いた）ので、今日の最高はここまでの観測（下限）。
const soFar = (temp: number) => overlayObserved(day(T, "forecast", temp - 1, 2, 0), [obs(9, temp - 2), obs(13, temp)])!;
const card = (row: WeatherRow | null, today = T) => seasonCardOf(today, STATION, row, normals);
const html = (row: WeatherRow) => {
  const s = card(row);
  if (!s) throw new Error("no card");
  return { s, h: renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result })) };
};

describe("季節の中の最高気温の札", () => {
  it("予報 18.0℃：一言は旬だけ太字、図は 11/23 に交わる線と白抜きの今日、根拠は今日と今日の平年", () => {
    const { s, h } = html(day(T, "forecast", 18, 8, 0));
    expect(s.result.text).toBe("今日の最高気温は、11月下旬ごろの平年と同じくらいになる予報");
    expect(h).toContain('<span class="st-lead" data-side="warm">今日の最高気温は、<b>11月下旬</b>ごろの平年と同じくらいになる予報</span>');
    expect(h).toContain('data-mark="hit"');
    expect(h).toContain(">11/23<");
    expect(h).not.toContain('data-mark="extreme"');
    expect(h).toMatch(/data-mark="today"[^>]*fill="var\(--surface-raised\)"/);
    expect(h).toContain("今日 18.0℃（予報）・今日の平年 13.8℃");
    expect(h).toContain(">予報<");
  });
  it("確定の 9.6℃：交わる日が無く、1 年の端（1/24 の 11.8℃）から今日までの括弧", () => {
    const { s, h } = html(day(T, "actual", 9.6, 2, 0));
    expect(s.result.text).toBe("今日の最高気温は、いちばん寒いころの平年より低い");
    expect(h).toContain('data-side="cold"');
    expect(h).toContain('data-mark="extreme"');
    expect(h).toContain(">1/24<");
    expect(h).toContain(">11.8℃<");
    expect(h).toMatch(/data-mark="today"[^>]*fill="var\(--data-cold\)"|data-mark="today"[^>]*fill="#/);
    expect(h).toContain('aria-label="説明を開く"'); // 端は平年値の端で記録ではない、は ⓘ の中（STP-06）
  });
  it("図の窓はふだん −75〜+45 日、交点・端が近くか外なら入るまで広げる", () => {
    expect(curveWindow(card(day(T, "forecast", 18, 8, 0))!.c)).toMatchObject({ from: -75, to: 45 });
    const low = curveWindow(card(day(T, "actual", 9.6, 2, 0))!.c);
    expect([low.from, low.to, low.target]).toEqual([-75, 60, 36]);
    // 3/10 の 20℃ は 4 月の側：後ろへ広がる。窓は探した 183 日を越えない。
    const spring = curveWindow(card(day("2026-03-10", "actual", 22, 8, 0), "2026-03-10")!.c);
    expect(spring.target).toBeGreaterThan(35);
    expect(spring.to).toBeGreaterThanOrEqual(spring.target + 10);
    expect(spring.to).toBeLessThanOrEqual(183);
  });
  it("今日のページの最高の札と同じ行・同じ値（STP-09・T-ST16）：予報・途中の観測・確定", () => {
    const b = day(addDays(T, -364), "actual", 14, 6, 0);
    for (const row of [day(T, "forecast", 18, 8, 0), soFar(18.4), day(T, "actual", 18.6, 8, 0)]) {
      const ans = todayAnswer(T, STATION, { row, state: "ready" }, { row: b, state: "ready" }, null);
      const t = ans.lines.map(answerTile).find((x) => x?.key === "max")!;
      expect(tileValue(t, num(b.max))).toBeCloseTo(card(row)!.c.v, 6);
    }
  });
  it("切り替え（STP-01・STP-09）：予報 → 暖かい側の途中の観測は「ここまでの」→ 確定は「今日の」、寒い側の途中の観測は出ない", () => {
    expect(card(day(T, "forecast", 18, 8, 0))!.result.text).toMatch(/^今日の最高気温は、.*予報$/);
    expect(card(soFar(18.0))!.result.text).toBe("ここまでの最高気温は、11月下旬ごろの平年と同じくらい");
    expect(html(soFar(18.0)).h).toMatch(/data-mark="today"[^>]*fill="(?!var\(--surface-raised\))/);
    expect(html(soFar(18.0)).h).toContain("今日 18.0℃（ここまで）");
    expect(card(day(T, "actual", 18, 8, 0))!.result.text).toBe("今日の最高気温は、11月下旬ごろの平年と同じくらい");
    expect(card(soFar(17.2))).toBeNull(); // ここまで 17.2℃ は段 +1（ふつうの差の内）
    expect(card(soFar(9.6))).toBeNull();
    expect(card(day(T, "forecast", 9.6, 2, 0))!.result.text).toBe("今日の最高気温は、いちばん寒いころの平年より低くなる予報");
  });
  it("読み込み中（行・平年値が無い）と、ふつうの差（段 ±1）は出ない", () => {
    expect(card(null)).toBeNull();
    expect(seasonCardOf(T, STATION, day(T, "forecast", 18, 8, 0), null)).toBeNull();
    expect(card(day(T, "forecast", 15.5, 8, 0))).toBeNull();
    expect(seasonCardOf(T, "47662", day(T, "forecast", 18, 8, 0), normals)).toBeNull(); // 平年値が無い地点（散らばりの表は高知だけ）
  });
  it("これまでの日の最高気温は、確定の観測だけ細い線に（予報・欠けは点にしない）。線は窓の過ぎた側だけで、記録の無い日で切る", () => {
    const rows: Record<string, WeatherRow> = {};
    for (let i = 1; i <= SEASON_PAST_DAYS; i++) rows[addDays(T, -i)] = day(addDays(T, -i), "actual", 15 + (i % 3), 5, 0);
    rows[addDays(T, -2)] = day(addDays(T, -2), "forecast", 30, 5, 0);
    delete rows[addDays(T, -3)];
    const past = seasonPastOf(T, STATION, (d) => rows[d] ?? null);
    expect(past.length).toBe(SEASON_PAST_DAYS - 2);
    expect(past.some((p) => p.k === -2 || p.k === -3)).toBe(false);
    expect(past[0]).toEqual({ k: -SEASON_PAST_DAYS, v: 15 + (SEASON_PAST_DAYS % 3) });
    const s = card(day(T, "forecast", 18, 8, 0))!;
    const h = renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result, past }));
    // 記録の無い日（-3）と予報の日（-2）で切れて、続いた日ごとに 2 本の線（昨日 -1 だけの 1 点の線も 1 本）。昨日は今日の点へ点線でつなぐ。
    expect(h.split('data-mark="past"').length - 1).toBe(2);
    expect(h).toContain("これまでの日");
    expect(h).toContain('data-mark="past-join"');
    expect(h).toContain('data-mark="span"'); // 軸の上の「11/23〜今日」の帯
    const none = renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result }));
    expect(none).not.toContain('data-mark="past');
    expect(none).not.toContain(">これまでの日<");
  });
});
