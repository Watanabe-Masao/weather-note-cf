// 数の丸めの正本（shared/numbers.ts）の試験と、正本を通らない丸めの見張り（2026-12-06）。
// 設計は Project の「claude/数と単位の扱いの正本_設計（案）.md」。
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { formatNumber, roundJma } from "../../shared/numbers";

describe("roundJma：気象庁の四捨五入（指針 第2部 2.3.8）", () => {
  it("指針の例：5.350 → 5.4、−5.350 → −5.3、−5.351 → −5.4（ちょうど半分は正の向き）", () => {
    expect(roundJma(5.35, 1)).toBe(5.4);
    expect(roundJma(-5.35, 1)).toBe(-5.3);
    expect(roundJma(-5.351, 1)).toBe(-5.4);
  });

  it("半分の整数：2.5 → 3、−2.5 → −2、−0.5 → 0（−0 にしない）", () => {
    expect(roundJma(2.5, 0)).toBe(3);
    expect(roundJma(-2.5, 0)).toBe(-2);
    expect(Object.is(roundJma(-0.5, 0), 0)).toBe(true);
    expect(Object.is(roundJma(-0.04, 1), 0)).toBe(true);
  });

  it("10 進で正しく丸める（toFixed は 0.35 → 0.3・1.005 → 1.00 になる）", () => {
    expect(roundJma(0.35, 1)).toBe(0.4);
    expect(roundJma(0.25, 1)).toBe(0.3);
    expect(roundJma(1.005, 2)).toBe(1.01);
    expect(roundJma(10.05, 1)).toBe(10.1);
  });

  it("計算機の誤差は丸めの向きを変えない：5.1−1.6（3.4999999999999996）→ 3.5。結果は最短の 10 進で書ける値", () => {
    expect(roundJma(5.1 - 1.6, 1)).toBe(3.5);
    expect(roundJma(0.1 + 0.2, 1)).toBe(0.3);
    expect(JSON.stringify(roundJma(0.1 * 3, 1))).toBe("0.3");
  });

  it("有限でない数・桁の誤りは投げる", () => {
    expect(() => roundJma(Number.NaN, 1)).toThrow(/有限/);
    expect(() => roundJma(1, 1.5)).toThrow(/桁/);
    expect(() => roundJma(1, -1)).toThrow(/桁/);
  });
});

describe("formatNumber：表示の文字", () => {
  it("桁をそろえて書く。−0.0 を出さない", () => {
    expect(formatNumber(19.66, 1)).toBe("19.7");
    expect(formatNumber(-2.45, 1)).toBe("-2.4");
    expect(formatNumber(-0.04, 1)).toBe("0.0");
    expect(formatNumber(1016.5, 0)).toBe("1017");
    expect(formatNumber(2, 1)).toBe("2.0");
  });
});

// ── 正本を通らない丸めの見張り（ラチェット）──────────────────────────────────────
// 画面・共通のコード・Worker で、toFixed・Math.round・floor・ceil・trunc を直に呼ぶ数を、ファイルごとに数える。
// 時刻・割合・図の座標の丸めも数える（区分は置き換えの作業で付ける）。増えたら落とす。減ったら一覧を書き直す。
const ROOTS = ["src", "shared", "worker/src"];
const LIST = join(__dirname, "rounding-sites.json");
const RX = /\b(?:toFixed|Math\.(?:round|floor|ceil|trunc))\(/g;

function files(): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(n) && !/\.d\.ts$/.test(n)) out.push(p);
    }
  };
  for (const r of ROOTS) walk(r);
  return out.sort();
}

/** ファイル → 直の丸めの数（コメントの行は数えない。正本のファイル自身は数えない）。 */
function roundingCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of files()) {
    const rel = relative(".", f);
    if (rel === "shared/numbers.ts") continue;
    const n = readFileSync(f, "utf8")
      .split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
      .reduce((s, l) => s + (l.match(RX)?.length ?? 0), 0);
    if (n) out[rel] = n;
  }
  return out;
}

describe("正本を通らない丸めを増やさない（ラチェット）", () => {
  if (process.env.NUMBERS_WRITE)
    it("一覧を書き直す", () => {
      writeFileSync(LIST, `${JSON.stringify(roundingCounts(), null, 2)}\n`);
    });

  it("一覧に無いファイル・数が増えたファイルが無い（減ったら NUMBERS_WRITE=1 で一覧を書き直す）", () => {
    const listed: Record<string, number> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
    const now = roundingCounts();
    const grown = Object.entries(now).filter(([f, n]) => n > (listed[f] ?? 0)).map(([f, n]) => `${f}：${listed[f] ?? 0} → ${n}`);
    const shrunk = Object.entries(listed).filter(([f, n]) => (now[f] ?? 0) < n).map(([f, n]) => `${f}：${n} → ${now[f] ?? 0}`);
    const msg = "気象の値の丸めは shared/numbers.ts の roundJma・formatNumber を使う。時刻・割合・図の座標の丸めで、どうしても直に書くときは、NUMBERS_WRITE=1 で test/numbers/rounding-sites.json を書き直し、PR の説明に理由を書く";
    expect({ grown, shrunk }, msg).toEqual({ grown: [], shrunk: [] });
  });
});
