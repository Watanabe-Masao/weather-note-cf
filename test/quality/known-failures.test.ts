// 既知の失敗の印（it.fails）の見張り（docs/test-quality.md 5 章、12/13 試験の在り方の外の審査 T1-01・T1-02）：
// 印は守りの証拠に数えない。付けるときは、すぐ上の注に「持ち主：」と「戻す条件：」を書く（同じ持ち主の続きは「持ち主・戻す条件は上と同じ」）。
// 利用者に誤った数を見せている誤りは、印で先送りしない（そもそも印を付けない）。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.test\.tsx?$/.test(f) ? [p] : [];
  });

/** 印のある行と、その上 4 行の注に持ち主・戻す条件があるか。 */
export function unownedFails(text: string): number[] {
  const lines = text.split("\n");
  return lines.flatMap((l, i) => {
    if (!/\bit\.fails\(/.test(l) || /^\s*\/\//.test(l)) return [];
    const above = lines.slice(Math.max(0, i - 4), i).join("\n");
    const ok = /持ち主：[\s\S]*戻す条件：/.test(above) || /持ち主・戻す条件は上と同じ/.test(above);
    return ok ? [] : [i + 1];
  });
}

describe("既知の失敗の印には、持ち主と戻す条件がある", () => {
  it("見張りの部品：注が無ければ行を返す・あれば返さない", () => {
    expect(unownedFails('it.fails("a", () => {});')).toEqual([1]);
    expect(unownedFails('// 持ち主：rd-2。戻す条件：直したら\nit.fails("a", () => {});')).toEqual([]);
    expect(unownedFails('// 持ち主・戻す条件は上と同じ\n  it.fails("b", () => {});')).toEqual([]);
  });
  it("test/ の下のどの印にも書いてある", () => {
    const bad = files("test").filter((f) => !f.endsWith("known-failures.test.ts")).flatMap((f) => unownedFails(readFileSync(f, "utf8")).map((n) => `${f}:${n}`));
    expect(bad).toEqual([]);
  });
});
