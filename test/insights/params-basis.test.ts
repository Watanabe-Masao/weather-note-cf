// 気づきの重みと境目の根拠（段2 工程7）：P の数 1 つに BASIS が 1 行。足し忘れ（根拠の無い数）と消し忘れ（無い数の根拠）を落とす。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASIS, P } from "../../shared/insights/params";

const keysOf = (o: object, pre = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "number" ? [pre + k] : v && typeof v === "object" ? keysOf(v, `${pre}${k}.`) : []));

describe("重みと境目の根拠（段2 工程7）", () => {
  it("P の数はどれも BASIS に根拠がある", () => {
    expect(keysOf(P).filter((k) => !BASIS[k])).toEqual([]);
  });
  it("BASIS に、もう無い数の根拠が残っていない", () => {
    const ks = new Set(keysOf(P));
    expect(Object.keys(BASIS).filter((k) => !ks.has(k))).toEqual([]);
  });
  it("どの根拠にも理由がある", () => {
    expect(Object.entries(BASIS).filter(([, b]) => !b.why)).toEqual([]);
  });
});

// 表の外の重み・境目（段3 の最初の条件 5、段2 完了審査 A の SA-C-14）：前は表と BASIS の行を比べるだけで、気づきを作る所に直書きした
// 数（台風 3.3・順位の 0.4・週の 0.8 など 12 か所ほど）は見えなかった。作る所の小数と、点（score）の直書きを落とす。
// 7（1 週間の日数）・3（点の上限 cap）・2（回帰の計算）のような形の数は、重みでも境目でもないので数えない（整数は score の直書きだけ見る）。
describe("気づきを作る所に、表の外の重み・境目を書かない（SA-C-14）", () => {
  const FILES = ["shared/insights/day.ts", "shared/insights/month.ts", "shared/insights/pair.ts", "shared/insights/issue.ts"];
  /** コメントと文字列を除いたコード。 */
  const code = (l: string) => l.replace(/\/\/.*$/, "").replace(/\/\*.*$/, "").replace(/^\s*\*.*$/, "").replace(/`[^`]*`|"[^"]*"|'[^']*'/g, '""');
  const hits = (src: string) =>
    src.split("\n").flatMap((l, i) => {
      const c = code(l);
      const out: string[] = [];
      for (const m of c.matchAll(/(?<![\w.])\d+\.\d+/g)) out.push(`${i + 1} 行：小数 ${m[0]}`);
      for (const m of c.matchAll(/score:\s*(\d+)\b/g)) out.push(`${i + 1} 行：score の直書き ${m[1]}`);
      return out;
    });
  for (const f of FILES)
    it(f, () => {
      const h = hits(readFileSync(join(__dirname, "../..", f), "utf8"));
      if (h.length) throw new Error(`${f}：${h.join("、")}（P と BASIS に入れる）`);
    });
  it("見張りの確かめ：小数と score の直書きを拾い、コメント・文字列の中は拾わない", () => {
    expect(hits("x = 0.4;\nout.push({ score: 2 });")).toEqual(["1 行：小数 0.4", "2 行：score の直書き 2"]);
    expect(hits('// 0.4 の説明\nconst t = "0.5mm";')).toEqual([]);
  });
});
