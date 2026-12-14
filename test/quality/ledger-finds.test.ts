// 台帳の壊し方の置き換え（find）が、今のコードにちょうど 1 か所当たるか（全部の台帳。12/14 段2 の試験の見直し E）。
// 前は段2 の受け口（rd2.json）だけを見ていた。コードを直して find が当たらなくなると、break-check は「壊せなかった」と言うが、
// 回すまで分からない。ここで、どの台帳でも古い置き換えのまま残らないようにする（回すより先に CI で止める）。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = "test/quality/rules";
const ledgers = readdirSync(DIR).filter((f) => f.endsWith(".json") && !f.endsWith(".result.json"));
type Mutation = { id: string; file: string; find: string };

describe("台帳の壊し方の置き換えは、今のコードにちょうど 1 か所当たる", () => {
  it("台帳を読めている（空なら、読み方が壊れている）", () => {
    expect(ledgers.length).toBeGreaterThan(0);
  });
  for (const f of ledgers)
    it(f, () => {
      const rules = (JSON.parse(readFileSync(join(DIR, f), "utf8")).rules ?? []) as { mutations?: Mutation[] }[];
      const bad = rules
        .flatMap((r) => r.mutations ?? [])
        .map((m) => ({ id: m.id, n: readFileSync(m.file, "utf8").split(m.find).length - 1 }))
        .filter((x) => x.n !== 1)
        .map((x) => `${x.id}：${x.n} か所`);
      if (bad.length) throw new Error(bad.join("\n"));
    });
});
