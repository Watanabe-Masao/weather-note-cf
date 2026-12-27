// 研究をやりっぱなしにしないための見張り。落とすのは3つだけ：行き先の無い研究・日付の無い「待つ」・使った先のファイルが無い物。
// 見る日が過ぎただけでは落とさない（npm run research -- --due が出す）。一覧 docs/research-list.md もここが作る（npm run ledgers）。
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { due, listDoc, readAll, readTable } from "../../scripts/research.mjs";
// @ts-expect-error 型の無い .mjs
import { readStocks } from "../../scripts/stocktake.mjs";

const DOC = "docs/research-list.md";
const all = readAll();
const HEAD = "# 題\n\n## 行き先\n\n| 問い | 今の答え | 行き先 | 次に見る日 | その日に決めること |\n|---|---|---|---|---|\n";
const problems = (row: string): string[] => readTable("x", `${HEAD}${row}\n\n## 次の節\n`, (f: string) => f === "shared/a.ts").problems;

describe("研究の行き先", () => {
  it("どの研究にも行き先があり、待つ物には日付が、使った物には実在する先がある（書き方は research/README.md）", () => {
    expect(all.folders.length).toBeGreaterThan(40);
    expect(all.problems).toEqual([]);
  });
  it(`${DOC} が、README と棚卸しの表に合っている`, () => {
    if (process.env.RESEARCH_LIST_WRITE) writeFileSync(DOC, listDoc(all, readStocks()));
    expect(readFileSync(DOC, "utf8"), "npm run ledgers で作り直す").toBe(listDoc(all, readStocks()));
  });
});

describe("落とす物と、落とさない物", () => {
  it("正しい3つの形は通る。昔の日付でも、延ばした回数が付いていても通る", () => {
    for (const row of ["| 問 | 答 | 使った：`shared/a.ts` | — | — |", "| 問 | 答 | やめた：線に届かない | — | — |", "| 問 | 答 | 待つ：見るだけ | 2020-01-01 | 決める |", "| 問 | 答 | 待つ：記録 | 2027-03-01（延ばした2回） | 決める |"]) expect(problems(row), row).toEqual([]);
  });
  it("表が無い・行が無い", () => {
    for (const text of ["", "# 題\n", HEAD]) expect(readTable("x", text).problems, text).toEqual([expect.stringContaining("表")]);
  });
  it.each([
    ["行き先が空", "| 問 | 答 |  | — | — |", "どれでもない"],
    ["3つのどれでもない", "| 問 | 答 | 検討中：あとで | 2027-03-01 | — |", "どれでもない"],
    ["わけの無い「やめた」", "| 問 | 答 | やめた： | — | — |", "どれでもない"],
    ["日付の無い「待つ」", "| 問 | 答 | 待つ：記録 | — | — |", "日付"],
    ["暦に無い日", "| 問 | 答 | 待つ：記録 | 2027-02-30 | — |", "日付"],
    ["使った先を書いていない", "| 問 | 答 | 使った：画面 | — | — |", "書かれていない"],
    ["使った先が無い", "| 問 | 答 | 使った：`shared/gone.ts` | — | — |", "shared/gone.ts"],
    ["欄が足りない", "| 問 | 答 | 待つ：記録 | 2027-03-01 |", "欄が"],
  ])("%s", (_, row, say) => expect(problems(row)).toEqual([expect.stringContaining(say)]));
  it("見る日が来た物：当日は入り、次の日の物は入らない。近い順", () => {
    const { rows } = readTable("x", `${HEAD}| 後 | 答 | 待つ：あ | 2027-03-02 | — |\n| 当日 | 答 | 待つ：い | 2027-03-01 | — |\n| 前 | 答 | 使った：\`shared/a.ts\` | 2027-01-15 | — |\n| 無し | 答 | やめた：う | — | — |\n`, () => true);
    expect(due(rows, "2027-03-01").map((r: { question: string }) => r.question)).toEqual(["前", "当日"]);
  });
});
