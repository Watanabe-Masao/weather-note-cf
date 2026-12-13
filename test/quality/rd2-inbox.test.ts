// 段2 の受け口（test/quality/rules/rd2.json）と、段1 の台帳の未確認の引き継ぎが食い違わないか（12/13 段2 の設計 5 章、正しさの板 SA-08）。
// 17 件の欠け・重なり・空を落とし、壊し方の置き換えが今のコードに 1 か所だけ当たるか（古い置き換えのまま通らない）を見る。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Mutation = { id: string; file: string; find: string; catch: unknown[] };
type Rule = { id: string; from: { ledger: string; hole: string }; expect: string[]; mutations: Mutation[] };
type Handover = { hole: string; to: string; kind?: string; items?: string[]; ref?: { ledger: string; rule: string } };
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const inbox = read("test/quality/rules/rd2.json") as { rules: Rule[] };
const LEDGERS = ["compare", "state", "day", "month"];
const toRd2 = LEDGERS.flatMap((l) => ((read(`test/quality/rules/${l}.json`).handover ?? []) as Handover[]).filter((h) => h.to.includes("rd-2") || h.ref?.ledger === "rd2").map((h) => ({ ledger: l, ...h })));

describe("段2 の受け口と、段1 の台帳の引き継ぎ", () => {
  it("段2 へ渡した引き継ぎは 4 項目・17 件（12/13 段1 の完了の報告）", () => {
    expect(toRd2.length).toBe(4);
    expect(toRd2.flatMap((h) => h.items ?? inbox.rules.find((r) => r.id === h.ref?.rule)?.expect ?? []).length).toBe(17);
  });
  it("引き継ぎ 1 つに受け口の決まりがちょうど 1 つあり、id の集まりが同じ（欠け・余り・空なし）", () => {
    for (const h of toRd2) {
      const rs = inbox.rules.filter((r) => r.from.ledger === h.ledger && r.from.hole === h.hole);
      expect(rs.map((r) => r.id), `${h.ledger}：${h.hole}`).toHaveLength(1);
      const r = rs[0];
      expect(r.expect.length, r.id).toBeGreaterThan(0);
      if (h.kind === "unverified") expect([...(h.items ?? [])].sort(), r.id).toEqual([...r.expect].sort());
      // 確かめ済みに書き替えたら、参照先はこの受け口の決まり
      if (h.kind === "verified") expect(h.ref, r.id).toEqual({ ledger: "rd2", rule: r.id });
    }
  });
  it("受け口の id は全体で重ならず、どの id にも壊し方が 1 つある", () => {
    const all = inbox.rules.flatMap((r) => r.expect);
    expect(new Set(all).size).toBe(all.length);
    for (const r of inbox.rules) expect(r.mutations.map((m) => m.id).sort(), r.id).toEqual([...r.expect].sort());
  });
  it("壊し方の置き換えが、今のコードにちょうど 1 か所当たる（古い置き換えのまま残らない）", () => {
    for (const m of inbox.rules.flatMap((r) => r.mutations)) expect(readFileSync(m.file, "utf8").split(m.find).length - 1, m.id).toBe(1);
  });
});
