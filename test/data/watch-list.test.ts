// 記事の担当が「見るべき物のリスト」（shared/watchList.ts）の見張り：持っているデータの全部が、対象か対象外（わけつき）に決まっていること。
// 新しく貯め始めた物は、まず data-holdings.test.ts が「一覧に無い」と言い、一覧に足すと、ここが「リストに無い」と言う。
// 人が読む表 docs/watch-list.md もここが作る（npm run ledgers）。リストの物を道具が本当に読むかは、道具の側（lookback-material.mjs の forgot）が止める。
import { readFileSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { HOLDINGS, KIND_NAME } from "../../shared/dataHoldings";
import { WATCH, type Watch, WATCHERS } from "../../shared/watchList";

const DOC = "docs/watch-list.md";
/** 一覧とリストのずれ：リストに無い物（新しく貯め始めた物）と、一覧にもう無い物。 */
const gaps = (held: readonly string[], listed: readonly string[]) => ({ 未決: held.filter((id) => !listed.includes(id)), 消えた: listed.filter((id) => !held.includes(id)) });

it("持っているデータは、全部が見るべき物のリストで、対象か対象外に決まっている", () => {
  expect(gaps(HOLDINGS.map((h) => h.id), Object.keys(WATCH)), "shared/watchList.ts に、記事で見る（daily・check・topic）か、見ない（out とわけ）かを書く").toEqual({ 未決: [], 消えた: [] });
  expect(gaps(["chart", "atarashii"], ["chart", "furui"]), "新しい物を見つける").toEqual({ 未決: ["atarashii"], 消えた: ["furui"] });
});
it("対象外にはわけ、出たときだけの物には条件がある。調べるためだけの物と、どこにも無い物は、対象にしない", () => {
  for (const h of HOLDINGS) {
    const w = WATCH[h.id];
    expect(w.look === "out", h.id).toBe(!!h.lookOnly || h.spans.length === 0);
    expect((w.look === "out" ? w.why : w.look === "check" ? w.out : w.look === "topic" ? w.when : "毎日").length, h.id).toBeGreaterThan(1);
    // 出たときだけの物は、その日に出ていたかを調べる。書き手まかせ（topic）にしない
    if (h.sometimes && !h.lookOnly) expect(w.look, h.id).toBe("check");
  }
});

export function watchDoc(): string {
  const names = (look: Watch["look"]) => HOLDINGS.filter((h) => WATCH[h.id].look === look);
  const table = (head: string, look: Watch["look"], text: (w: Watch) => string) => [`| 物 | 種類 | ${head} |`, "| --- | --- | --- |", ...names(look).map((h) => `| ${h.name}<br>\`${h.id}\` | ${KIND_NAME[h.kind].replace(/（.*/, "")} | ${text(WATCH[h.id])} |`), ""];
  return [
    "# 記事の担当が見るべき物のリスト",
    "",
    "振り返りの記事の担当が、持っているデータのうち何を見るかの表です。`shared/watchList.ts` から作ります（`npm run ledgers`）。手で直しません。",
    "",
    "- 持っているデータ（[data-holdings.md](data-holdings.md)）は、全部がここで**対象**か**対象外**のどちらかに決まっています。新しく貯め始めた物がここに無ければ、検査が落ちます。",
    "- 対象のうち「毎日」と「出たときだけ」は、材料の道具が毎回取り出します。取り出していなければ、道具が止まります。",
    "- 見ないまま書いた記事は、検査が落とし、送る道具が断ります（[lookback.md](lookback.md) 6章「無い、と書く前に」）。",
    "",
    "## 担当と、受け取る物",
    "",
    "| 担当 | 見る物 |",
    "| --- | --- |",
    ...WATCHERS.map((w) => `| ${w.name} | ${w.how} |`),
    "",
    `## 対象：毎日かならず見る（${names("daily").length}）`,
    "",
    ...table("見ていないとき", "daily", () => "送る道具が断る"),
    `## 対象：出たときだけ。その日に出ていたかを、毎回調べる（${names("check").length}）`,
    "",
    ...table("記事が見なければならない日", "check", (w) => (w.look === "check" ? w.out : "")),
    `## 対象：その話を書く日に見る（${names("topic").length}）`,
    "",
    "材料には「あるが見ていない」と、見るときが出ます。海面水温だけは、材料の道具が毎回1行を出します。ほかは、まだ中身を取り出しません。取り出し方は [archive.md](archive.md)。",
    "",
    ...table("見るとき", "topic", (w) => (w.look === "topic" ? w.when : "")),
    `## 対象外（${names("out").length}）`,
    "",
    ...table("見ないわけ", "out", (w) => (w.look === "out" ? w.why : "")),
  ].join("\n");
}

it("docs/watch-list.md は、リストと同じ（違えば npm run ledgers）", () => {
  const now = watchDoc();
  if (process.env.WATCH_LIST_WRITE) writeFileSync(DOC, now);
  expect(readFileSync(DOC, "utf8")).toBe(now);
});
