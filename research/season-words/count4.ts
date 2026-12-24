// 朝（日の最低気温）で count3.ts と同じ数え方をする（12/19 渡辺さん「日中、朝晩に分けられるか」）。平年の最低気温の線と、段の境目の最低の表を使う。
// 最低が朝に出たかは見ていない（時間ごとの値がこの研究の資料に無い）。
// 「春のような暖かさ」と気象の季節の名前で言う案を数える（12/19 渡辺さん）。交点の日の気象の季節（seasonOf）が今日の季節と違うときだけ言う。
// 側の選び方は 冬の暖かさだけ先の側、ほかは近い方。
// 使い方：npx tsx research/season-words/count4.ts <normals.json> <daily.csv>
import { readFileSync } from "node:fs";
import { seasonNormalsOf, seasonTempClaimOf, type SeasonCandidate, thirdOf } from "../../shared/claims/seasonTemp";

import { seasonOf } from "../../shared/seasonCalendar";
import { junOf } from "../../shared/words/seasonTemp";
import { WEIGHT_LINES } from "../../shared/weight/lines";
import type { Claim } from "../../shared/claims/types";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
const SEASON_MIN_STEP = WEIGHT_LINES["season.step"].value.step;
const SEASON_MIN_DAYS = WEIGHT_LINES["season.days"].value.days;

const [nPath, dPath] = process.argv.slice(2);
const nj = JSON.parse(readFileSync(nPath!, "utf8"));
const normals = seasonNormalsOf(nj.station, nj.period ?? null, nj.days.map((d: { md: string; min: number | null }) => ({ md: d.md, max: d.min })));
const table = NORMAL_SPREAD.map((t) => ({ ...t, p: { ...t.p, max: t.p.min } }));
const rows = readFileSync(dPath!, "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
const abs = (x: number) => (x < 0 ? -x : x);
const groups = new Map<string, { n: number; near: Map<string, number>; rule: Map<string, number>; ex: string[] }>();
const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
for (const [date, , , max] of rows) {
  if (!max) continue;
  const claim = { key: { place: nj.station, item: "max", date }, value: { v: +max, kind: "fixed" }, guarantee: "observed" } as unknown as Claim;
  const c = seasonTempClaimOf(date!, claim, normals, table);
  if (c.kind !== "ok" || abs(c.step) < SEASON_MIN_STEP || c.beyond != null || c.chosen == null) continue;
  const season = seasonOf(date!).name;
  const warm = c.step > 0;
  const ahead = season === "冬" && warm;
  let pick: SeasonCandidate | null = c.chosen;
  if (ahead) pick = c.candidates.filter((x) => x.pos > 0).sort((a, b) => a.pos - b.pos)[0] ?? null;
  if (!pick || abs(pick.repDays) < SEASON_MIN_DAYS) continue;
  const key = `${season}・${warm ? "暖かい" : "寒い"}`;
  const g = groups.get(key) ?? { n: 0, near: new Map<string, number>(), rule: new Map<string, number>(), ex: [] as string[] };
  g.n++;
  const kn = { kind: "ok", part: seasonOf(c.chosen.rep).name } as const;
  const kr = { kind: "ok", part: seasonOf(pick.rep).name === season ? "同じ季節" : seasonOf(pick.rep).name } as const;
  add(g.near, kn.kind === "ok" ? kn.part : "-");
  add(g.rule, kr.kind === "ok" ? kr.part : "-");
  if (g.ex.length < 3) g.ex.push(`${date} ${c.v}℃ → ${junOf({ date: pick.rep, third: thirdOf(pick.rep) })}（${kr.kind === "ok" ? kr.part : "-"}）`);
  groups.set(key, g);
}
const s = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join("・");
for (const k of ["冬・暖かい", "冬・寒い", "春・暖かい", "春・寒い", "夏・暖かい", "夏・寒い", "秋・暖かい", "秋・寒い"]) {
  const g = groups.get(k);
  console.log(`| ${k} | ${g?.n ?? 0} | ${g ? s(g.near) : ""} | ${g ? s(g.rule) : ""} | ${g?.ex.join(" / ") ?? ""} |`);
}
