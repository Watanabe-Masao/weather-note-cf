// 値の無い所に「—」を直に書かない（改善レビュー 12/10 R-01・決まりに足す候補）。
// 決まり：取れなかったものを「無い」と見せない（thread-rules「いつも守ること」）。読み込み中・取れなかった・記録が無い・
// 判定できない は、NoValue（src/ui/NoValue.tsx）か、状態を見た言葉で言う。「—」は状態を確かめたうえで「値が無い」と言える所だけ。
// 今ある「—」は no-value-literal.json に囲む関数ごとの数で載せ、増やさない（ラチェット。hardcode・kit-only と同じ考え方）：
//   - 一覧に無い関数で「—」を足すと落ちる → NoValue を使う。どうしても要るなら、同じ PR で一覧に足し why を書く
//   - 一覧の数より増えると落ちる
//   - 減らしたら落ちる（一覧も下げる。一覧がいつも本当の数であるため）
// 見ないもの（独立レビュー 12/10）：「—」を返す関数を通したもの（formatValue(null)・shared の NO_VALUE・brightnessText など）と、
// 似た文字（– など）。この試験が止めるのは画面のファイル（src）に「—」を直に書くことだけ。主な出どころは formatValue なので、
// R-01 の型の誤りを全部は止めない（そちらは NoValue に寄せる直しと、画面ごとの反例の試験で見る）。
// 一覧のどの項目にも why を書く（作り直しで足された項目は why が空になり、ここで落ちる。黙って基準を上げないため）。
// 一覧を作り直す：NOVALUE_WRITE=1 npx vitest run test/ui/no-value-literal.test.ts（書いた why は残す）
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ratchet } from "../wpe/calcSites";
import { allDashSites, dashSitesIn } from "./noValueLiteral";
import { mayWrite } from "../support/golden";
import { unexplainedGrowth, whyAfterWrite } from "../support/ratchetWhy";

type Listed = { n: number; why?: string };
const LIST = join(__dirname, "no-value-literal.json");

describe("「—」を拾う道具が読めること（反証の試験）", () => {
  it("文字列・JSX の文字・テンプレートの「—」だけを、囲む関数ごとに拾う", () => {
    const src = `
      export function Tile({ v }: { v: number | null }) {
        return <b>{v == null ? "—" : v}<i>—</i>{\`—\`}<span>— hPa</span></b>;
      }
      const fmt = (x: number | null) => (x == null ? '—' : String(x));
      // "—" はコメントの中なので数えない
      const range = "10〜20"; const ok = "—まで"; `;
    expect(dashSitesIn("src/ui/X.tsx", src)).toEqual({ "src/ui/X.tsx#Tile": 3, "src/ui/X.tsx#fmt": 1 });
  });
  it("ラチェット：一覧に無い・増えた・減った を分ける", () => {
    const r = ratchet({ "a#f": { n: 2 }, "b#g": { n: 1 } }, { "a#f": 3, "c#h": 1 });
    expect(r).toEqual({ added: ["c#h"], grown: ["a#f"], gone: ["b#g"] });
  });
});

describe("値の無い所の「—」（R-01）", { timeout: 30_000 }, () => {
  const now = allDashSites();
  if (mayWrite(LIST, "NOVALUE_WRITE")) {
    const prev: Record<string, Listed> = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
    const next = Object.fromEntries(Object.keys(now).sort().map((k) => { const why = whyAfterWrite(prev[k], now[k]); return [k, { n: now[k], ...(why ? { why } : {}) }]; }));
    writeFileSync(LIST, JSON.stringify(next, null, 2) + "\n");
  }
  const listed: Record<string, Listed> = JSON.parse(readFileSync(LIST, "utf8"));
  const r = ratchet(listed, now);
  it("一覧に無い関数で「—」を足さない（NoValue か、状態を見た言葉で）", () => {
    expect(r.added, "NoValue を使う。要るなら同じ PR で no-value-literal.json に足し、why を書く").toEqual([]);
  });
  it("一覧のどの項目にも why がある（作り直しで黙って足さない）", () => {
    expect(Object.keys(listed).filter((k) => !listed[k].why)).toEqual([]);
  });
  it("増えた項目には新しいわけを書く（前のわけのまま通さない、12/13 外の審査 T1-08）", () => {
    expect(unexplainedGrowth(listed)).toEqual([]);
  });
  it("一覧の数より増やさない", () => {
    expect(r.grown.map((k) => `${k}：${listed[k].n} → ${now[k]}`)).toEqual([]);
  });
  it("減らしたら一覧も下げる（NOVALUE_WRITE=1）", () => {
    expect(r.gone.map((k) => `${k}：${listed[k].n} → ${now[k] ?? 0}`)).toEqual([]);
  });
});
