// 壊して確かめる道具：決まりを破る変更を、ファイルを書き換えずに写しの上で当て、狙った決まりが「壊したファイルの新しい違反」を出すかを見る。
// 今のコードに違反が残っていても、増えた分だけを見るので確かめられる。
import { expect, it } from "vitest";
import type { Break, Edit } from "./breaks";
import { type Rule, type Violation, keyOf, violationsOf } from "./rules";
import { type Sources, realSources, worldOf } from "./world";

const real = realSources();
const realWorld = worldOf(real);
const base = new Map<string, Map<string, number>>();
/** 壊す前の、その決まりの違反の数（鍵ごと）。 */
function before(r: Rule): Map<string, number> {
  const got = base.get(r.id);
  if (got) return got;
  const m = new Map<string, number>();
  for (const v of violationsOf(realWorld, [r])) m.set(keyOf(v), (m.get(keyOf(v)) ?? 0) + 1);
  base.set(r.id, m);
  return m;
}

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
function added(edits: readonly Edit[], rules: readonly Rule[]): Violation[] {
  const w = worldOf(broken(edits));
  return rules.flatMap((r) => {
    const left = new Map(before(r));
    return violationsOf(w, [r]).filter((v) => {
      const n = left.get(keyOf(v)) ?? 0;
      left.set(keyOf(v), n - 1);
      return n <= 0;
    });
  });
}

/** 壊し方ごとに試験を作る。all はこの試験が受け持つ決まりの全部。 */
export function breakTests(breaks: readonly Break[], safe: readonly Omit<Break, "rules">[], all: readonly Rule[]): void {
  for (const b of breaks)
    it(`破ると落ちる：${b.id} ${b.how}`, () => {
      const got = added(b.edits, all.filter((r) => b.rules.includes(r.id)));
      const files = b.edits.map((e) => e.file);
      for (const rule of b.rules) expect(got.filter((v) => v.rule === rule && files.includes(v.file)), `${rule} が、壊したファイルの新しい違反を出す`).not.toEqual([]);
    });
  for (const s of safe)
    it(`守った変更では鳴らない：${s.id} ${s.how}`, () => {
      expect(added(s.edits, all)).toEqual([]);
    });
  it("どの決まりにも、破って確かめた記録がある", () => {
    const tried = new Set(breaks.flatMap((b) => b.rules));
    expect(all.map((r) => r.id).filter((id) => !tried.has(id))).toEqual([]);
    expect([...tried].filter((id) => !all.some((r) => r.id === id))).toEqual([]);
  });
}
