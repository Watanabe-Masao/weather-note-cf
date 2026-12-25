// 予報がこの先動きそうかを、毎日 1 回判定して残し、あとで答え合わせをする（12/25 渡辺さん「案のとおり始める」）。画面には出さない。
// ここは材料（moveRecord.ts）を判定（shared/claims/forecastMove.ts）へ渡し、答えを表に残すだけ。線も文も持たない。
//
// いつ：日本時間の 2 時を過ぎた最初の起動で、前の日 D に出た発表の分を。その回が抜けても、同じ日のうちの次の起動で残す（「外れやすい型」と同じ時間帯）。
// 判定：D の 5 日先・3 日先の、最高・最低。材料が欠けて決められない日も、わけつきで残す（決められた日だけを数えないため）。
// 答え合わせ：対象日の前の日に出た発表がそろったら、そこまでに 2℃ 以上動いたか。前の日の発表が取れていなければ、6 日待って、それでも無ければ空のまま。
import { biasOf, MOVE_LEADS, MOVE_MODELS, type MoveItem, type MoveModel, moveLookOf, moveOutcomeOf, rangeOfHours } from "../../../shared/claims/forecastMove";
import { MOVE_GROUNDS } from "../../../shared/claims/moveGrounds";
import { addDays, jstHour, jstToday } from "../../../shared/dates";
import type { LeadLookup } from "../../../shared/forecastTypes";
import type { Db } from "../accounts/types";
import { closeMoves, issuedLookup, keepMoves, modelHours, type MoveRow, moveRecorded, observedLookup, openMoves } from "../moveRecord";

const FROM_HOUR = 2;
/** 前の日の発表を待つ日数（材料の rowsFor が読むのは、D の 6 日前からの発表）。 */
const CHECK_DAYS = 6;
const BIAS_DAYS = MOVE_GROUNDS["move.clue.models"].value.biasDays;
const ITEMS: readonly MoveItem[] = ["max", "min"];
/** 判定に使う線の版だけ（同じ台帳の「ふだんの動き」は、判定に使わない）。 */
const VERSIONS = Object.fromEntries(Object.entries(MOVE_GROUNDS).filter(([id]) => id.startsWith("move.clue.")).map(([id, g]) => [id, g.version]));

async function judge(db: Db, issued: string, fc: LeadLookup): Promise<MoveRow[]> {
  const first = addDays(issued, -BIAS_DAYS);
  const hours = await modelHours(db, issued, first, MOVE_LEADS);
  const observed = await observedLookup(db, first, addDays(issued, -1));
  const past = Array.from({ length: BIAS_DAYS }, (_, i) => addDays(issued, -1 - i));
  return MOVE_LEADS.flatMap((lead) =>
    ITEMS.map((item): MoveRow => {
      const target = addDays(issued, lead);
      const dayValue = (m: MoveModel, day: string) => rangeOfHours(hours(m, day, lead))?.[item] ?? null;
      const errors = (m: MoveModel) =>
        past.map((day) => {
          const [f, o] = [dayValue(m, day), observed(day, item)];
          return f == null || o == null ? null : f - o;
        });
      const now = fc(target, lead);
      const facts = {
        issue: now?.[item] ?? null,
        before: fc(target, lead + 1)?.[item] ?? null,
        pop: now?.pop ?? null,
        models: Object.fromEntries(MOVE_MODELS.map((m) => [m, { value: dayValue(m, target), bias: biasOf(errors(m)) }])),
      };
      const look = moveLookOf({ item, lead, ...facts });
      return {
        target,
        lead,
        item,
        status: look.status,
        level: look.status === "ok" ? look.level : null,
        missing: look.status === "unknown" ? look.missing : null,
        clues: look.status === "ok" ? look.clues : null,
        facts,
        grounds: VERSIONS,
      };
    }),
  );
}

async function check(db: Db, issued: string, fc: LeadLookup, now: number): Promise<number> {
  const open = await openMoves(db, addDays(issued, 1 - CHECK_DAYS), addDays(issued, 1));
  const closed = open.flatMap((r) => {
    const dayBefore = fc(r.target, 1)?.[r.item] ?? null;
    const out = moveOutcomeOf(r.issue, dayBefore);
    return out && dayBefore != null ? [{ ...r, dayBefore, by: out.by, moved: out.moved }] : [];
  });
  await closeMoves(db, closed, now);
  return closed.length;
}

/** 定時処理から：まだ残していなければ、前の日の分の判定と答え合わせ。 */
export async function runForecastMoves(db: Db, now: number): Promise<{ issued: string; judged: number; checked: number } | null> {
  const issued = addDays(jstToday(now), -1);
  if (jstHour(now) < FROM_HOUR || (await moveRecorded(db, issued))) return null;
  const fc = await issuedLookup(db, issued);
  // 答え合わせが先：判定が残ると、その日はもう動かない。途中で止まれば、次の起動で両方やり直す。
  const checked = await check(db, issued, fc, now);
  const rows = await judge(db, issued, fc);
  await keepMoves(db, issued, rows, now);
  return { issued, judged: rows.length, checked };
}
