// 見張りの表をまとめて直す命令（scripts/ledgers.mjs、12/25 rd-27）と、その決まり（test/support/ratchetWhy.ts の rewriteList）。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { LISTS, MEANING, movedFinds } from "../scripts/ledgers.mjs";
import { GROWN_MARK, movedKeys, rewriteList, unexplainedGrowth } from "./support/ratchetWhy";

type L = { n: number; cls?: string; why?: string };
type List = { test: string; file: string; env: Record<string, string> };
const write = (prev: Record<string, L>, now: Record<string, number>) => rewriteList<L>(prev, now, (_, n) => ({ n, cls: "new" }));

describe("一覧の書き直しは、悪くなった所を黙って通さない", () => {
  const prev = { "a.ts#f:max": { n: 2, cls: "draw", why: "座標" } };
  it("減った数は下げ、消えた場所は外す", () => {
    expect(write(prev, { "a.ts#f:max": 1 })).toEqual({ "a.ts#f:max": { n: 1, cls: "draw", why: "座標" } });
    expect(write(prev, {})).toEqual({});
  });
  it("増えた場所には印が付き、新しいわけを書くまで落ちる", () => {
    const out = write(prev, { "a.ts#f:max": 3 });
    expect(out["a.ts#f:max"].why?.startsWith(GROWN_MARK)).toBe(true);
    expect(unexplainedGrowth(out)).toEqual(["a.ts#f:max"]);
    // もう 1 回回しても、印は消えない
    expect(unexplainedGrowth(write(out, { "a.ts#f:max": 3 }))).toEqual(["a.ts#f:max"]);
  });
  it("新しい場所は、わけの無い形で入る", () => {
    expect(write(prev, { "a.ts#f:max": 2, "a.ts#g:max": 1 })["a.ts#g:max"]).toEqual({ n: 1, cls: "new" });
  });
});

describe("ファイルを移しただけの場所", () => {
  const prev = { "a.ts#f:max": { n: 2, cls: "draw", why: "座標" } };
  it("関数・呼び方・数が同じで、相手が 1 つに決まれば、わけを引き継ぐ", () => {
    expect(write(prev, { "b.ts#f:max": 2 })).toEqual({ "b.ts#f:max": { n: 2, cls: "draw", why: "座標" } });
  });
  it("前の場所が残っている・数が違う・候補が 2 つ・関数の外 なら、移したとみなさない", () => {
    expect(movedKeys(prev, { "a.ts#f:max": 2, "b.ts#f:max": 2 }).size).toBe(0);
    expect(movedKeys(prev, { "b.ts#f:max": 3 }).size).toBe(0);
    expect(movedKeys(prev, { "b.ts#f:max": 2, "c.ts#f:max": 2 }).size).toBe(0);
    expect(movedKeys({ ...prev, "z.ts#f:max": { n: 2 } }, { "b.ts#f:max": 2 }).size).toBe(0);
    expect(movedKeys({ "a.ts#(top):max": { n: 1 } }, { "b.ts#(top):max": 1 }).size).toBe(0);
  });
});

describe("命令が扱う表", () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".test.ts") ? [join(d, e.name)] : []));
  it("書き直しの合図（*_WRITE）を読む試験は、どれも LISTS か MEANING に載っている", () => {
    const uses = walk("test")
      .filter((f) => f !== "test/ledgers.test.ts")
      .flatMap((f) => {
        const src = readFileSync(f, "utf8");
        const envs = [...src.matchAll(/process\.env\.([A-Z_]+_WRITE)|mayWrite\([^)]*?"([A-Z_]+_WRITE)"/g)].map((m) => m[1] ?? m[2]);
        return [...new Set(envs)].map((e) => `${f} ${e}`);
      });
    const known = [...(LISTS as List[]).flatMap((l) => Object.keys(l.env).map((e) => `${l.test} ${e}`)), ...(MEANING as { test: string; env: string }[]).map((m) => `${m.test} ${m.env}`)];
    expect(uses.length).toBeGreaterThan(20);
    expect([...uses].sort()).toEqual([...known].sort());
  });
  it("LISTS の表のファイルは、どれもある", () => {
    expect((LISTS as List[]).filter((l) => !existsSync(l.file)).map((l) => l.file)).toEqual([]);
  });
});

describe("わざと壊す一覧の、壊す所が動いたとき", () => {
  const files = { "a.ts": "x = 1;", "b.ts": "y = 2;", "c.ts": "z = 3; z = 3;" };
  const m = (file: string, find: string) => ({ list: "l", id: "i", file, find });
  it("ほかのファイルに 1 か所だけあれば候補を出し、迷うときは出さない", () => {
    expect(movedFinds([m("a.ts", "x = 1")], files)).toEqual([]);
    expect(movedFinds([m("a.ts", "y = 2")], files)[0].to).toBe("b.ts");
    expect(movedFinds([m("a.ts", "z = 3")], files)[0].to).toBe(null);
    expect(movedFinds([m("a.ts", "none")], files)[0].to).toBe(null);
  });
});
