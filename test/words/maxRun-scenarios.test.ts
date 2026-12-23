// 最高気温の続きの言葉を、ダミーの値の並びで網羅して確かめる（12/23 23:44 渡辺さん「ダミーの値を入れたシチュエーションをパターンで網羅的に用意し、
// 期待すべき動きをするのかと、出力される言葉が期待すべきものかのテストをしたら」）。
// 並び：始まりの 1 つ（逆向き・同じ向き・分からない）＋観測のつなぎ 3 つ＋明日の予報（無し も含む）。差は 7 通り（+2・+1・+0.4・0・−0.4・−1・−2）と分からない。
// 期待する動き（正解）は、部品（flowSayOf・maxRun）を使わずにこの試験の中で別に数えて作る（下の expected）。部品と食い違えば落ちる。
// 全部の並びの言葉の一覧は docs/day-flow-words.md（npm run wpe-map が作る、手で直さない）。言い方は渡辺さんがこの一覧で確かめる。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type FlowEdge, flowSayOf } from "../../shared/claims/dayFlow";
import type { Grounds } from "../../shared/claims/grounds";
import { MAX_RUN, MAX_RUN_BY_ID, MAX_RUN_IDS } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const DOC = "docs/day-flow-words.md";
const WRITE = !!process.env.WPE_MAP_WRITE;
const CTX = { baseDate: "2026-12-14" };
const D: (number | null)[] = [2, 1, 0.4, 0, -0.4, -1, -2, null];
const AHEAD: (number | null | "none")[] = [...D, "none"];

type Sc = { obs: (number | null)[]; ahead: number | null | "none" };
const scenarios: Sc[] = [];
for (const s of [-2, 2, null]) for (const a of D) for (const b of D) for (const c of D) for (const f of AHEAD) scenarios.push({ obs: [s, a, b, c], ahead: f });

const edgesOf = (sc: Sc): FlowEdge[] => {
  const ds = sc.ahead === "none" ? sc.obs : [...sc.obs, sc.ahead];
  return ds.map((d, i) => ({
    from: `2026-12-${String(10 + i).padStart(2, "0")}`,
    to: `2026-12-${String(11 + i).padStart(2, "0")}`,
    d,
    basis: sc.ahead !== "none" && i === ds.length - 1 ? "forecast" : "observed",
  }));
};
const say = (sc: Sc, grounds?: Grounds) => {
  const s = flowSayOf(edgesOf(sc));
  const r = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, grounds ? { ...s, grounds } : s, CTX);
  return r.kind === "accepted" ? r.text : null;
};

/** 期待する文（部品を使わずに数える）：観測のつなぎを後ろから、1℃ 以上の同じ向きが続く数。2 つ以上なら言う。 */
function expected(sc: Sc): string | null {
  const way = (d: number | null) => (d == null ? null : d >= 1 ? "up" : d <= -1 ? "down" : "same");
  const o = sc.obs;
  const last = way(o[o.length - 1]!);
  if (last !== "up" && last !== "down") return null;
  let n = 0;
  let i = o.length - 1;
  while (i >= 0 && way(o[i]!) === last) (n++, i--);
  if (n < 2) return null;
  const atLeast = i < 0 || o[i] == null; // 始まりまで続いた・分からない日で止まった
  const did = last === "up" ? "上がりました" : "下がりました";
  let t = `${atLeast ? "少なくとも" : ""}${n + 1}日間連続で最高気温が${did}。`;
  const f = sc.ahead === "none" ? null : way(sc.ahead);
  if (f === "same") t += "明日はほぼ同じ見込みです。";
  else if (f === last) t += `明日も${last === "up" ? "上がる" : "下がる"}見込みです。`;
  else if (f != null) t += `明日は${f === "up" ? "上がる" : "下がる"}見込みです。`;
  return t;
}

const show = (d: number | null | "none") => (d === "none" ? "—" : d == null ? "?" : d > 0 ? `+${d}` : `${d}`);

describe("最高気温の続き：ダミーの値の並びを網羅（" + scenarios.length + " 通り）", () => {
  it("どの並びでも、出る言葉が期待どおり（言わないことも含めて）", () => {
    const bad = scenarios.filter((sc) => say(sc) !== expected(sc)).map((sc) => `${sc.obs.map(show).join(" ")} | ${show(sc.ahead)} → ${say(sc)}（期待 ${expected(sc)}）`);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("どの並びでも、成り立つ言葉は多くて 1 つ", () => {
    const many = scenarios.filter((sc) => {
      const s = flowSayOf(edgesOf(sc));
      return MAX_RUN.filter((r) => sayOneOf([r.id], MAX_RUN_BY_ID, s, CTX).kind === "accepted").length > 1;
    });
    expect(many).toEqual([]);
  });
  it("根拠が無い・分からないときは、どの並びでも言わない。確かめ済みでも仮置きでも同じ文（強さの段は未決）", () => {
    for (const sc of scenarios) {
      expect(say(sc, "none")).toBeNull();
      expect(say(sc, "unknown")).toBeNull();
      expect(say(sc, "checked")).toBe(say(sc, "provisional"));
    }
  });
  it("観測の言葉は予報の値で変わらない（観測と予報を分けて数える、22:23 渡辺さん）", () => {
    for (const sc of scenarios.filter((x) => x.ahead === "none")) {
      const head = say(sc);
      for (const f of D) {
        const t = say({ ...sc, ahead: f });
        expect(t == null ? null : t.split("。")[0] + "。").toBe(head);
      }
    }
  });
  it("長い続き：さかのぼるのは 7 つまで（それより長ければ「少なくとも8日間」）", () => {
    const long: Sc = { obs: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], ahead: 2 };
    expect(say(long)).toBe("少なくとも8日間連続で最高気温が上がりました。明日も上がる見込みです。");
  });
  it(`${DOC} が一覧と同じ`, () => {
    const by = new Map<string, Sc[]>();
    for (const sc of scenarios) {
      const t = say(sc) ?? "（言わない）";
      by.set(t, [...(by.get(t) ?? []), sc]);
    }
    const rows = [...by.entries()]
      .sort((a, b) => (a[0] === "（言わない）" ? 1 : b[0] === "（言わない）" ? -1 : a[0] < b[0] ? -1 : 1))
      .map(([t, scs]) => `| ${t} | ${scs.length} | ${scs[0]!.obs.map(show).join(" ")} ｜ ${show(scs[0]!.ahead)} |`);
    const now = [
      "# 最高気温の続きの言葉：ダミーの並びの一覧",
      "",
      "試験（`test/words/maxRun-scenarios.test.ts`）が作る一覧（`npm run wpe-map`）。手で直さない。部品は `shared/claims/dayFlow.ts`（flowSayOf）と `shared/words/maxRun.ts`。",
      "",
      `並び ${scenarios.length} 通り：始まりのつなぎ 1 つ（−2・+2・分からない）＋観測のつなぎ 3 つ＋明日の予報（差 ${D.map(show).join("・")}、または予報無し「—」）。差は前の日との最高の差（℃）、「?」は分からない。`,
      "どの並びでも、期待する文（試験の中で部品を使わずに数えたもの）と同じであることを試験が見ている。根拠が無い・分からないときは全部「言わない」。",
      "",
      "| 出る言葉 | 並びの数 | 例（観測のつなぎ ｜ 明日） |",
      "|---|---|---|",
      ...rows,
      "",
    ].join("\n");
    if (WRITE) writeFileSync(DOC, now);
    expect(readFileSync(DOC, "utf8")).toBe(now);
  });
});
