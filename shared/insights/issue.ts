// 発表と実績の結論の文（2026-11-30、提案書 14.3）：どの時点の発表が、実績とどうだったか。
//   過ぎた日：選んだ発表は当たったか／実績にいちばん近かった発表
//   今日　　：ここまでの実績と、選んだ発表
//   先の日　：予報がどう動いてきたか（最初の発表から、いちばん新しい発表まで）
//   どの日も：変わった回数（同じ種類の発表どうし）
// 材料は、発表ごとの値（shared/forecastHistoryModel.ts）と、画面の上の枠と同じ実績（府県は最高 9〜18時・最低 0〜9時、週間は1日）。
// 新しい取得はしない。比べるのは、気象庁の発表の値と気象庁の実績だけ（雨の量は別の枠「雨の量（参考）」）。
import { WORD_BOUNDS } from "../wpe/ledger";
import { P } from "./params";
import type { Insight } from "./types";
import { f1 } from "./words";

/** 1つの発表（発表あり、その日の値あり）。 */
export interface IssueSlot {
  /** 「前日17時」「7日前11時」「当日5時」。 */
  word: string;
  /** 府県か週間か（実績の範囲が違う）。 */
  kind: "VPFD51" | "VPFW50";
  max: number | null;
  min: number | null;
}

export interface IssueInput {
  /** 過ぎた日・今日・先の日。 */
  when: "past" | "today" | "ahead";
  /** この日を予報した発表（時刻の順、古い方から）。 */
  slots: IssueSlot[];
  /** 選んでいる発表（上の枠と同じ）。 */
  focus: IssueSlot | null;
  /** 選んでいる発表と同じ範囲の実績（上の枠の右と同じ値。府県：最高（9〜18時）・最低（0〜9時）、週間：日最高・日最低）。 */
  actual: { max: number | null; min: number | null } | null;
  /** 発表の種類ごとの、同じ範囲の最高の実績（いちばん近かった発表を選ぶため）。 */
  actualMaxOf: Partial<Record<IssueSlot["kind"], number | null>>;
  /** 今日：ここまでの観測（何時までで、その最高）。 */
  soFar: { upTo: number; max: number } | null;
  /** 同じ種類の発表どうしで変わった回数（shared/forecastChanges.ts dayChanges）。pairs：比べられた組の数。 */
  changes: { temp: number; rain: number; pairs: number };
}

/** 気象庁の予報の気温も、実績と同じ小数1桁（design-system 3章「20.0」、docs/data-selection.md DS-08、12/1）。 */
const fc = (v: number) => f1(v);
const d1 = (a: number, b: number) => +(+a.toFixed(1) - +b.toFixed(1)).toFixed(1);
/** 「ほぼ予報どおり」「0.9℃低かった」。d は 実績 − 予報。 */
const hit = (d: number) => (Math.abs(d) < WORD_BOUNDS.nearSame ? "ほぼ予報どおり" : `予報より${f1(Math.abs(d))}℃${d > 0 ? "高かった" : "低かった"}`);

/** 札（発表と実績のものさしの札）でも同じ線・同じ言葉で言う：差 WORD_BOUNDS.nearSame 未満は「ほぼ予報どおり」、ほかは差の大きさと向き。 */
export function hitOf(actual: number, forecast: number): { near: true } | { near: false; abs: string; dir: "高かった" | "低かった" } {
  const d = d1(actual, forecast);
  return Math.abs(d) < WORD_BOUNDS.nearSame ? { near: true } : { near: false, abs: f1(Math.abs(d)), dir: d > 0 ? "高かった" : "低かった" };
}

