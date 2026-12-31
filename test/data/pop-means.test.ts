// 降水確率の読み方の札（shared/claims/popMeans.ts・shared/words/popMeans.ts・src/ui/forecastHistory/PopMeans.tsx）。
// 見つけたい故障：表の写し間違い、1 日分でない確率を 1 日の確率として読む、数えていない地点・日に出す。
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { popMeansOf } from "../../shared/claims/popMeans";
import type { Slot } from "../../shared/forecastHistoryModel";
import { PopMeans } from "../../src/ui/forecastHistory/PopMeans";

const val = (v: number | null) => (v == null ? { s: "absent" } : { s: "value", v, entry: {} });
const slot = (kind: string, lead: number, pop: number | null | (number | null)[]) =>
  ({ key: "k", kind, lead, at: "2026-12-25T17:00:00+09:00", state: "ok", copies: [], changed: new Set(), values: { popDay: Array.isArray(pop) ? null : val(pop), pop6: Array.isArray(pop) ? pop.map((p) => (p == null ? null : val(p))) : null } }) as unknown as Slot;
const draw = (s: Slot | null, station = "47893") => renderToStaticMarkup(createElement(PopMeans, { slot: s, day: "2026-12-29", station })).replace(/\u200b|<[^>]+>/g, "");

describe("降水確率の読み方", () => {
  it("数は、研究の記録（FS-08）の表と同じ。2 つの期間の幅と、回数の合計", () => {
    const md = readFileSync("research/forecast-source/README.md", "utf8").split("### 降水確率の読み方")[1]!;
    const cells = (head: string) => md.split("\n").find((l) => l.startsWith(`| ${head}`))!.split("|").slice(2, -1).map((c) => c.match(/(\d+)%（([\d,]+)）/)!.slice(1).map((n) => +n.replace(",", "")));
    const [early, late] = [cells("手前（"), cells("前の期間（")];
    [0, 10, 20, 30, 40, 50, 60, 80].forEach((pop, i) => {
      const [e, l] = [early[i]!, late[i]!];
      expect(popMeansOf({ station: "47893", lead: 3, pop }), `${pop}%`).toMatchObject({ kind: "ok", wet: e[0] === l[0] ? { form: "one", v: e[0] } : { form: "range", lo: Math.min(e[0]!, l[0]!), hi: Math.max(e[0]!, l[0]!) }, issues: e[1]! + l[1]! });
    });
    expect(popMeansOf({ station: "47893", lead: 3, pop: 70 })).toMatchObject({ band: { lo: 60, hi: 70 } });
    expect(popMeansOf({ station: "47893", lead: 3, pop: 100 })).toMatchObject({ band: { lo: 80, hi: 100 } });
  });
  it("誰の数か・期間・回数・変わるわけを添える。2 つの期間が同じ割合なら、幅の説明は言わない", () => {
    expect(draw(slot("VPFW50", 3, 30))).toBe("降水確率30%の予報で、実際に1mm以上降った割合14〜23%Weather Note の集計（高知、2021年11月〜2026年10月の予報2420回、1〜7日前をまとめた数）。幅は、期間を前半と後半に分けたときの2つの値。季節や、何日前の予報かでも変わります。");
    const same = draw(slot("VPFW50", 3, 60));
    expect(same).toContain("降水確率60〜70%の予報で、実際に1mm以上降った割合79%");
    expect(same).not.toContain("幅は");
  });
  it("前日の府県予報は、6 時間ごとのいちばん高い値で読む。1 日分そろわなければ出さない", () => {
    expect(draw(slot("VPFD51", 1, [10, 30, 20, 0]))).toContain("降水確率30%の予報で");
    expect(draw(slot("VPFD51", 1, [null, 30, 20, 0]))).toBe("");
  });
  it("数えていない地点・当日・8 日前・値なし・発表なしでは出さない", () => {
    expect(draw(slot("VPFW50", 3, 30), "47662")).toBe("");
    for (const lead of [0, 8]) expect(draw(slot("VPFW50", lead, 30))).toBe("");
    expect(draw(slot("VPFW50", 3, null))).toBe("");
    expect(draw(null)).toBe("");
  });
});
