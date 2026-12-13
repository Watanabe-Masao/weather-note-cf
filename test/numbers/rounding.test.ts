// 数の丸めの正本（shared/numbers.ts）の試験と、正本を通らない丸めの見張り（2026-12-06）。
// 設計は Project の「claude/数と単位の扱いの正本_設計（案）.md」。
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseAst } from "rolldown/parseAst";
import { describe, expect, it } from "vitest";
import { formatNumber, roundJma } from "../../shared/numbers";
import { unexplainedGrowth, whyAfterWrite } from "../support/ratchetWhy";

describe("roundJma：気象庁の四捨五入（指針 第1部 第2章 2.3.8、地上気象）", () => {
  it("指針の例：5.350 → 5.4、−5.350 → −5.3、−5.351 → −5.4（ちょうど半分は正の向き）", () => {
    expect(roundJma(5.35, 1)).toBe(5.4);
    expect(roundJma(-5.35, 1)).toBe(-5.3);
    expect(roundJma(-5.351, 1)).toBe(-5.4);
  });

  it("正負の半分と、その直前・直後・桁の繰り上がり", () => {
    expect([2.5, -2.5, 0.5, -0.5].map((v) => roundJma(v, 0))).toEqual([3, -2, 1, 0]);
    expect([2.4999, 2.5001, -2.4999, -2.5001].map((v) => roundJma(v, 0))).toEqual([2, 3, -2, -3]);
    expect([9.95, -9.95, 99.95, 0.95].map((v) => roundJma(v, 1))).toEqual([10, -9.9, 100, 1]);
  });

  it("負のゼロを作らない：−0.5 → 0、−0.04 → 0（審査 C09）", () => {
    expect(Object.is(roundJma(-0.5, 0), 0)).toBe(true);
    expect(Object.is(roundJma(-0.04, 1), 0)).toBe(true);
    expect(Object.is(roundJma(-0, 1), 0)).toBe(true);
  });

  it("入力は有効数字 15 桁の 10 進として丸める：倍率の方法の反例（審査 C02・C03）", () => {
    expect(roundJma(1.005, 2)).toBe(1.01); // Math.round(1.005×100)/100 は 1.00
    expect(roundJma(-1.225, 2)).toBe(-1.22); // 倍率の方法は −1.23
    expect(roundJma(0.35, 1)).toBe(0.4); // 2 進では 0.3499…（toFixed は "0.3"）
    expect(roundJma(0.25, 1)).toBe(0.3); // 2 進で正確に表せる、ふつうの半分（審査 C11）
    expect(roundJma(10.05, 1)).toBe(10.1);
  });

  it("2 回丸めない：1.249 は小数 1 桁へ直接 1.2（小数 2 桁を経ると 1.3 になる。審査 C06）", () => {
    expect(roundJma(1.249, 1)).toBe(1.2);
    expect(roundJma(roundJma(1.249, 2), 1)).toBe(1.3);
  });

  it("計算機の誤差：5.1−1.6（3.4999999999999996）→ 3.5（審査 C01）。結果は最短の 10 進で書ける値", () => {
    expect(roundJma(5.1 - 1.6, 1)).toBe(3.5);
    expect(roundJma(0.1 + 0.2, 1)).toBe(0.3);
    expect(JSON.stringify(roundJma(0.1 * 3, 1))).toBe("0.3");
  });

  it("有限でない数（欠測を 0 にしない）・範囲の外・桁の誤りは投げる", () => {
    expect(() => roundJma(Number.NaN, 1)).toThrow(/有限/);
    expect(() => roundJma(Number.POSITIVE_INFINITY, 1)).toThrow(/有限/);
    expect(() => roundJma(1e9, 0)).toThrow(/未満/);
    expect(() => roundJma(1, 1.5)).toThrow(/桁/);
    expect(() => roundJma(1, -1)).toThrow(/桁/);
    expect(() => roundJma(1, 11)).toThrow(/桁/);
  });
});

describe("formatNumber：表示の文字", () => {
  it("桁をそろえて書く。−0.0 を出さない", () => {
    expect(formatNumber(19.66, 1)).toBe("19.7");
    expect(formatNumber(-2.45, 1)).toBe("-2.4");
    expect(formatNumber(-0.04, 1)).toBe("0.0");
    expect(formatNumber(1016.5, 0)).toBe("1017");
    expect(formatNumber(2, 1)).toBe("2.0");
    expect(formatNumber(1.005, 2)).toBe("1.01");
  });

  it("有限でない数は「—」（値が無い）。投げない（画面を止めない）・0 にしない。桁の誤りは投げる", () => {
    expect([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY].map((v) => formatNumber(v, 1))).toEqual(["—", "—", "—"]);
    expect(() => formatNumber(1, 1.5)).toThrow(/桁/);
  });
});

