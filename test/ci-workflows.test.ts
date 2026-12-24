// CI の手順が、確かめの失敗を隠していないこと（外部レビュー 12/24）。
// GitHub の run は、shell を書かないと pipefail が付かない。「確かめ | tee まとめ」の形だと、確かめが落ちても tee の成功が結果になる。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = new URL("../.github/workflows/", import.meta.url);

/** 手順（「- 」で始まる塊）のうち、run の中で tee に渡しているのに、shell: bash も pipefail も無いもの。 */
export function hiddenFailures(yml: string): string[] {
  const steps = yml
    .split("\n")
    .filter((l) => !/^\s*#/.test(l))
    .join("\n")
    .split(/^(?= {6}- )/m)
    .slice(1);
  return steps.filter((s) => /\|\s*tee\b/.test(s) && !/^\s+(- )?shell: bash\s*$/m.test(s) && !/set -\w*o pipefail/.test(s)).map((s) => s.trim());
}

describe("CI の手順は、確かめの失敗を隠さない", () => {
  it("反証：tee に渡すだけの手順は見つけ、shell: bash か pipefail があれば見つけない", () => {
    const job = (step: string) => `jobs:\n  a:\n    steps:\n      - run: npm ci\n${step}\n      - run: echo ok\n`;
    expect(hiddenFailures(job(`      - timeout-minutes: 5\n        run: python3 x.py | tee -a out`))).toHaveLength(1);
    expect(hiddenFailures(job(`      # shell: bash\n      - run: python3 x.py | tee -a out`))).toHaveLength(1);
    expect(hiddenFailures(job(`      - timeout-minutes: 5\n        shell: bash\n        run: python3 x.py | tee -a out`))).toEqual([]);
    expect(hiddenFailures(job(`      - run: |\n          set -euo pipefail\n          python3 x.py | tee -a out`))).toEqual([]);
  });
  it("どの workflow にも、失敗を隠す手順が無い", () => {
    const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f));
    expect(files).toContain("check.yml");
    for (const f of files) expect(hiddenFailures(readFileSync(new URL(f, DIR), "utf8")), f).toEqual([]);
  });
});
