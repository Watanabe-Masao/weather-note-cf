// 満月の物語の上の帯（.ms-topband）：動きを減らす設定では、文が横書きで上へ流れて「物語をとばす」「止める」「×」の下を
// 通る（#525、12/01 iPhone の録画）。そのときだけ、ボタンの下端の少し下まで夜の色で透けさせない。通常の物語は変えない。
// 画面での確かめ（帯の中に字が透けて見えるか、4 つの大きさ・両方の満月）は PR のコメント。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/styles.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** @media の中身（波かっこの釣り合いで切り出す）。 */
function mediaBlocks(query: string): string[] {
  const out: string[] = [];
  let at = css.indexOf(query);
  while (at >= 0) {
    const open = css.indexOf("{", at);
    let depth = 0;
    let i = open;
    for (; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}" && --depth === 0) break;
    }
    out.push(css.slice(open + 1, i));
    at = css.indexOf(query, i);
  }
  return out;
}

/** 規則の中身（宣言）。@media の外だけ、または渡した中身から。 */
const rule = (src: string, sel: string) => src.match(new RegExp(`(?:^|[}\\s])${sel.replace(".", "\\.")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

describe("満月の物語の上の帯", () => {
  it("動きを減らす設定では、帯の下端の --space-4 上まで夜の色で透けさせない", () => {
    const reduce = mediaBlocks("@media (prefers-reduced-motion: reduce)").map((b) => rule(b, ".ms-topband")).filter(Boolean);
    expect(reduce).toHaveLength(1);
    expect(reduce[0]).toMatch(/opacity:\s*1\s*;/); // 下の規則の 0.85 を、不透明に戻す
    expect(reduce[0]).toMatch(/linear-gradient\(\s*var\(--bk-night-1\)\s+calc\(100%\s*-\s*var\(--space-4\)\)\s*,\s*transparent\s*\)/);
  });

  it("帯は、ボタン（上から --space-4、高さ --tap-min）の下端より --space-4 以上高い（透けない所にボタンが収まる）", () => {
    const base = rule(css, ".ms-topband");
    // 高さ = 上の余白 + --space-4 * 2 + --tap-min + --space-4。透けない所は下端の --space-4 上まで、ボタンの下端は --space-4 + --tap-min。
    expect(base).toMatch(/height:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*var\(--space-4\)\s*\*\s*2\s*\+\s*var\(--tap-min\)\s*\+\s*var\(--space-4\)\)/);
    expect(rule(css, ".ms-close")).toMatch(/top:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*var\(--space-4\)\)/);
    expect(rule(css, ".ms-skip")).toMatch(/top:\s*calc\(env\(safe-area-inset-top,\s*0px\)\s*\+\s*var\(--space-4\)\)/);
  });

  it("通常の物語の帯は、上から透明へ薄れる今の形のまま", () => {
    const base = rule(css, ".ms-topband");
    expect(base).toMatch(/background:\s*linear-gradient\(var\(--bk-night-1\),\s*transparent\)/);
    expect(base).toMatch(/opacity:\s*0\.85/);
  });
});
