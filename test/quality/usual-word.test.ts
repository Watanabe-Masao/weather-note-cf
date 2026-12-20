// 「ふつう」という言葉は 1 つの型だけが言う（2026-12-20 渡辺さん「ふつうということばを使う時は同じ型を使用するように強制させましょう」）。
// 意味：「ふつう」＝いまの気候で、この時季に実際によく出る範囲（最近 5 年の実際の値。平年は使わない）。正本は shared/usual.ts。
// 見張り（画面と言葉のファイル src・shared）：
//   1. コメントの外に「ふつう」を書くファイルは、shared/usual.ts を読み込む（物差しも段の名前もそこから受け取る）。
//      読み込まないのに書くと落ちる。別の意味の「ふつう」（副詞の「ふつうは」など）は EXCEPT に why と一緒に載せる。
//   2. 段の名前の並び（やや高め・かなり高い …）を自前で書くのは shared/usual.ts だけ（USUAL_WORDS）。
//   3. EXCEPT の項目は今も「ふつう」を書いている（使わなくなったら一覧から外す。黙って残さない）。
// 見ないもの：読み込んだうえで別の意味に使うこと（人が読んで止める）、docs と試験。
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const OWNER = "shared/usual.ts";
/** 別の意味の「ふつう」。why を書く。 */
const EXCEPT: Record<string, string> = {
  "shared/fullMoonNames.ts": "満月の物語の文。副詞の「ふつう（は）」で、天気の物差しの言葉ではない",
  "src/beta/BasisSheet.tsx": "β の推定モデルの説明（どの要因も基準のときの中心）。管理者だけの画面。言い替えは別に決める（12/20 に渡辺さんへ報告）",
};

function files(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(join(ROOT, dir))) {
    const p = join(dir, n);
    if (statSync(join(ROOT, p)).isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}

/** コメント（行の注釈・ブロック注釈）を除いた文字。文字列の中の // は残す（「https://」など）。 */
export function codeOf(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1"))
    .join("\n");
}

const importsOwner = (src: string) => /from\s+["'][./]*(?:\.\.\/)*(?:shared\/)?usual["']/.test(src) || /from\s+["'][^"']*\/shared\/usual["']/.test(src);

const sites = () =>
  [...files("src"), ...files("shared")].map((f) => {
    const src = readFileSync(join(ROOT, f), "utf-8");
    const code = codeOf(src);
    return { f: relative(ROOT, join(ROOT, f)), says: code.includes("ふつう"), imports: importsOwner(src), steps: /やや高め[\s\S]{0,40}かなり高い/.test(code) };
  });

describe("「ふつう」は 1 つの型だけが言う", () => {
  it("道具：コメントを外し、読み込みを見分ける（反証）", () => {
    expect(codeOf('const a = 1; // ふつう\n/* ふつう */ const b = "ふつう";')).not.toMatch(/ふつう.*\n?.*ふつう/);
    expect(codeOf('const u = "https://x";').includes("https://x")).toBe(true);
    expect(importsOwner('import { usualOf } from "../../shared/usual";')).toBe(true);
    expect(importsOwner('import { usualOf } from "./usual";')).toBe(true);
    expect(importsOwner('import { x } from "../../shared/usualRange";')).toBe(false);
  });

  it("「ふつう」を書くファイルは shared/usual.ts を読み込む", () => {
    const bad = sites()
      .filter((s) => s.says && s.f !== OWNER && !s.imports && !EXCEPT[s.f])
      .map((s) => s.f);
    expect(bad, "「ふつう」は shared/usual.ts の usualOf・usualScaleAt・USUAL_WORDS から受け取る").toEqual([]);
  });

  it("段の名前の並びを書くのは shared/usual.ts だけ", () => {
    expect(sites().filter((s) => s.steps && s.f !== OWNER).map((s) => s.f)).toEqual([]);
  });

  it("例外の一覧は今も当たる（使わなくなったら外す）", () => {
    const by = new Map(sites().map((s) => [s.f, s]));
    for (const [f, why] of Object.entries(EXCEPT)) {
      expect(why.length, f).toBeGreaterThan(10);
      expect(by.get(f)?.says, `${f} はもう「ふつう」を書いていない`).toBe(true);
    }
  });
});
