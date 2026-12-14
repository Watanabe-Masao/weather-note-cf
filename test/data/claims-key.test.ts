// 鍵の対象の集まりに、選んだ日々と時間帯を入れる（段3 の最初の条件 2、段2 完了審査 A の SA-C-10）。
// 前は端の 2 日だけで、11/1〜30 の全部・11/1 と 11/30 だけ・朝だけが同じ鍵だった（月の概要は選び方で数が変わる）。答えは手で書いた。
import { describe, it } from "vitest";
import { claimKeyText, monthRainClaims, setOf } from "../../shared/claims/period";

function same(got: unknown, want: unknown) {
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) throw new Error(`出た：${g}\n要る：${w}`);
}
function differ(a: string, b: string) {
  if (a === b) throw new Error(`同じ鍵になった：${a}`);
}
const nov = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const keyOf = (a: ReturnType<typeof setOf>) =>
  claimKeyText(monthRainClaims({ place: "47893", grain: "month", span: { a, b: a }, a: { rain: 1, q: {} }, b: { rain: 1, q: {} }, pair: undefined, digits: 1 })[0]!.key);

describe("集まりの形（setOf）", () => {
  it("1 か月の全部は期間だけ（days も bands も持たない）", () => same(setOf(nov), { from: "2026-11-01", to: "2026-11-30" }));
  it("端の 2 日だけは、選んだ日を持つ", () => same(setOf(["2026-11-30", "2026-11-01"]), { from: "2026-11-01", to: "2026-11-30", days: "2026-11-01,2026-11-30" }));
  it("続きの日は区間にまとめる（月をまたいでも）", () =>
    same(setOf(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-05"]), { from: "2026-11-29", to: "2026-12-05", days: "2026-11-29..2026-12-01,2026-12-05" }));
  it("時間帯は並べてつなぐ。無い・空なら持たない", () => {
    same(setOf(nov, new Set(["noon", "morning"])), { from: "2026-11-01", to: "2026-11-30", bands: "morning+noon" });
    same(setOf(nov, null), { from: "2026-11-01", to: "2026-11-30" });
    same(setOf(nov, []), { from: "2026-11-01", to: "2026-11-30" });
  });
  it("並びと重なりによらず同じ形", () => same(setOf(["2026-11-03", "2026-11-01", "2026-11-03"]), setOf(["2026-11-01", "2026-11-03"])));
});

describe("鍵：審査で同じになっていた 3 つが別の鍵（SA-C-10）", () => {
  const all = keyOf(setOf(nov));
  it("11/1〜30 の全部と、11/1 と 11/30 だけ", () => differ(all, keyOf(setOf(["2026-11-01", "2026-11-30"]))));
  it("11/1〜30 の全部と、朝だけ", () => differ(all, keyOf(setOf(nov, ["morning"]))));
  it("同じ選び方は同じ鍵（入れた順によらない）", () => same(keyOf(setOf([...nov].reverse(), ["noon", "morning"])), keyOf(setOf(nov, ["morning", "noon"]))));
});
