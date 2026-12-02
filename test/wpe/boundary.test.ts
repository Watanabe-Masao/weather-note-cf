// 画面と Worker の境目（WPE Phase 1・V15-1-04、2026-12-01）：同じ演算が、同じ fixture で同じ答えを出すこと。
//   - shared/wpe は shared の外を import せず、どちらかにしか無い物を使わない（だから画面でも Worker でも同じコードが動く）
//   - 系列と結果は JSON で往復でき、名前で走らせる入口（runNamed）は、JSON を通した系列でも直接呼んだときと同じ答え
import { describe, expect, it } from "vitest";
import { opName, run } from "../../shared/wpe/op";
import { OPS, runNamed } from "../../shared/wpe/registry";
import type { Series, Val } from "../../shared/wpe/types";
import { storageSites, wpeImports } from "./boundary";
import { overFor, seriesFor, varsFor } from "./fixtures";

const v = (x: number, q: "normal" | "insufficient" = "normal", bound?: "atLeast"): Val => ({ v: x, unit: "℃", q, src: "JMA", ...(bound ? { bound } : {}) });
/** 型ごとの fixture：正常・欠測・資料不足・境目ちょうど（同じ値）・打ち切り。 */
const FIXTURES: Record<string, Val[]> = {
  正常: [v(12.3), v(15.1), v(9.8), v(11), v(14.4)],
  欠測: [v(12.3), { none: "absent" }, v(9.8), { none: "absent" }, v(14.4)],
  資料不足: [v(12.3), v(30, "insufficient"), v(9.8), v(11), v(14.4)],
  境目ちょうど: [v(15.1), v(15.1), v(15.1), v(9.8)],
  打ち切り: [v(20, "normal", "atLeast"), v(20, "normal", "atLeast"), v(8), v(11)],
  足りない: [v(12.3), { none: "absent" }, { none: "absent" }, { none: "absent" }],
};
const seriesOf = (grain: Series["grain"], vals: Val[]): Series => ({ var: grain === "1d" ? "day.temp" : "hour.temp", key: "temp", unit: "℃", grain, points: vals.map((val, i) => ({ t: grain === "1d" ? `2026-11-${String(10 + i)}` : String(i), val })) });
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe("画面と Worker の境目（V15-1-04）", () => {
  it("shared/wpe は shared の外を import しない", () => {
    for (const f of wpeImports()) for (const i of f.imports) expect(i.startsWith("."), `${f.file} → ${i}`).toBe(true);
    for (const f of wpeImports()) for (const i of f.imports) expect(/\/(src|worker)\//.test(`${f.file}/${i}`) && !/^shared\//.test(f.file), `${f.file} → ${i}`).toBe(false);
  });

  it("shared/wpe は、画面か Worker にしか無い物を使わない", () => {
    for (const f of wpeImports()) expect(f.oneSided, f.file).toEqual([]);
  });

  it("どの演算も、どの fixture でも：JSON を通して名前で走らせた答え ＝ 直接走らせた答え", () => {
    for (const op of OPS)
      for (const [name, vals] of Object.entries(FIXTURES)) {
        const s = seriesFor(varsFor(op)[0], vals, op.axis);
        const direct = run(op, s, overFor(op) as never);
        const named = runNamed(opName(op), json(s), json(overFor(op)));
        expect(json(named), `${opName(op)} ${name}`).toEqual(json(direct));
        expect(json(direct), `${opName(op)} ${name}`).toEqual(direct);
      }
  });

  it("登録に無い名前は投げずに null", () => {
    expect(runNamed("standing.stats@9", seriesOf("1d", FIXTURES.正常))).toBeNull();
  });

  it("端末に置く物が読める（一覧は docs/wpe-map.md）", () => {
    const xs = storageSites();
    expect(xs.some((x) => x.kind === "IndexedDB" && x.key === "days")).toBe(true);
    expect(xs.some((x) => x.kind === "localStorage")).toBe(true);
  });
});
