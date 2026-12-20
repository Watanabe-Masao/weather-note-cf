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

const html2 = (row: WeatherRow, today: string) => {
  const s = card(row, today);
  if (!s) throw new Error("no card");
  return { s, h: renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result })) };
};

describe("季節の中の最高気温の札", () => {
  it("予報 18.0℃（冬の暖かさ）：一言は季節名だけ太字、図は春の側 3/29 に交わる線と白抜きの今日、根拠は旬と今日と今日の平年", () => {
    const { s, h } = html(day(T, "forecast", 18, 8, 0));
    expect(s.result.text).toBe("春のような暖かさになる予報");
    expect(h).toContain('<span class="st-lead" data-side="warm"><span class="sr-only">今日の最高気温は、</span><b>春</b>のような暖かさになる予報</span>');
    expect(h).toContain('data-mark="hit"');
    expect(h).toContain(">3/29<");
    expect(h).not.toContain(">11/23<"); // いちばん近い交点（秋の側）は図に出さない
    expect(h).toContain('<span class="st-basis">最高気温は 3月下旬ごろの平年と同じくらいになる予報</span><br/><span class="st-scope">');
    // 季節名で言う札：境目（3/1）の印と両側の季節名、軸の上の帯は無し（100 日の帯は今日の点と交点より強くなる）。
    expect(h).toMatch(/data-mark="season-edge".*>冬<.*>春</);
    expect(h).not.toContain('data-mark="span"');
    expect(h).not.toContain('data-mark="extreme"');
    expect(h).toMatch(/data-mark="today"[^>]*fill="var\(--surface-raised\)"/);
    expect(h).toContain("今日 18.0℃（予報）・今日の平年 13.8℃");
    expect(h).toContain(">予報<");
  });
  it("SW-T01・T03・T04 季節の境目は今日と交点の間の全部を描き、太字と項目の色は一言の季節だけ（外部実装レビュー SW-01・03）", () => {
    const edgesOf = (h: string) => [...h.matchAll(/data-mark="season-edge" data-season="(.)"/g)].map((m) => m[1]);
    const boldOf = (h: string) => [...h.matchAll(/font-weight="700" style="fill:#[0-9a-f]+">(.)</g)].map((m) => m[1]);
    // 1/1 の 26.0℃：交点 6/1（夏）。冬→春→夏の 2 つの境目、強調は夏だけ。
    const t01 = html2(day("2026-01-01", "actual", 26, 8, 0), "2026-01-01");
    expect(t01.s.result.text).toBe("夏のような暑さ");
    expect(edgesOf(t01.h)).toEqual(["春", "夏"]);
    expect(boldOf(t01.h)).toEqual(["夏"]);
    // 3/20 の 11.8℃：過ぎた側の 1/28（冬）を指す。強調は左の冬で、今日の春ではない。
    const t03 = html2(day("2026-03-20", "actual", 11.8, 4, 0), "2026-03-20");
    expect(t03.s.result.text).toBe("冬のような寒さ");
    expect(edgesOf(t03.h)).toEqual(["春"]);
    expect(boldOf(t03.h)).toEqual(["冬"]);
    // 交点が 5/30 と 6/1 の境：季節名・旬・図がそろって変わる。
    const t04a = html2(day("2026-01-01", "actual", 25.9, 8, 0), "2026-01-01");
    expect(t04a.s.result.text).toBe("春のような暖かさ");
    expect(t04a.h).toContain("最高気温は 5月下旬ごろの平年と同じくらい");
    expect(edgesOf(t04a.h)).toEqual(["春"]);
    expect(t01.h).toContain("最高気温は 6月上旬ごろの平年と同じくらい");
    expect(t01.h).toContain(">6/1<");
  });
  it("SW-T02 先の側に交点が無い冬の暖かい日は、季節名を言わず旬で言い、境目も描かない（外部実装レビュー SW-02）", () => {
    const t = html2(day("2026-01-01", "actual", 30, 8, 0), "2026-01-01");
    expect(t.s.result.text).toBe("今日の最高気温は、9月中旬ごろの平年と同じくらい");
    expect(t.h).not.toContain('data-mark="season-edge"');
    // 1/1 で値を上げていくと、季節名は 春 → 夏 → 言わない の順だけ（夏から秋へ飛ばない）。
    const names = Array.from({ length: 81 }, (_, i) => 22 + i / 10).map((v) => card(day("2026-01-01", "actual", v, 8, 0), "2026-01-01")?.result.bindings.season ?? "");
    const order = names.filter((n, i) => i === 0 || n !== names[i - 1]);
    expect(order).toEqual(["春", "夏", ""]);
  });
  it("季節名で言う札の ⓘ に季節名の説明、読み上げの頭に「今日の最高気温は、」（SW-04・5 章）", () => {
    const { h } = html(day(T, "forecast", 18, 8, 0));
    expect(h).toContain('<span class="sr-only">今日の最高気温は、</span>');
    const s = card(day("2026-10-20", "actual", 29, 18, 0), "2026-10-20")!;
    const plain = renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result }));
    expect(plain).not.toContain("sr-only");
  });
  it("確定の 9.6℃（1 年の平年の端より低い）は札を出さない（12/19 渡辺さん「これだけ不要」）", () => {
    expect(card(day(T, "actual", 9.6, 2, 0))).toBeNull();
    expect(card(day(T, "forecast", 9.6, 2, 0))).toBeNull();
  });
  it("夏の 36.0℃（1 年の平年の端より高い）も札を出さない（誤解を生みやすい、12/19 渡辺さん）", () => {
    expect(card(day("2026-08-01", "actual", 36, 26, 0), "2026-08-01")).toBeNull();
  });
  it("図の窓はふだん −75〜+45 日、交点・端が近くか外なら入るまで広げる", () => {
    expect(curveWindow(card(day("2026-10-20", "actual", 29, 18, 0), "2026-10-20")!.c)).toMatchObject({ from: -75, to: 45 });
    // 冬の暖かさは春の側（+100 日）を指すので、そこまで前へ広げる。
    expect(curveWindow(card(day(T, "forecast", 18, 8, 0))!.c)).toMatchObject({ from: -30, to: 120, target: 100 }); // 先へ広げたら過ぎた側は 30 日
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
    expect(card(day(T, "forecast", 18, 8, 0))!.result.text).toBe("春のような暖かさになる予報");
    // ここまでの値には季節名を言わない（あとで上がりうる）。旬は同じ春の側。
    expect(card(soFar(18.0))!.result.text).toBe("ここまでの最高気温は、3月下旬ごろの平年と同じくらい");
    expect(html(soFar(18.0)).h).toMatch(/data-mark="today"[^>]*fill="(?!var\(--surface-raised\))/);
    expect(html(soFar(18.0)).h).toContain("今日 18.0℃（ここまで）");
    expect(card(day(T, "actual", 18, 8, 0))!.result.text).toBe("春のような暖かさ");
    expect(card(soFar(17.2))).toBeNull(); // ここまで 17.2℃ は段 +1（ふつうの差の内）
    expect(card(soFar(9.6))).toBeNull();
  });
  it("読み込み中（行・平年値が無い）と、ふつうの差（段 ±1）は出ない", () => {
    expect(card(null)).toBeNull();
    expect(seasonCardOf(T, STATION, day(T, "forecast", 18, 8, 0), null)).toBeNull();
    expect(card(day(T, "forecast", 15.5, 8, 0))).toBeNull();
    expect(seasonCardOf(T, "47662", day(T, "forecast", 18, 8, 0), normals)).toBeNull(); // 平年値が無い地点（散らばりの表は高知だけ）
  });
  it("これまでの日の最高気温は、確定の観測だけ細い線に（予報・欠けは点にしない）。線は窓の過ぎた側だけで、記録の無い日で切る", () => {
    const P = "2026-10-20";
    const rows: Record<string, WeatherRow> = {};
    for (let i = 1; i <= SEASON_PAST_DAYS; i++) rows[addDays(P, -i)] = day(addDays(P, -i), "actual", 15 + (i % 3), 5, 0);
    rows[addDays(P, -2)] = day(addDays(P, -2), "forecast", 30, 5, 0);
    delete rows[addDays(P, -3)];
    const past = seasonPastOf(P, STATION, (d) => rows[d] ?? null);
    expect(past.length).toBe(SEASON_PAST_DAYS - 2);
    expect(past.some((p) => p.k === -2 || p.k === -3)).toBe(false);
    expect(past[0]).toEqual({ k: -SEASON_PAST_DAYS, v: 15 + (SEASON_PAST_DAYS % 3) });
    const s = card(day(P, "actual", 29, 18, 0), P)!; // 同じ季節の中の札（旬で言う・窓はふだん）
    const h = renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result, past }));
    // 記録の無い日（-3）と予報の日（-2）で切れて、続いた日ごとに 2 本の線（昨日 -1 だけの 1 点の線も 1 本）。昨日は今日の点へ点線でつなぐ。
    expect(h.split('data-mark="past"').length - 1).toBe(2);
    expect(h).toContain("これまでの日");
    expect(h).toContain('data-mark="past-join"');
    expect(h).toContain('data-mark="span"'); // 軸の上の「9/20〜今日」の帯
    const none = renderToStaticMarkup(createElement(SeasonTile, { c: s.c, result: s.result }));
    expect(none).not.toContain('data-mark="past');
    expect(none).not.toContain(">これまでの日<");
  });
});
