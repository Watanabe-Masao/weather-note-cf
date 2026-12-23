// 違反が残っている層の決まり（pending.ts）。この試験は、違反が無くなるまで赤い。
import { describe, it } from "vitest";
import { PENDING_BREAKS, PENDING_SAFE } from "./breaksPending";
import { PENDING } from "./pending";
import { textLine, violationsOf } from "./rules";
import { breakTests } from "./try";
import { SAFE } from "./breaks";
import { SCOPE_NAME, realSources, worldOf } from "./world";

const world = worldOf(realSources());

describe("違反が残っている層の決まり", () => {
  for (const r of PENDING)
    it(`${r.status === "draft" ? "【案】" : ""}${r.id}：${r.says}`, () => {
      const found = violationsOf(world, [r]);
      if (found.length) throw new Error(`違反 ${found.length} 件\n${found.map((v) => `  ${textLine(v)} … ${SCOPE_NAME[v.scope]}`).join("\n")}`);
    });
});

describe("違反が残っている決まりも、破ると落ちる", () => {
  breakTests(PENDING_BREAKS, [...SAFE, ...PENDING_SAFE], PENDING);
});
