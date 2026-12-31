// 降水確率の読み方の札（shared/claims/popMeans.ts・shared/words/popMeans.ts・src/ui/forecastHistory/PopMeans.tsx）。
// 見つけたい故障：表の写し間違い、6 時間ごとの確率を 1 日の確率として読む、別の季節の割合を出す、数えていない地点・日に出す。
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
const draw = (s: Slot | null, station = "47893", day = "2026-12-29") => renderToStaticMarkup(createElement(PopMeans, { slot: s, day, station })).replace(/\u200b|<[^>]+>/g, "");

const of = (pop: number, day = "2026-12-29") => popMeansOf({ station: "47893", day, stat: "pop.day", lead: 3, pop });
const wetOf = (e: number, l: number) => (e === l ? { form: "one", v: e } : { form: "range", lo: Math.min(e, l), hi: Math.max(e, l) });

describe("降水確率の読み方", () => {
  const md = readFileSync("research/forecast-source/README.md", "utf8").split("### 種類で分けた数え直し")[1]!;
  /** 表の行：[割合, 件数, 日数] の並び。 */
  const cells = (head: string) => md.split("\n").find((l) => l.startsWith(`| ${head}`))!.split("|").slice(2, -1).map((c) => c.match(/(\d+)%（([\d,]+)件・(\d+)日）/)!.slice(1).map((n) => +n.replace(",", "")));

  it("数は、研究の記録（FS-08 種類で分けた数え直し）の表と同じ。2 つの期間の幅と、回数・日数の合計", () => {
    const [early, late] = [cells("手前（"), cells("前の期間（")];
    [0, 10, 20, 30, 40, 50, 60, 80].forEach((pop, i) => {
      const [e, l] = [early[i]!, late[i]!];
      expect(of(pop), `${pop}%`).toMatchObject({ kind: "ok", wet: wetOf(e[0]!, l[0]!), issues: e[1]! + l[1]!, days: e[2]! + l[2]! });
    });
    expect(of(70)).toMatchObject({ band: { lo: 60, hi: 70 } });
    expect(of(100)).toMatchObject({ band: { lo: 80, hi: 100 } });
  });
  it("季節の割合は、対象の日の季節の列。20% と 30% だけにある", () => {
    for (const pop of [20, 30]) {
      const [early, late] = [cells(`${pop}%・手前`), cells(`${pop}%・前の期間`)];
      (["2026-12-01", "2027-05-31", "2026-06-01", "2026-11-30"] as const).forEach((day, i) =>
        expect(of(pop, day), `${pop}% ${day}`).toMatchObject({ season: { name: "冬春夏秋"[i], wet: wetOf(early[i]![0]!, late[i]![0]!) } }));
    }
    for (const pop of [0, 10, 40, 50, 60, 80]) expect(of(pop), `${pop}%`).toMatchObject({ season: null });
  });
  it("誰の数か・期間・回数・日数・変わるわけを添える。どの割合も 1 つの数なら、幅の説明は言わない", () => {
    expect(draw(slot("VPFW50", 3, 30))).toBe("週間予報の降水確率が30%のとき、高知で実際に1mm以上降った割合14〜22%冬（12〜2月）だけで数えると 3〜15%Weather Note の集計（2021年11月〜2026年10月の予報2224回、895日分。2〜7日前をまとめた数）。幅は、期間を前半と後半に分けたときの2つの値。何日前の予報かでも変わります。");
    expect(draw(slot("VPFW50", 3, 30), "47893", "2026-07-10")).toContain("夏（6〜8月）だけで数えると 21〜30%");
    const same = draw(slot("VPFW50", 3, 50));
    expect(same).toContain("降った割合60%Weather Note");
    expect(same).not.toContain("幅は");
    expect(same).toContain("季節や、何日前の予報かで変わります");
  });
  it("6 時間ごとの確率（府県予報）では出さない：1 日の確率とは別の値", () => {
    expect(draw(slot("VPFD51", 1, [10, 30, 20, 0]))).toBe("");
    expect(draw(slot("VPFD51", 2, [10, 30, 20, 0]))).toBe("");
  });
  it("数えていない地点・当日・前日・8 日前・値なし・発表なしでは出さない", () => {
    expect(draw(slot("VPFW50", 3, 30), "47662")).toBe("");
    for (const lead of [0, 1, 8]) expect(draw(slot("VPFW50", lead, 30))).toBe("");
    expect(draw(slot("VPFW50", 3, null))).toBe("");
    expect(draw(null)).toBe("");
  });
});