export function issueInsights(x: IssueInput): Insight[] {
  const out: Insight[] = [];
  const f = x.focus;
  const withMax = x.slots.filter((s): s is IssueSlot & { max: number } => s.max != null);

  // 過ぎた日：選んだ発表は当たったか（上の枠の左と右を、文で）。
  if (x.when === "past" && f && x.actual) {
    const parts: string[] = [];
    const says: string[] = [];
    const facts: Record<string, number | string> = {};
    if (f.max != null && x.actual.max != null) {
      parts.push([`最高気温${fc(f.max)}℃`, `最高気温${f1(x.actual.max)}℃`].join("|"));
      says.push(`最高気温は${hit(d1(x.actual.max, f.max))}`);
      facts.fMax = f.max;
      facts.aMax = x.actual.max;
    }
    if (f.min != null && x.actual.min != null) {
      parts.push([`最低気温${fc(f.min)}℃`, `最低気温${f1(x.actual.min)}℃`].join("|"));
      says.push(`最低気温は${hit(d1(x.actual.min, f.min))}`);
      facts.fMin = f.min;
      facts.aMin = x.actual.min;
    }
    if (parts.length) {
      const fcSide = parts.map((p) => p.split("|")[0]).join("・");
      const acSide = parts.map((p) => p.split("|")[1]).join("・");
      // 府県の実績は、予報と同じ範囲（最高（9〜18時）・最低（0〜9時））。日の最高・最低と違うことがあるので、そう書く。
      const range = f.kind === "VPFD51" ? "（9〜18時・0〜9時）" : ""; // 気象庁の範囲は時刻で書く（docs/time-bands.md 2章、11/30）
      const bothHit = says.length === 2 && says.every((t) => t.endsWith("ほぼ予報どおり"));
      const verdict = bothHit ? "最高気温も最低気温もほぼ予報どおり" : says.join("、");
      out.push({
        kind: "issue.hit", section: "day", score: P.issue.mainScore, must: true, facts,
        text: `${f.word}の発表は${fcSide}、実績${range}は${acSide}。${verdict}。`,
        // 先頭の1文は判断1つ（11/30）：当たったかだけを言う。発表の値と実績の値は、すぐ下の短い形に。
        head: `${f.word}の発表と比べて、${verdict}。`,
        rows: [
          { k: `${f.word}の発表`, v: fcSide.replace(/(気温)(\d)/g, "$1 $2") },
          { k: `実績${range}`, v: acSide.replace(/(気温)(\d)/g, "$1 $2") },
        ],
      });
    }
  }

  // 過ぎた日：実績にいちばん近かった発表（最高）。3つ以上の発表があるときだけ。同じ近さなら新しい発表。
  if (x.when === "past" && withMax.length >= P.issue.closestMin) {
    let best: { s: IssueSlot & { max: number }; a: number; d: number } | null = null;
    for (const s of withMax) {
      const a = x.actualMaxOf[s.kind];
      if (a == null) continue;
      const d = Math.abs(d1(a, s.max));
      if (!best || d <= best.d) best = { s, a, d };
    }
    if (best) out.push({ kind: "issue.closest", section: "issue", score: P.issue.closestScore, facts: { a: best.a, f: best.s.max }, text: `最高気温の実績（${f1(best.a)}℃）にいちばん近かったのは、${best.s.word}の発表（${fc(best.s.max)}℃）。`, rows: [{ k: "いちばん近かった発表", v: `${best.s.word}の発表`, d: `予報 ${fc(best.s.max)}℃／実績 ${f1(best.a)}℃` }] });
  }

  // 今日：ここまでの実績と、選んだ発表。15時を過ぎてから（それより前は、最高がまだ出ていない）。
  if (x.when === "today" && x.soFar && x.soFar.upTo >= P.issue.soFarFrom) {
    const head = `${x.soFar.upTo}時までの実績は最高気温${f1(x.soFar.max)}℃。`;
    const d = f?.max != null ? d1(x.soFar.max, f.max) : null;
    const tail = f && f.max != null && d != null ? (Math.abs(d) < WORD_BOUNDS.nearSame ? `${f.word}の発表（${fc(f.max)}℃）とほぼ同じ。` : `${f.word}の発表（${fc(f.max)}℃）より${f1(Math.abs(d))}℃${d > 0 ? "高い" : "低い"}。`) : "";
    out.push({
      kind: "issue.soFar", section: "day", score: P.issue.mainScore, must: true, facts: { upTo: x.soFar.upTo, max: x.soFar.max },
      text: head + tail,
      ...(tail && f && f.max != null ? { head: `${x.soFar.upTo}時までの最高気温は、${tail}`, rows: [{ k: `${f.word}の発表`, v: `最高気温 ${fc(f.max)}℃` }, { k: `${x.soFar.upTo}時までの実績`, v: `最高気温 ${f1(x.soFar.max)}℃` }] } : {}),
    });
  }

  // 予報がどう動いてきたか（最高）：最初の発表から、いちばん新しい発表まで。先の日は先頭に、ほかの日は「発表を通して」に。
  if (withMax.length >= P.issue.rangeMin) {
    const first = withMax[0];
    const last = withMax[withMax.length - 1];
    const lo = Math.min(...withMax.map((s) => s.max));
    const hi = Math.max(...withMax.map((s) => s.max));
    const ahead = x.when !== "past";
    const text =
      lo === hi
        ? `最高気温の予報は、${first.word}の発表から${fc(lo)}℃のまま${ahead ? "" : "だった"}。`
        : `最高気温の予報は、${first.word}の発表の${fc(first.max)}℃から${last.word}の発表の${fc(last.max)}℃まで、${fc(lo)}〜${fc(hi)}℃の間で動い${ahead ? "ている" : "た"}。`;
    out.push({ kind: "issue.range", section: x.when === "ahead" ? "day" : "issue", score: x.when === "ahead" ? P.issue.mainScore : P.issue.rangeScore, must: x.when === "ahead", facts: { lo, hi }, text, rows: [{ k: "最高気温の予報の幅", v: lo === hi ? `${fc(lo)}℃のまま` : `${fc(lo)}〜${fc(hi)}℃`, d: lo === hi ? `${first.word}の発表から` : `${first.word}の発表 ${fc(first.max)}℃ → ${last.word}の発表 ${fc(last.max)}℃` }] });
  }

  // 変わった回数（同じ種類の発表どうし）。比べる材料が無いときと、1度も変わっていないときは言わない（一覧の上の枠が言う）。
  if (x.changes.pairs > 0 && x.changes.temp + x.changes.rain > 0) {
    const t = x.changes.temp ? `気温の予報は${x.changes.temp}回` : "";
    const r = x.changes.rain ? `雨の予報は${x.changes.rain}回` : "";
    out.push({ kind: "issue.changes", section: "issue", score: P.issue.changesScore, facts: { temp: x.changes.temp, rain: x.changes.rain }, text: `同じ種類の発表どうしで比べると、${[t, r].filter(Boolean).join("、")}変わっ${x.when === "past" ? "た" : "ている"}。`, rows: [{ k: "予報が変わった回数", v: [x.changes.temp ? `気温 ${x.changes.temp}回` : "", x.changes.rain ? `雨 ${x.changes.rain}回` : ""].filter(Boolean).join("・"), d: "同じ種類の発表どうし" }] });
  }
  return out;
}
