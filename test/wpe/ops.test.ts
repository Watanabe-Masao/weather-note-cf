// WPE の型と演算の登録（Phase 1・V15-1-01／1-03、shared/wpe）。fixture は型ごとに5つ：正常・欠測・資料不足・境目ちょうど・打ち切り。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { opName, run, usable } from "../../shared/wpe/op";
import { normalStep, standingRank, standingStats } from "../../shared/wpe/ops/standing";
import { OPS } from "../../shared/wpe/registry";
import { seriesOfDays, valOf } from "../../shared/wpe/series";
import type { Series, Val } from "../../shared/wpe/types";
import type { Bound } from "../../shared/wpe/vars";

const v = (x: number, q: "normal" | "insufficient" = "normal", bound?: Bound): Val => ({ v: x, unit: "℃", q, src: "JMA", ...(bound ? { bound } : {}) });
const days = (vals: Val[]): Series => ({ var: "day.max", key: "max", unit: "℃", grain: "1d", points: vals.map((val, i) => ({ t: `2026-11-${String(4 + i).padStart(2, "0")}`, val })) });

describe("fixture：正常・欠測・資料不足・境目ちょうど・打ち切り", () => {
  it("正常：統計値と順位（範囲の最後の日）", () => {
    const s = days([v(20), v(22), v(24)]);
    const st = run(standingStats, s);
    expect("finding" in st && st.finding.claim).toMatchObject({ n: 3, mean: 22, median: 22, lo: 20, hi: 24 });
    const rk = run(standingRank, s);
    expect("finding" in rk && rk.finding.claim).toMatchObject({ t: "2026-11-06", v: 24, high: 1, low: 3, n: 3 });
    expect("finding" in rk && rk.finding.op).toBe("standing.rank@3");
  });
  it("欠測・資料不足・打ち切りは、演算の前に外して理由を残す", () => {
    const s = days([v(20), { none: "absent" }, v(30, "insufficient"), v(20, "normal", "atLeast"), v(22)]);
    const u = usable(s);
    expect(u.points.map((p) => p.v)).toEqual([20, 22]);
    expect(u.excluded).toEqual([
      { t: "2026-11-05", why: "absent" },
      { t: "2026-11-06", why: "insufficient" },
      { t: "2026-11-07", why: "bound:atLeast" },
    ]);
    const st = run(standingStats, s);
    expect("finding" in st && st.finding.claim.n).toBe(2);
  });
  it("standing.rank@3：最後の日（見ている日）が欠測・資料不足なら足りない。前の日の順位を返さない（12/7 M1a 限定の確認 6章）", () => {
    // 12/4〜12/7、最後の 12/7 が欠測：@2 は 12/6 の順位を返していた
    expect(run(standingRank, days([v(20), v(22), v(24), { none: "absent" }]))).toEqual({ short: { have: 0, need: 1, of: "最後の日" }, excluded: [{ t: "2026-11-07", why: "absent" }] });
    expect(run(standingRank, days([v(20), v(22), v(24), v(30, "insufficient")]))).toMatchObject({ short: { of: "最後の日" } });
    expect(run(standingRank, days([v(20), v(22), v(24), v(30, "normal", "atLeast")]))).toMatchObject({ short: { of: "最後の日" } });
    // 途中の欠測は数えないだけで、最後の日の順位は出る
    const ok = run(standingRank, days([v(20), { none: "absent" }, v(24), v(22)]));
    expect("finding" in ok && ok.finding.claim).toMatchObject({ t: "2026-11-07", v: 22, n: 3, high: 2, low: 2 });
  });

  it("足りないときは投げずに Shortage（外した理由つき）", () => {
    const st = run(standingStats, days([v(20), v(30, "insufficient")]));
    expect(st).toEqual({ short: { have: 1, need: 2, of: "日" }, excluded: [{ t: "2026-11-05", why: "insufficient" }] });
  });
  it("境目ちょうどは内側（平年との差の段）", () => {
    const p = [2, 3.5, 5] as const;
    expect([2, 2.1, 3.5, 3.6, 5, 5.1, -5.1].map((g) => normalStep(g, p))).toEqual([0, 1, 1, 2, 2, 3, -3]);
  });
  it("系列を日の行から作る：品質と出どころを持ち、無い日は absent", () => {
    const rows: Record<string, unknown> = { "2026-11-04": { date: "2026-11-04", n: 4, type: "actual", provider: "JMA", raw: {}, quality: { max: "insufficient" }, max: 21.4 } };
    const s = seriesOfDays("day.max", ["2026-11-04", "2026-11-05"], (d) => (rows[d] as never) ?? null);
    expect(s.points.map((p) => p.val)).toEqual([{ v: 21.4, unit: "℃", q: "insufficient", src: "JMA" }, { none: "absent" }]);
    expect(valOf(null, "max", "℃")).toEqual({ none: "absent" });
  });
});

