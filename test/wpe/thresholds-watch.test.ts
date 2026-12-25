// 閾値の見張り（照らし 4、構文の 1 層目）：数の直書きとの比べを、一覧（threshold-sites.json）より増やさない（WPE M6 Phase 7 P4b）。
// 一覧のどの行にも分類（kept：閾値だが今は残す／display：表示の選別／not-threshold：閾値でない）と理由が要る（P4 設計審査 M6-P4-07）。
// 正本へ移すのを避けるために分類だけを変えることは認めない：分類の差分は PR の審査を通す。
// 見つけられる形・見つけられない形・補う範囲は test/wpe/thresholdSites.ts の頭に書いた（M6-P4-06）。件数が増えないことは、複製が無いことの証明ではない。
// 書き直し：WPE_WRITE=1 npx vitest run test/wpe/thresholds-watch.test.ts（新しい行は分類と理由を手で書く）
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rewriteList, unexplainedGrowth } from "../support/ratchetWhy";
import { allThresholdSites, thresholdKey, thresholdSitesIn } from "./thresholdSites";

interface Listed {
  n: number;
  cls: "kept" | "display" | "not-threshold";
  why: string;
}
const FILE = join(__dirname, "threshold-sites.json");
const listed = (): Record<string, Listed> => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {});
const counts = () => {
  const out: Record<string, number> = {};
  for (const s of allThresholdSites()) out[thresholdKey(s)] = (out[thresholdKey(s)] ?? 0) + 1;
  return out;
};

describe("閾値の見張り（照らし 4）", () => {
  it("数の直書きとの比べが、一覧に無い場所・数が増えた場所に無い。減った場所も一覧を書き直す", () => {
    const now = counts();
    const old = listed();
    if (process.env.WPE_WRITE) {
      const next = rewriteList<Listed>(old, Object.fromEntries(Object.entries(now).sort(([a], [b]) => a.localeCompare(b))), (_, n) => ({ cls: "not-threshold", why: "", n }));
      writeFileSync(FILE, `${JSON.stringify(next, null, 1)}\n`);
    }
    const l = listed();
    const added = Object.keys(now).filter((k) => !(k in l));
    const grown = Object.keys(now).filter((k) => k in l && now[k] > l[k].n);
    const shrunk = Object.keys(l).filter((k) => (now[k] ?? 0) < l[k].n);
    expect({ added, grown, shrunk }, "気象の判定条件は shared/weatherThresholds.ts の定義を読む（meets(TH.x, v)）。言葉の境目は台帳の WORD_BOUNDS。閾値でない比べは一覧に理由を書く").toEqual({ added: [], grown: [], shrunk: [] });
  });

  it("一覧のどの行にも分類と理由がある（理由の無い not-threshold は認めない）", () => {
    const bad = Object.entries(listed()).filter(([, v]) => !["kept", "display", "not-threshold"].includes(v.cls) || !v.why.trim());
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  it("増えた場所には新しいわけを書く（前のわけのまま通さない）", () => {
    expect(unexplainedGrowth(listed())).toEqual([]);
  });

  it("D-P7-04 の閉じる条件：画面に雨の日の閾値を直書きで足すと、見張りが見つける（一覧に無い場所になる）", () => {
    const code = 'const vals = (k: string) => [] as number[];\nexport function rainyDays() {\n  return vals("rain").filter((v) => v >= 1).length;\n}\nexport const wet = (r: { rain: number }) => r.rain >= 1;\n';
    const found = thresholdSitesIn("src/ui/NewScreen.tsx", code);
    expect(found.map((s) => [s.kind, s.text])).toEqual([
      ["callback", "v >= 1"],
      ["field", "r.rain >= 1"],
    ]);
    expect(found.filter((s) => thresholdKey(s) in listed())).toEqual([]);
  });

  it("見つけられない形（M6-P4-06）を固定する：定数に入れた比べ・包んだ関数・欄の名前を通らない変数は数えない", () => {
    const code = "const LIMIT = 1;\nexport const a = (rows: { rain: number }[]) => rows.filter((r) => r.rain >= LIMIT).length;\nconst isRainy = (x: number) => x >= 1;\nexport const b = (xs: number[]) => xs.filter(isRainy).length;\n";
    expect(thresholdSitesIn("src/ui/Hidden.tsx", code)).toEqual([]);
  });
});
