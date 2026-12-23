// 気象の判定条件の正本（shared/weatherThresholds.ts）と言葉の境目（ledger の WORD_BOUNDS）、意味の解析条件の記録
// （WPE M6 Phase 7 P4a、P4 設計審査 12/9 M6-P4-01〜05）。
// 記録を書き直すのは、判定条件を意図して変える PR だけ（意味の rev を上げる）：WPE_WRITE=1 npx vitest run test/wpe/thresholds.test.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { meets, TH, type Threshold } from "../../shared/weatherThresholds";
import { MEANINGS, WORD_BOUNDS } from "../../shared/wpe/ledger";
import { mayWrite } from "../support/golden";

const record = (name: string, now: unknown) => {
  const file = join(__dirname, name);
  if (mayWrite(file, "WPE_WRITE")) writeFileSync(file, `${JSON.stringify(now, null, 1)}\n`);
  return JSON.parse(readFileSync(file, "utf8"));
};

describe("判定条件の定義（意味ごとに 1 つ）", () => {
  it("境界の試験：直前・ちょうど・直後（設計審査の表）", () => {
    const cases: [Threshold, number[], boolean[]][] = [
      [TH.rainDay, [0.9, 1.0, 1.1], [false, true, true]],
      [TH.rain10Day, [9.9, 10.0, 10.1], [false, true, true]],
      [TH.calendarRainShown, [0.9, 1.0, 1.1], [false, true, true]],
      [TH.hourRainLikely, [0.4, 0.5, 0.6], [false, true, true]],
      [TH.summerDay, [24.9, 25.0, 25.1], [false, true, true]],
      [TH.midsummerDay, [29.9, 30.0, 30.1], [false, true, true]],
      [TH.winterDay, [-0.1, 0.0, 0.1], [true, false, false]],
      [TH.visPoor, [4.9, 5.0, 5.1], [true, false, false]],
      [TH.dayRainAny, [-0.1, 0, 0.1], [false, false, true]],
      [TH.hourRainAny, [-0.1, 0, 0.1], [false, false, true]],
      [TH.sunnyDay, [5.9, 6.0, 6.1], [false, true, true]],
      [TH.wideRangeDay, [9.9, 10.0, 10.1], [false, true, true]],
      [TH.estimatedSunny, [0.59, 0.6, 0.61], [false, true, true]],
      [TH.estimatedPartlySunny, [0.24, 0.25, 0.26], [false, true, true]],
      [TH.estimatedRainyDay, [0.9, 1.0, 1.1], [false, true, true]],
    ];
    for (const [th, vs, want] of cases) expect(vs.map((v) => meets(th, v)), th.id).toEqual(want);
    expect(cases.length).toBe(Object.keys(TH).length);
  });

  it("移すだけ：移す前の画面の条件（向き・値）と同じ。値が同じでも意味の違う定義は別の名前（カレンダーの表示と雨の日の数え）", () => {
    const before: Record<keyof typeof TH, [string, number]> = {
      rainDay: [">=", 1],
      // 12/22 割合の札（10mm以上）で足した新しい定義（移したものではない）
      rain10Day: [">=", 10],
      calendarRainShown: [">=", 1],
      summerDay: [">=", 25],
      midsummerDay: [">=", 30],
      winterDay: ["<", 0],
      dayRainAny: [">", 0],
      hourRainLikely: [">=", 0.5],
      hourRainAny: [">", 0],
      visPoor: ["<", 5],
      sunnyDay: [">=", 6],
      wideRangeDay: [">=", 10],
      // 12/18 V15：shared/dayWeather.ts の直書き（SUNNY_SHARE 0.6・CLOUDY_SHARE 0.25・RAINY_MM 1）を移した（値と向きは同じ）
      estimatedSunny: [">=", 0.6],
      estimatedPartlySunny: [">=", 0.25],
      estimatedRainyDay: [">=", 1],
    };
    expect(Object.fromEntries(Object.entries(TH).map(([k, t]) => [k, [t.cmp, t.value]]))).toEqual(before);
    // 12/20「同じの線を 1 か所に」：flow.same・month.aheadSame・issue.hit（どれも 1）を nearSame 1 つに移した（値は同じ）
    // 12/24 渡辺さん：1℃ の線を意味ごとの 4 つの名前に分けた（置き場はここ 1 か所、数は同じ 1）
    expect(WORD_BOUNDS).toEqual({ nearSame: { run: 1, word: 1, week: 1, hit: 1 }, tempSame: { month: 0.5, year: 0.3 }, rainSame: { month: { mm: 5, share: 0.15 }, year: { mm: 30, share: 0.1 } }, sunRatio: { month: { more: 1.1, less: 0.9 }, year: { more: 1.05, less: 0.95 } }, sunLittle: 1, trendFlat: 1 });
  });

  it("根拠の種類：外部の定義は一次資料で確かめた出典を書く。名前は id と同じ", () => {
    for (const [k, t] of Object.entries(TH)) {
      expect(t.id, k).toBe(k);
      if (t.basis === "external-definition") expect(t.source, k).toMatch(/確かめた/);
      else expect(t.source, k).not.toMatch(/確かめた）/);
    }
  });

  it("定義の記録（id・変数・期間・向き・値・単位・種類・根拠）：黙って変えると落ちる（M6-P4-01）", () => {
    const now = Object.fromEntries(Object.entries(TH).map(([k, t]) => [k, { var: t.var, period: t.period, cmp: t.cmp, value: t.value, unit: t.unit, kind: t.kind, basis: t.basis }]));
    expect(now).toEqual(record("threshold-defs.json", now));
    expect(WORD_BOUNDS).toEqual(record("word-bounds.json", WORD_BOUNDS));
  });
});

describe("意味の解析条件（M6-P4-01：演算の指紋とは別の、解析条件の指紋）", () => {
  it("閾値を持つ意味は、定義を参照し（写さない）、向きと変数が合う。agg.count は value・below が定義の値と向き（>= は 0、< は 1）、ほかの atLeast は >= の定義だけ", () => {
    for (const m of MEANINGS.filter((x) => x.threshold)) {
      const th = TH[m.threshold as keyof typeof TH];
      expect(th, m.id).toBeDefined();
      if (m.op.startsWith("agg.count@")) {
        expect([[">=", "<"].includes(th.cmp), th.var, m.params?.value, m.params?.below], m.id).toEqual([true, m.var, th.value, th.cmp === "<" ? 1 : 0]);
      } else {
        expect([th.cmp, th.var, m.params?.atLeast], m.id).toEqual([">=", m.var, th.value]);
      }
    }
  });
  it("意味ごとの条件（rev・演算・変数・params・閾値の向きと単位）は記録と同じ。変えるなら rev を上げて記録を書き直す", () => {
    const now = Object.fromEntries(
      MEANINGS.map((m) => {
        const th = m.threshold ? TH[m.threshold as keyof typeof TH] : null;
        return [m.id, { rev: m.rev, op: m.op, var: m.var, params: m.params ?? null, threshold: th ? { id: th.id, cmp: th.cmp, value: th.value, unit: th.unit } : null }];
      }),
    );
    const pinned = record("meaning-conditions.json", now);
    for (const id of Object.keys(now)) {
      if (JSON.stringify(now[id]) !== JSON.stringify(pinned[id])) expect({ id, rev: (now[id] as { rev: number }).rev, pinnedRev: pinned[id]?.rev, msg: "条件が変わった：rev を上げて記録を書き直す" }).toEqual({ id, rev: pinned[id]?.rev, pinnedRev: pinned[id]?.rev, msg: "" });
    }
    expect(now).toEqual(pinned);
  });
});