describe("登録（V15-1-03 の最初の形）", () => {
  it("id と版は重ならず、段は 1〜3", () => {
    const names = OPS.map(opName);
    expect(new Set(names).size).toBe(names.length);
    for (const op of OPS) expect([1, 2, 3]).toContain(op.stage);
  });
  it("shared/wpe/ops で defineOp した演算は、すべて登録の一覧にある（登録していない演算は使わない）", () => {
    const dir = join(__dirname, "../../shared/wpe/ops");
    const defined = readdirSync(dir).flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/id: "([^"]+)",\s*version: (\d+)/g)].map((m) => `${m[1]}@${m[2]}`));
    expect(defined.sort()).toEqual(OPS.map(opName).sort());
  });
  it("params にはどれも単位と出どころがある", () => {
    for (const op of OPS) for (const [k, p] of Object.entries(op.params)) expect(p.unit && p.basis, `${opName(op)} ${k}`).toBeTruthy();
  });
  it("結果は JSON で往復できる（画面と Worker・将来の MCP）", () => {
    const st = run(standingStats, days([v(20), v(22, "insufficient"), v(24)]));
    expect(JSON.parse(JSON.stringify(st))).toEqual(st);
  });
  it("系列の細かさが違えば使わない（呼ぶ側の誤り）", () => {
    expect(() => run(standingStats, { ...days([v(1), v(2)]), grain: "1h" })).toThrow();
  });
});

describe("時刻ごとの平均・中央値（hour.mean・hour.median、12時の比べ）", () => {
  const hrs = (vals: Val[]): Series => ({ var: "hour.visibility", key: "visibility", unit: "km", grain: "1h", points: vals.map((val, i) => ({ t: String(i), val })) });
  const km = (x: number, bound?: "atLeast") => ({ v: x, unit: "km", q: "normal" as const, src: "JMA", ...(bound ? { bound } : {}) });
  it("日数の半分（少なくとも2日）に値が無ければ足りない", async () => {
    const { hourMean } = await import("../../shared/wpe/ops/hour");
    expect(run(hourMean, hrs([km(10), { none: "absent" }, { none: "absent" }, { none: "absent" }]), { expected: 4 })).toMatchObject({ short: { have: 1, need: 2 } });
    const ok = run(hourMean, hrs([km(10), km(14), { none: "absent" }, { none: "absent" }]), { expected: 4 });
    expect("finding" in ok && ok.finding.claim).toEqual({ state: "exact", v: 12, n: 2, censored: 0 });
  });
  it("打ち切り（20km 以上）は区間として持つ：中央値も平均も、確定しなければ下の端だけ（版 2、外部レビュー ER-03・04）", async () => {
    const { hourMean, hourMedian } = await import("../../shared/wpe/ops/hour");
    const s = hrs([km(20, "atLeast"), km(20, "atLeast"), km(8)]);
    const md = run(hourMedian, s, { expected: 3 });
    expect("finding" in md && md.finding.claim).toEqual({ state: "lower", lo: 20, loClosed: 1, n: 3, censored: 2 });
    const mn = run(hourMean, s, { expected: 3 });
    expect("finding" in mn && mn.finding.claim).toEqual({ state: "lower", lo: 16, loClosed: 1, uncensored: 8, n: 3, censored: 2 });
    // 根拠にも打ち切りが残る
    expect("finding" in md && md.finding.evidence.map((e) => e.bound ?? null)).toEqual(["atLeast", "atLeast", null]);
  });
});
