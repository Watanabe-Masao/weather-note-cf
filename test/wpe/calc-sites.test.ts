// 画面側で気象の値をまとめて計算している場所を、構文木から数える（WPE V15-1-02・D-03、test/wpe/calcSites.ts）。
// 外部レビュー（12/1 ER-01）でラチェットにした：場所を「ファイル#関数:名前」の識別子で一覧（calc-sites.json）に持ち、
//   - 一覧に無い場所が足されたら落とす（総数が同じでも：ほかを消して同じ数だけ足しても見つかる）
//   - 同じ識別子の数が増えても落とす
//   - 減った・消えたのはよい（WPE の演算へ移したら一覧から外す：WPE_WRITE=1 で書き直す）
// 足すのが正しいとき（描画の計算・やむを得ない計算）は、書き直しで cls が "new" になった行を、人が "draw" か "weather" に変え、
// why に理由を書く（"new" のままだと落ちる）。描画の座標・軸の範囲は "draw" として分け、気象の計算の数に入れない。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allSites, guessClass, keyCounts, type Listed, ratchet, siteKey, sitesIn, sourceFiles } from "./calcSites";
import { unexplainedGrowth, whyAfterWrite } from "../support/ratchetWhy";

const LIST = join(__dirname, "calc-sites.json");

describe("構文木の土台（D-03）", () => {
  it("src のすべてのファイルを rolldown の parseAst で読める", () => {
    const bad: string[] = [];
    for (const f of sourceFiles()) {
      try {
        sitesIn(f);
      } catch (e) {
        bad.push(`${f}: ${String(e).slice(0, 120)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("数える形を見分ける（reduce・Math.max(...x)・名前の呼び出し）。広げない Math.max は数えない。囲む関数の名前を持つ", () => {
    const s = sitesIn(
      "x.ts",
      ["const a = xs.reduce((t, v) => t + v, 0);", "function axisOf(xs) { return Math.max(...xs); }", "const c = Math.max(1, 2);", "const f = () => mean(xs);", "const e = other(xs);"].join("\n"),
    );
    expect(s.map((x) => `${x.line}:${x.kind}:${x.name}:${x.fn}`)).toEqual(["1:reduce:reduce:(top)", "2:extreme:Math.max:axisOf", "4:helper:mean:f"]);
  });
});

describe("ラチェット（ER-01）", () => {
  it("総数が同じでも、新しい場所を見つける（5 か所消して 5 か所足しても）", () => {
    const before = sitesIn("src/x.ts", ["function a(xs) { return xs.reduce((t, v) => t + v, 0); }", "function b(xs) { return mean(xs); }"].join("\n"));
    const after = sitesIn("src/x.ts", ["function a(xs) { return xs.reduce((t, v) => t + v, 0); }", "function sneaky(xs) { return median(xs); }"].join("\n"));
    const listed = Object.fromEntries(Object.entries(keyCounts(before)).map(([k, n]) => [k, { n }]));
    expect(after.length).toBe(before.length);
    expect(ratchet(listed, keyCounts(after))).toEqual({ added: ["src/x.ts#sneaky:median"], grown: [], gone: ["src/x.ts#b:mean"] });
  });
  it("同じ関数の中で増えたら見つける。描画の見立て：画面の部品の軸・範囲の Math.max は描画", () => {
    const one = sitesIn("src/ui/C.tsx", "function axisRange(xs) { return Math.max(...xs); }");
    const two = sitesIn("src/ui/C.tsx", "function axisRange(xs) { return Math.max(...xs) + Math.max(...xs); }");
    const listed = Object.fromEntries(Object.entries(keyCounts(one)).map(([k, n]) => [k, { n }]));
    expect(ratchet(listed, keyCounts(two)).grown).toEqual(["src/ui/C.tsx#axisRange:Math.max"]);
    expect(guessClass(one[0])).toBe("draw");
    expect(guessClass(sitesIn("src/ui/C.tsx", "function rainTotal(xs) { return xs.reduce((t, v) => t + v, 0); }")[0])).toBe("weather");
  });

  it("外部レビュー第2回 R2-04 の例：同じ関数に独自の最大を足すと止まる（名前を変えても・同じ名前でも）", () => {
    const before = "function summarize(values: number[]) {\n  const max = Math.max(...values);\n  return max;\n}";
    const after = "function summarize(values: number[], otherValues: number[]) {\n  const max = Math.max(...values);\n  // 新しく追加された独自演算\n  const anotherMax = Math.max(...otherValues);\n  return max + anotherMax;\n}";
    const listed = Object.fromEntries(Object.entries(keyCounts(sitesIn("src/ui/S.ts", before))).map(([k, n]) => [k, { n }]));
    expect(ratchet(listed, keyCounts(sitesIn("src/ui/S.ts", after)))).toEqual({ added: [], grown: ["src/ui/S.ts#summarize:Math.max"], gone: [] });
    // コメントや行を足しても、識別子は変わらない（行番号に頼らない）
    const moved = `// 説明\n\n${before}`;
    expect(ratchet(listed, keyCounts(sitesIn("src/ui/S.ts", moved)))).toEqual({ added: [], grown: [], gone: [] });
  });

  const now = keyCounts(allSites());
  const read = (): Record<string, Listed> => (existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {});
  if (process.env.WPE_WRITE)
    it("一覧を書き直す（減った・消えた物を外し、足された物は cls: new で足す。最初の1回だけは名前から見立てる）", () => {
      const old = read();
      const first = !Object.values(old).some((x) => typeof x === "object" && "n" in x);
      const sites = allSites();
      const out: Record<string, Listed> = {};
      for (const [k, n] of Object.entries(now)) {
        const s = sites.find((x) => siteKey(x) === k)!;
        const why = whyAfterWrite(old[k] as { n: number; why?: string } | undefined, n);
        out[k] = first ? { n, cls: guessClass(s) } : old[k] ? { ...old[k], n, ...(why ? { why } : {}) } : { n, cls: "new" };
      }
      writeFileSync(LIST, JSON.stringify(out, null, 2) + "\n");
    });

  it("増えた場所には新しいわけを書く（前のわけのまま通さない、12/13 外の審査 T1-08）", () => {
    expect(unexplainedGrowth(read() as Record<string, { why?: string }>)).toEqual([]);
  });
  it("一覧に無い場所・数の増えた場所が無い（足すなら一覧に理由つきで）", () => {
    const listed = read();
    const r = ratchet(listed, now);
    expect(r.added, "一覧に無い場所。WPE の演算にするか、WPE_WRITE=1 で足して cls と why を書く").toEqual([]);
    expect(r.grown, "同じ関数で数が増えた場所").toEqual([]);
    const pending = Object.entries(listed).filter(([, x]) => x.cls === "new" || (x.cls === "weather" && x.why === "")).map(([k]) => k);
    expect(pending, "cls が new のまま（draw か weather に変え、why に理由を書く）").toEqual([]);
    if (r.gone.length) console.warn(`減った・消えた場所（WPE_WRITE=1 で一覧から外す）：\n${r.gone.join("\n")}`);
  });

  it("気象の計算の数（描画を除く）を出す", () => {
    const listed = read();
    const weather = Object.values(listed).filter((x) => x.cls === "weather").reduce((a, x) => a + x.n, 0);
    const draw = Object.values(listed).filter((x) => x.cls === "draw").reduce((a, x) => a + x.n, 0);
    expect(weather + draw).toBe(Object.values(now).reduce((a, n) => a + n, 0));
  });
});
