// 見張りが本当に落ちるか（壊し方の一覧は breaks.ts、確かめ方は try.ts）。
import { describe, expect, it } from "vitest";
import { BREAKS, SAFE } from "./breaks";
import { RULES } from "./rules";
import { breakTests } from "./try";

describe("層の決まりを破ると、狙った決まりが落ちる", () => {
  breakTests(BREAKS, SAFE, RULES);
  it("壊し方の名前が重なっていない", () => {
    expect(new Set(BREAKS.map((b) => b.id)).size).toBe(BREAKS.length);
  });
});
