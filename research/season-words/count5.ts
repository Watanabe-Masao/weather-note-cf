// 「春のような暖かさ」を本番の判定そのもので数え直す（外部実装レビュー SW-06、12/20）：主張の picked と言葉の層の採用結果（sayOneOf）だけを使い、
// 研究の側で交点を選び直さない。今日の最高は日の主張と同じ形（今日 1 日の最高、確定の観測）で入口に渡す。
// 使い方：npx tsx research/season-words/count5.ts research/standing-normal/data/kochi_normals_1991-2020.csv research/standing-normal/data/kochi_daily_2024-12_2026-11.csv
import { readFileSync } from "node:fs";
import { seasonNormalsOf, seasonTempClaimOf } from "../../shared/claims/seasonTemp";
import type { Claim } from "../../shared/claims/types";
import { seasonOf } from "../../shared/seasonCalendar";
import { seasonWeightOf } from "../../shared/weight/seasonTemp";
import { sayOneOf } from "../../shared/words/rule";
import { SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN } from "../../shared/words/seasonTemp";

const ST = "47893";
const [nPath, dPath] = process.argv.slice(2);
const lines = (p: string) => readFileSync(p, "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
const normals = seasonNormalsOf(ST, "1991〜2020", lines(nPath!).map(([md, , max]) => ({ md: md!, max: max === "" ? null : Number(max) })));
const rows = lines(dPath!);
const claimOf = (date: string, v: number) =>
  ({ key: { place: ST, item: "max", grain: "day", side: "value", span: { from: date, to: date } }, value: { kind: "fixed", v, unit: "℃" }, marks: {}, conds: {}, guarantee: "observed", source: "" }) as unknown as Claim;

let valid = 0;
const byCase = new Map<string, { card: number; like: Map<string, number>; rules: Map<string, number> }>();
const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
for (const [date, , max] of rows) {
  if (!max) continue;
  valid++;
  const c = seasonTempClaimOf(date!, claimOf(date!, Number(max)), normals);
  if (c.kind !== "ok") continue;
  const r = sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, { ...c, weight: seasonWeightOf(c) }, { baseDate: date! });
  if (r.kind !== "accepted") continue;
  const key = `${seasonOf(date!).name}・${c.step > 0 ? "暖かい" : "寒い"}`;
  const g = byCase.get(key) ?? { card: 0, like: new Map<string, number>(), rules: new Map<string, number>() };
  g.card++;
  add(g.rules, `${r.wordId}${c.pickRule === "nearest" ? "" : `（${c.pickRule}）`}`);
  if (r.wordId === "season.max.like") add(g.like, String(r.bindings.season));
  byCase.set(key, g);
}
const s = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join("・");
let cards = 0;
let likes = 0;
console.log(`有効な日：${valid}`);
console.log("| 場合 | 札の日 | 季節名を言う日 | 主文（選び方） |\n|---|---|---|---|");
for (const k of ["冬・暖かい", "冬・寒い", "春・暖かい", "春・寒い", "夏・暖かい", "夏・寒い", "秋・暖かい", "秋・寒い"]) {
  const g = byCase.get(k);
  const n = g ? [...g.like.values()].reduce((a, b) => a + b, 0) : 0;
  cards += g?.card ?? 0;
  likes += n;
  console.log(`| ${k} | ${g?.card ?? 0} | ${g && n ? s(g.like) : "0"} | ${g ? s(g.rules) : ""} |`);
}
console.log(`札の日 合計 ${cards}、季節名を言う日 合計 ${likes}`);
