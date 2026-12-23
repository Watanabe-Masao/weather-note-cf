// 「初夏のころの暖かさ」が出る日を数える（12/19 渡辺さん）。季節の中の暖かさの主張（shared/claims/seasonTemp.ts）の選んだ交点が、
// 暦の呼び名（shared/koyomiSeason.ts）のどれに入るかを、高知の 2024-12〜2026-11 の毎日の最高気温で数える。
// 使い方：npx tsx research/season-words/count.ts <normals.json（/api/normals の形）> <daily.csv（date,mean,max,min）>
import { readFileSync } from "node:fs";
import { seasonNormalsOf, seasonTempClaimOf } from "../../shared/claims/seasonTemp";
import { koyomiSeasonOf } from "../../shared/koyomiSeason";
import { WEIGHT_LINES } from "../../shared/weight/lines";
import type { Claim } from "../../shared/claims/types";
const SEASON_MIN_STEP = WEIGHT_LINES["season.step"].value.step;
const SEASON_MIN_DAYS = WEIGHT_LINES["season.days"].value.days;

const [nPath, dPath] = process.argv.slice(2);
const nj = JSON.parse(readFileSync(nPath!, "utf8"));
const normals = seasonNormalsOf(nj.station, nj.period ?? null, nj.days);
const rows = readFileSync(dPath!, "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
const abs = (x: number) => (x < 0 ? -x : x);
type Row = { date: string; v: number; step: number; rep: string | null; repDays: number | null; part: string; springPart: string | null; shown: boolean };
const out: Row[] = [];
for (const [date, , max] of rows) {
  if (!max || max === "") continue;
  const claim = { key: { place: nj.station, item: "max", date }, value: { v: +max, kind: "fixed" }, guarantee: "observed" } as unknown as Claim;
  const c = seasonTempClaimOf(date!, claim, normals);
  if (c.kind !== "ok") continue;
  const rep = c.chosen?.rep ?? null;
  const k = rep ? koyomiSeasonOf(rep) : null;
  // 春の側（1〜7 月の交点）の候補が入る呼び名（近さで選ばないとき）。
  const spring = c.candidates.find((x) => +x.rep.slice(5, 7) >= 3 && +x.rep.slice(5, 7) <= 7);
  const ks = spring ? koyomiSeasonOf(spring.rep) : null;
  const shown = abs(c.step) >= SEASON_MIN_STEP && c.beyond == null && c.chosen != null && abs(c.chosen.repDays) >= SEASON_MIN_DAYS;
  out.push({ date: date!, v: c.v, step: c.step, rep, repDays: c.chosen?.repDays ?? null, part: k?.kind === "ok" ? k.part : "-", springPart: ks?.kind === "ok" ? ks.part : null, shown });
}
const tally = (xs: Row[], f: (r: Row) => string) => { const m = new Map<string, number>(); for (const r of xs) m.set(f(r), (m.get(f(r)) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
console.log("日数", out.length, "札が出る日", out.filter((r) => r.shown).length);
console.log("札が出る日の、選んだ交点の呼び名：", JSON.stringify(tally(out.filter((r) => r.shown), (r) => r.part)));
console.log("札が出る日の、選んだ交点の呼び名（今日の月別）：");
for (const m of ["12","01","02","03","04","05","06","07","08","09","10","11"]) {
  const xs = out.filter((r) => r.shown && r.date.slice(5, 7) === m);
  console.log(" ", m, "月", xs.length, JSON.stringify(tally(xs, (r) => r.part)));
}
const shoka = out.filter((r) => r.shown && r.part === "初夏");
console.log("初夏に入る札の日", shoka.length, shoka.map((r) => `${r.date} ${r.v}℃→${r.rep}`).join(" / "));
console.log("札が出なくても選んだ交点が初夏の日", out.filter((r) => r.part === "初夏").length);
const winterWarm = out.filter((r) => ["12", "01", "02"].includes(r.date.slice(5, 7)) && r.step >= SEASON_MIN_STEP);
console.log("冬（12〜2 月）の暖かい日（段 +2 以上）", winterWarm.length, "→ 選んだ交点", JSON.stringify(tally(winterWarm, (r) => r.part)), "／春の側の交点", JSON.stringify(tally(winterWarm, (r) => r.springPart ?? "なし")));
