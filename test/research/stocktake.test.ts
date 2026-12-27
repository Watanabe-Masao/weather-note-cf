// 作った物の棚卸しの見張り（書き方は docs/thread-rules.md「作った物の棚卸し」）。
// 落とすのは、表に載っていない対象・日付や問いの無い行・証拠の無い「必要」・見る日から2週間過ぎた物。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { due } from "../../scripts/research.mjs";
// @ts-expect-error 型の無い .mjs
import { BIG, OUT, missing, noticeDoc, overdue, readStock, readStocks, sortTargets } from "../../scripts/stocktake.mjs";

const HEAD = "# 題\n\n## 棚卸し\n\n| 見る物 | 今の区分 | 次に見る日 | その日の問い |\n|---|---|---|---|\n";
const read = (row: string) => readStock("docs/a.md", `${HEAD}${row}\n\n## 次の節\n`, (f: string) => ["docs/a.md", "test/x", "docs/b.md"].includes(f));

describe("作った物の棚卸し", () => {
  const all = readStocks();
  it("大きい手書きの文書と仕組みは、どれも棚卸しの日を持つ", () => {
    expect(all.targets.big.length).toBeGreaterThan(8);
    expect(all.targets.gear.length).toBeGreaterThan(5);
    expect(all.problems).toEqual([]);
  });
  it("見る日から2週間過ぎて、まだ見ていない物が無い", () => {
    expect(overdue(all.rows, new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10))).toEqual([]);
  });
  it("対象外の一覧に、もう無い物が残っていない", () => {
    expect(Object.keys(OUT).filter((g) => !all.targets.out.includes(g))).toEqual([]);
  });
});

describe("落とす物と、落とさない物", () => {
  it.each([
    "| この文書 | まだ見ていない | 2020-01-01 | 問い |",
    "| 仕組み `test/x` | 必要（2027-01-11）：#12 の間違いを止めた | 2027-07-11 | 問い |",
    "| この文書 | 必要（2027-01-11）：手戻りがあった［決 2026-12-26-1921］ | 2027-07-11 | 問い |",
    "| この文書 | まだ言えない（2027-01-11）：記事が10本たまったら | 2027-03-01（延ばした2回） | 問い |",
    "| この文書 | 代わりがある（2027-01-11）：`docs/b.md` | 2027-02-01 | 問い |",
  ])("通る：%s", (row) => expect(read(row).problems).toEqual([]));
  it.each([
    ["証拠の無い「必要」", "| この文書 | 必要（2027-01-11）：渡辺さんが言った | 2027-07-11 | 問い |", "証拠"],
    ["見た日の無い区分", "| この文書 | 必要：#12 | 2027-07-11 | 問い |", "今の区分"],
    ["決めていない区分", "| この文書 | たぶん要る（2027-01-11）：#12 | 2027-07-11 | 問い |", "今の区分"],
    ["代わりの物が無い", "| この文書 | 代わりがある（2027-01-11）：`docs/gone.md` | 2027-02-01 | 問い |", "代わりの物"],
    ["暦に無い日", "| この文書 | まだ見ていない | 2027-02-30 | 問い |", "日付"],
    ["日付が無い", "| この文書 | まだ見ていない | — | 問い |", "日付"],
    ["3回目の延ばし", "| この文書 | まだ見ていない | 2027-02-01（延ばした3回） | 問い |", "2回まで"],
    ["問いが無い", "| この文書 | まだ見ていない | 2027-02-01 | — |", "問い"],
    ["場所が書かれていない", "| 仕組み | まだ見ていない | 2027-02-01 | 問い |", "書かれていない"],
    ["場所が無い", "| 仕組み `test/gone` | まだ見ていない | 2027-02-01 | 問い |", "test/gone"],
    ["欄が足りない", "| この文書 | まだ見ていない | 2027-02-01 |", "欄が"],
  ])("落ちる：%s", (_, row, say) => expect(read(row).problems).toEqual([expect.stringContaining(say)]));
  it("見出しだけで、行が無い", () => expect(readStock("docs/a.md", HEAD).problems).toEqual([expect.stringContaining("表")]));

  it("対象の線：手書きで長い文書だけが対象。短い物と、道具が作る物は外れる", () => {
    const long = "あ".repeat(BIG);
    const t = sortTargets({ "docs/a.md": long, "docs/s.md": long.slice(1), "docs/g.md": `手で直さない\n${long}`, "docs/archive.md": long }, ["test/x", "test/support"]);
    expect(t).toEqual({ made: ["docs/g.md"], big: ["docs/a.md"], small: ["docs/s.md"], gear: ["test/x"], out: ["docs/archive.md", "test/support"] });
    expect(missing(t, [])).toEqual([expect.stringContaining("docs/a.md"), expect.stringContaining("test/x")]);
    expect(missing(t, [...read("| この文書 | まだ見ていない | 2027-02-01 | 問い |").rows, ...read("| 仕組み `test/x` | まだ見ていない | 2027-02-01 | 問い |").rows])).toEqual([]);
  });
  it("棚卸しの日も、研究と同じ数え方で、当日から出る", () => {
    const { rows } = read("| この文書 | まだ見ていない | 2027-02-01 | 問い |");
    expect(due(rows, "2027-01-31")).toEqual([]);
    expect(due(rows, "2027-02-01")).toHaveLength(1);
    expect(overdue(rows, "2027-02-14")).toEqual([]);
    expect(overdue(rows, "2027-02-15")).toEqual([expect.stringContaining("docs/a.md")]);
  });
  it("見る日が来た当日から知らせる。前の日までは空で、同じ中身なら日が変わっても文が変わらない", () => {
    const rows = [...read("| この文書 | まだ見ていない | 2027-02-01 | 問い一 |").rows, ...read("| 仕組み `test/x` | まだ見ていない | 2027-02-08 | 問い二 |").rows];
    expect(noticeDoc(rows, "2027-01-31")).toBe("");
    const first = noticeDoc(rows, "2027-02-01");
    expect(first).toContain("| 2027-02-01 | この文書 | `docs/a.md` | 問い一 | 2027-02-15 |");
    expect(first).not.toContain("問い二");
    expect(noticeDoc(rows, "2027-02-07")).toBe(first);
    expect(noticeDoc(rows, "2027-02-08")).toContain("問い二");
  });
});
