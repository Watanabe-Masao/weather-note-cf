// CI の揺れの台帳（docs/ci-flakes.md、改善レビュー 12/10）：書き方と、同じ手順が 2 回出たら工程があること。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEST_TIMEOUT_MS } from "../vitest.config";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

export type Flake = { date: string; flow: string; step: string; pr: string; kind: string; work: string; note: string };

export function flakesOf(md: string): Flake[] {
  const table = md.slice(md.indexOf("## 台帳"));
  return table
    .split("\n")
    .filter((l) => /^\| \d{4}-/.test(l))
    .map((l) => {
      const [date, flow, step, pr, kind, work, note] = l.split("|").slice(1, -1).map((c) => c.trim());
      return { date, flow, step, pr, kind, work, note };
    });
}

/** 同じ手順が 2 回以上出たのに、どの行にも工程が無いもの（外の仕組みは数えない）。 */
export function repeatedWithoutWork(rows: Flake[]): string[] {
  const by = new Map<string, Flake[]>();
  for (const r of rows) if (r.kind !== "外") by.set(r.step, [...(by.get(r.step) ?? []), r]);
  return [...by.entries()].filter(([, rs]) => rs.length >= 2 && !rs.some((r) => r.work)).map(([s, rs]) => `${s}（${rs.length} 回）`);
}

describe("台帳の読み方（反証の試験）", () => {
  it("同じ手順が 2 回で工程が無ければ言う。外は数えない", () => {
    const md = `## 台帳\n|a|\n|---|\n| 2026-12-01 | e2e | TD | #1 | 止まり | | x |\n| 2026-12-02 | e2e | TD | #2 | 止まり | | y |\n| 2026-12-02 | parity | apt | #3 | 外 | | z |\n| 2026-12-03 | parity | apt | #4 | 外 | | z |`;
    expect(repeatedWithoutWork(flakesOf(md))).toEqual(["TD（2 回）"]);
  });
});

describe("CI の揺れの台帳（docs/ci-flakes.md）", () => {
  const rows = flakesOf(read("docs/ci-flakes.md"));
  const e2e = read("e2e/e2e.py") + read("e2e/lookback.py") + read("e2e/event.py");
  it("行の書き方：日付・流れ・手順がある。種類は 止まり・確かめ・外。PR と工程は #番号か idea-flow の id", () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.date, JSON.stringify(r)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.flow && r.step, JSON.stringify(r)).toBeTruthy();
      expect(["止まり", "確かめ", "外"], JSON.stringify(r)).toContain(r.kind);
      expect(r.pr, JSON.stringify(r)).toMatch(/^(#\d+|)$/);
      expect(r.work, JSON.stringify(r)).toMatch(/^(#\d+|[a-z]+-\d+|)$/);
    }
  });
  it("e2e の手順は、e2e.py・lookback.py・event.py にある名前（手順か、確かめの名前の頭）", () => {
    for (const r of rows.filter((x) => x.flow.startsWith("e2e"))) {
      const known = e2e.includes(`step("${r.step}"`) || new RegExp(`check\\(f?["']${r.step}[ {（]`).test(e2e);
      expect(known, `${r.step} が e2e/e2e.py・lookback.py・event.py に無い`).toBe(true);
    }
  });
  it("同じ手順が 2 回出たら、直す工程がある", () => {
    expect(repeatedWithoutWork(rows)).toEqual([]);
  });
});

// 試験の時間の上限は vitest.config.ts の 1 か所（docs/ci-flakes.md「試験の時間の上限」、12/20）。試験の側で延ばすのはよいが、短くはしない
// （短くすると、CI で 3〜4 倍遅く走る日に、また日によって違う試験が落ちる）。
/** 試験の上限を書いた所：行だけの「}, 60_000);」（it の終わり）と、it・describe の行の「{ timeout: 60_000 }」。 */
const LIMIT = /^\s*\}, (\d[\d_]*)\);\s*$|\b(?:it|test|describe)(?:\.\w+)*\([^\n]*\{ timeout: (\d[\d_]*) \}/gm;
describe("試験の時間の上限（docs/ci-flakes.md）", () => {
  const files = (dir: string): string[] =>
    readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith(".test.ts") ? [join(dir, e.name)] : []));
  it("上限は 1 か所で、既定の 5 秒より長い", () => {
    expect(TEST_TIMEOUT_MS).toBeGreaterThan(5_000);
    expect(read("vitest.config.ts")).toContain("testTimeout: TEST_TIMEOUT_MS");
  });
  it("試験の側で書いた上限は、1 か所の上限より短くない", () => {
    const short: string[] = [];
    let found = 0;
    for (const f of files("test").filter((x) => x !== "test/ci-flakes.test.ts")) {
      const src = read(f);
      for (const m of src.matchAll(LIMIT)) {
        const v = (m[1] ?? m[2])!;
        found++;
        if (Number(v.replace(/_/g, "")) < TEST_TIMEOUT_MS) short.push(`${f}：${v}`);
      }
    }
    expect(short).toEqual([]);
    // 12/20 の時点で試験の側に書いた上限は 18 か所（wpe/assets の 120 秒など）。読めなくなったら気づくように
    expect(found).toBeGreaterThanOrEqual(18);
  });
  it("見張りそのもの：短い上限を書いた文を見つける", () => {
    const src = 'it("x", () => {\n}, 5_000);\ndescribe("y", { timeout: 10_000 }, () => {});';
    expect([...src.matchAll(LIMIT)].map((m) => m[1] ?? m[2])).toEqual(["5_000", "10_000"]);
    // 試験の入れ物でない関数の引数（「}, 1);」の途中の物・「f(x, { timeout: 5 })」）は数えない
    expect([...'  expect(f({ a: 1 }, 1)).toBe(0);\n  load(url, { timeout: 5 });'.matchAll(LIMIT)]).toEqual([]);
  });
});
