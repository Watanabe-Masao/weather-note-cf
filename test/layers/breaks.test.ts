// 見張りが本当に落ちるか：決まりを破る変更を、ファイルを書き換えずに写しの上で当て、狙った決まりが「壊したファイルの新しい違反」を出すかを見る。
// 今のコードに違反が残っていて layers.test が赤い間も、増えた分だけを見るので確かめられる。
import { describe, expect, it } from "vitest";
import { BREAKS, type Edit, SAFE } from "./breaks";
import { RULES, type Sources, type Violation, keyOf, realSources, violationsOf, worldOf } from "./rules";

const real = realSources();
const count = (vs: readonly Violation[]) => {
  const m = new Map<string, number>();
  for (const v of vs) m.set(keyOf(v), (m.get(keyOf(v)) ?? 0) + 1);
  return m;
};
const base = count(violationsOf(worldOf(real)));

function broken(edits: readonly Edit[]): Sources {
  const m = new Map(real);
  for (const e of edits) {
    const was = m.get(e.file);
    if (e.create != null) {
      expect(was, `${e.file} はまだ無いこと`).toBeUndefined();
      m.set(e.file, e.create);
      continue;
    }
    expect(was, `${e.file} があること`).toBeDefined();
    if (e.find != null) expect(was!.split(e.find).length - 1, `${e.file} に「${e.find}」がちょうど 1 か所`).toBe(1);
    const body = e.find != null ? was!.replace(e.find, () => e.put!) : was!;
    m.set(e.file, `${e.before ?? ""}${body}${e.after ?? ""}`);
  }
  return m;
}
/** 壊す前より増えた違反。 */
const added = (src: Sources) => {
  const left = new Map(base);
  return violationsOf(worldOf(src)).filter((v) => {
    const n = left.get(keyOf(v)) ?? 0;
    left.set(keyOf(v), n - 1);
    return n <= 0;
  });
};

describe("決まりを破ると、狙った決まりが落ちる", () => {
  for (const b of BREAKS)
    it(`${b.id} ${b.how}`, () => {
      const got = added(broken(b.edits));
      const files = b.edits.map((e) => e.file);
      for (const rule of b.rules) expect(got.filter((v) => v.rule === rule && files.includes(v.file)), `${rule} が、壊したファイルの新しい違反を出す`).not.toEqual([]);
    });
  it("どの決まりにも、破って確かめた記録がある", () => {
    const tried = new Set(BREAKS.flatMap((b) => b.rules));
    expect(RULES.map((r) => r.id).filter((id) => !tried.has(id))).toEqual([]);
    expect([...tried].filter((id) => !RULES.some((r) => r.id === id))).toEqual([]);
  });
});

describe("決まりを守った変更では鳴らない", () => {
  for (const s of SAFE)
    it(`${s.id} ${s.how}`, () => {
      expect(added(broken(s.edits))).toEqual([]);
    });
});