// ── 正本を通らない丸めの見張り（ラチェット。審査 9-3 の推奨：件数だけでなく場所を識別する）──────────────
// 画面・共通のコード・Worker で、toFixed・Math.round・floor・ceil・trunc を直に呼ぶ場所を、
//   「ファイル#囲む関数の名前:呼び方」ごとに数える。場所を1つ消して別の関数に1つ足しても、新しい場所として落ちる。
// kind：その場所の区分。置き換えの作業で付ける（wx＝気象の値・time＝時刻と時間・ratio＝割合・geom＝図の座標・other＝そのほか、
//   unclassified＝まだ）。wx は正本の関数へ置き換えて消す。ほかは理由（why）を書いて残す。
const ROOTS = ["src", "shared", "worker/src"];
const LIST = join(__dirname, "rounding-sites.json");
const METHODS = new Set(["round", "floor", "ceil", "trunc"]);
type Node = { type?: string; [k: string]: unknown };
type Listed = { n: number; kind: "unclassified" | "wx" | "time" | "ratio" | "geom" | "other"; why?: string };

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

const isFn = (n: unknown) => !!n && typeof n === "object" && /Function|ArrowFunction/.test(String((n as Node).type));
const nameOf = (n: Node): string | null => {
  const id = (k: string) => ((n[k] as Node | undefined)?.name as string | undefined) ?? null;
  if (n.type === "FunctionDeclaration" || n.type === "FunctionExpression") return id("id");
  if (n.type === "VariableDeclarator" && isFn(n.init)) return id("id");
  if ((n.type === "MethodDefinition" || n.type === "Property" || n.type === "PropertyDefinition") && isFn(n.value)) return id("key");
  return null;
};
/** 直の丸めの呼び方（"toFixed"・"Math.round" …）。当たらなければ null。 */
const callOf = (n: Node): string | null => {
  if (n.type !== "CallExpression") return null;
  const c = n.callee as Node;
  if (c?.type !== "MemberExpression" && c?.type !== "StaticMemberExpression") return null;
  const prop = (c.property as Node | undefined)?.name as string | undefined;
  if (prop === "toFixed") return "toFixed";
  const obj = c.object as Node | undefined;
  return obj?.type === "Identifier" && obj.name === "Math" && prop && METHODS.has(prop) ? `Math.${prop}` : null;
};

/** 場所（ファイル#囲む関数:呼び方）→ 数。正本のファイル自身は数えない。 */
function roundingSites(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of files()) {
    const rel = relative(".", f);
    if (rel === "shared/numbers.ts") continue;
    const src = readFileSync(f, "utf8");
    if (!/toFixed\(|Math\.(round|floor|ceil|trunc)\(/.test(src)) continue;
    const stack: string[] = [];
    const visit = (n: unknown): void => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach(visit);
      const o = n as Node;
      const name = typeof o.type === "string" ? nameOf(o) : null;
      if (name) stack.push(name);
      const call = typeof o.type === "string" ? callOf(o) : null;
      if (call) {
        const k = `${rel}#${stack.at(-1) ?? "(top)"}:${call}`;
        out[k] = (out[k] ?? 0) + 1;
      }
      for (const v of Object.values(o)) if (v && typeof v === "object") visit(v);
      if (name) stack.pop();
    };
    visit(parseAst(src, { lang: f.endsWith(".tsx") ? "tsx" : "ts" }, f));
  }
  return out;
}

describe("正本を通らない丸めを増やさない（ラチェット）", () => {
  const read = (): Record<string, Listed> => (existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {});

  if (process.env.NUMBERS_WRITE)
    it("一覧を書き直す（区分と理由は残す。新しい場所は unclassified）", () => {
      const old = read();
      const now = roundingSites();
      const out = Object.fromEntries(Object.entries(now).map(([k, n]) => { const why = whyAfterWrite(old[k] as { n: number; why?: string } | undefined, n); return [k, { ...(old[k] ?? { kind: "unclassified" }), n, ...(why ? { why } : {}) }]; }));
      writeFileSync(LIST, `${JSON.stringify(out, null, 1)}\n`);
    });

  it("増えた場所には新しいわけを書く（前のわけのまま通さない、12/13 外の審査 T1-08）", () => {
    expect(unexplainedGrowth(read() as Record<string, { why?: string }>)).toEqual([]);
  });
  it("一覧に無い場所・数が増えた場所が無い。減った場所も一覧を書き直す", () => {
    const listed = read();
    const now = roundingSites();
    const grown = Object.entries(now).filter(([k, n]) => n > (listed[k]?.n ?? 0)).map(([k, n]) => `${k}：${listed[k]?.n ?? 0} → ${n}`);
    const shrunk = Object.entries(listed).filter(([k, v]) => (now[k] ?? 0) < v.n).map(([k, v]) => `${k}：${v.n} → ${now[k] ?? 0}`);
    const msg = "気象の値の丸めは shared/numbers.ts の roundJma・formatNumber を使う（どの量を何桁にするかは量の定義から）。時刻・割合・図の座標の丸めを直に書くときは、NUMBERS_WRITE=1 で test/numbers/rounding-sites.json を書き直し、kind と why を書く";
    expect({ grown, shrunk }, msg).toEqual({ grown: [], shrunk: [] });
  });

  it("区分を付けた場所（unclassified 以外）には理由がある。wx（気象の値）として残すなら、その理由", () => {
    const bad = Object.entries(read()).filter(([, v]) => v.kind !== "unclassified" && !v.why).map(([k]) => k);
    expect(bad).toEqual([]);
  });
});
