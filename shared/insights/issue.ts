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

/**
 * 実績：1 つの数か、幅（lo〜hi。その間のどこかとしか言えない）。府県の最高（9〜18時）・最低（0〜9時）は、毎正時の値と日の値で
 * はさんだ幅（shared/forecastCompare.ts actualRange、12/20 渡辺さん「B 幅ではさんで言う」）。
 */
export type ActualValue = number | { lo: number; hi: number };
const ends = (a: ActualValue) => (typeof a === "number" ? { lo: a, hi: a } : a);
/** 「12.4」「12.4〜12.9」。 */
const av = (a: ActualValue) => (ends(a).lo === ends(a).hi ? f1(ends(a).lo) : `${f1(ends(a).lo)}〜${f1(ends(a).hi)}`);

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
  actual: { max: ActualValue | null; min: ActualValue | null } | null;
  /** 発表の種類ごとの、同じ範囲の最高の実績（いちばん近かった発表を選ぶため）。 */
  actualMaxOf: Partial<Record<IssueSlot["kind"], number | null>>;
  /** 今日：ここまでの観測（何時までで、その最高）。 */
  soFar: { upTo: number; max: number; at?: string } | null;
  /** 同じ種類の発表どうしで変わった回数（shared/forecastChanges.ts dayChanges）。pairs：比べられた組の数。 */
  changes: { temp: number; rain: number; pairs: number };
}

/** 気象庁の予報の気温も、実績と同じ小数1桁（design-system 3章「20.0」、docs/data-selection.md DS-08、12/1）。 */
const fc = (v: number) => f1(v);
const d1 = (a: number, b: number) => +(+a.toFixed(1) - +b.toFixed(1)).toFixed(1);
/**
 * 札（発表と実績のものさしの札）と結論の文は、同じ線・同じ言葉で言う：差 WORD_BOUNDS.nearSame.hit 未満は「ほぼ予報どおり」、ほかは差の大きさと向き。
 * 実績が幅のときは、幅の両端が同じ答えになるときだけ言う（near: null＝言い切れない）。差の大きさも幅で言う。
 */
export function hitOf(actual: ActualValue, forecast: number): { near: true } | { near: false; abs: string; dir: "高かった" | "低かった" } | { near: null } {
  const { lo, hi } = ends(actual);
  const ds = [d1(lo, forecast), d1(hi, forecast)];
  const side = (d: number) => (Math.abs(d) < WORD_BOUNDS.nearSame.hit ? 0 : d > 0 ? 1 : -1);
  if (side(ds[0]) !== side(ds[1])) return { near: null };
  if (side(ds[0]) === 0) return { near: true };
  const [a, b] = ds.map((d) => Math.abs(d)).sort((x, y) => x - y);
  return { near: false, abs: a === b ? f1(a) : `${f1(a)}〜${f1(b)}`, dir: ds[0] > 0 ? "高かった" : "低かった" };
}
/**
 * 結論の文の言い方。線を越えない差も数で言い、「ほぼ予報どおり」は添えるだけ（12/20 渡辺さん「数と一緒に言う」）。差がちょうど 0 だけ「予報どおり」。
 * 「予報どおり」「予報より0.4℃高かった（ほぼ予報どおり）」「予報より0.2〜0.5℃低かった（ほぼ予報どおり）」「予報との差は0.4℃以内（ほぼ予報どおり）」
 * 「予報より0.9℃低かった」「予報より1.1〜1.6℃低かった」「予報どおりか言い切れない」。
 */
const hit = (actual: ActualValue, forecast: number) => {
  const h = hitOf(actual, forecast);
  if (h.near === null) return "予報どおりか言い切れない";
  if (!h.near) return `予報より${h.abs}℃${h.dir}`;
  const { lo, hi } = ends(actual);
  const ds = [d1(lo, forecast), d1(hi, forecast)];
  if (ds[0] === 0 && ds[1] === 0) return "予報どおり";
  const [a, b] = ds.map((d) => Math.abs(d)).sort((x, y) => x - y);
  // 幅の両端で向きが違う（0 をはさむ）ときは向きを言わず、差の大きさの上の端だけ。
  if (ds[0] * ds[1] <= 0) return `予報との差は${f1(b)}℃以内（ほぼ予報どおり）`;
  return `予報より${a === b ? f1(a) : `${f1(a)}〜${f1(b)}`}℃${ds[0] > 0 ? "高かった" : "低かった"}（ほぼ予報どおり）`;
};

/** 最高がどの時間の物か（府県は 9〜18時、週間は 1 日）。違う範囲の数を、同じ名前で並べない。 */
const SPAN: Record<IssueSlot["kind"], string> = { VPFD51: "9〜18時の最高", VPFW50: "1日の最高" };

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
      parts.push([`最高気温${fc(f.max)}℃`, `最高気温${av(x.actual.max)}℃`].join("|"));
      says.push(`最高気温は${hit(x.actual.max, f.max)}`);
      facts.fMax = f.max;
      facts.aMax = ends(x.actual.max).lo;
      if (ends(x.actual.max).hi !== ends(x.actual.max).lo) facts.aMaxHi = ends(x.actual.max).hi;
    }
    if (f.min != null && x.actual.min != null) {
      parts.push([`最低気温${fc(f.min)}℃`, `最低気温${av(x.actual.min)}℃`].join("|"));
      says.push(`最低気温は${hit(x.actual.min, f.min)}`);
      facts.fMin = f.min;
      facts.aMin = ends(x.actual.min).lo;
      if (ends(x.actual.min).hi !== ends(x.actual.min).lo) facts.aMinHi = ends(x.actual.min).hi;
    }
    if (parts.length) {
      const fcSide = parts.map((p) => p.split("|")[0]).join("・");
      const acSide = parts.map((p) => p.split("|")[1]).join("・");
      // 府県の実績は、予報と同じ範囲（最高（9〜18時）・最低（0〜9時））。日の最高・最低と違うことがあるので、そう書く。
      const range = f.kind === "VPFD51" ? "（9〜18時・0〜9時）" : ""; // 気象庁の範囲は時刻で書く（docs/time-bands.md 2章、11/30）
      // 2 つとも差 0 のときだけまとめて言う（ほぼ予報どおりは数を言うのでまとめない）。
      const bothHit = says.length === 2 && says.every((t) => t.endsWith("は予報どおり"));
      const verdict = bothHit ? "最高気温も最低気温も予報どおり" : says.join("、");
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
    if (best) out.push({ kind: "issue.closest", section: "issue", score: P.issue.closestScore, facts: { a: best.a, f: best.s.max }, text: `${SPAN[best.s.kind]}気温の実績（${f1(best.a)}℃）にいちばん近かったのは、${best.s.word}の発表（${fc(best.s.max)}℃）。`, rows: [{ k: "いちばん近かった発表", v: `${best.s.word}の発表`, d: `予報 ${fc(best.s.max)}℃／${SPAN[best.s.kind]} ${f1(best.a)}℃` }] });
  }

  // 今日：ここまでの実績と、選んだ発表。15時を過ぎてから（それより前は、最高がまだ出ていない）。
  if (x.when === "today" && x.soFar && x.soFar.upTo >= P.issue.soFarFrom) {
    const until = x.soFar.at ?? `${x.soFar.upTo}時`;
    const head = `${until}までの実績は最高気温${f1(x.soFar.max)}℃。`;
    const d = f?.max != null ? d1(x.soFar.max, f.max) : null;
    const tail = f && f.max != null && d != null ? (d === 0 ? `${f.word}の発表（${fc(f.max)}℃）と同じ。` : `${f.word}の発表（${fc(f.max)}℃）より${f1(Math.abs(d))}℃${d > 0 ? "高い" : "低い"}${Math.abs(d) < WORD_BOUNDS.nearSame.hit ? "（ほぼ同じ）" : ""}。`) : "";
    out.push({
      kind: "issue.soFar", section: "day", score: P.issue.mainScore, must: true, facts: { upTo: x.soFar.upTo, max: x.soFar.max },
      text: head + tail,
      ...(tail && f && f.max != null ? { head: `${until}までの最高気温は、${tail}`, rows: [{ k: `${f.word}の発表`, v: `最高気温 ${fc(f.max)}℃` }, { k: `${until}までの実績`, v: `最高気温 ${f1(x.soFar.max)}℃` }] } : {}),
    });
  }

  // 予報がどう動いてきたか（最高）：最初の発表から、いちばん新しい発表まで。先の日は先頭に、ほかの日は「発表を通して」に。
  // 最高は、同じ時間の範囲の発表どうしだけで言う（週間は 1 日、府県は 9〜18時。12/29 渡辺さん）。先の日の文は、いちばん新しい発表と同じ範囲で言い、
  // もう片方の範囲があれば、その幅を文の下に小さく添える。ほかの日は、範囲ごとに 1 行ずつ。
  if (withMax.length >= P.issue.rangeMin) {
    const spanOf = (kind: IssueSlot["kind"]) => {
      const of = withMax.filter((s) => s.kind === kind);
      if (!of.length) return null;
      const lo = Math.min(...of.map((s) => s.max));
      const hi = Math.max(...of.map((s) => s.max));
      return { name: SPAN[kind], first: of[0], last: of[of.length - 1], lo, hi, one: of.length === 1, still: lo === hi };
    };
    type Span = NonNullable<ReturnType<typeof spanOf>>;
    const ahead = x.when !== "past";
    const textOf = (r: Span) => {
      const name = `${r.name}気温の予報は、${r.first.word}の発表`;
      if (r.one) return `${name}で${fc(r.lo)}℃。`;
      if (r.still) return `${name}から${fc(r.lo)}℃のまま${ahead ? "" : "だった"}。`;
      return `${name}の${fc(r.first.max)}℃から${r.last.word}の発表の${fc(r.last.max)}℃まで、${fc(r.lo)}〜${fc(r.hi)}℃の間で動い${ahead ? "ている" : "た"}。`;
    };
    const rowOf = (r: Span) => ({
      k: `予報の幅（${r.name}）`,
      v: r.one ? `${fc(r.lo)}℃` : r.still ? `${fc(r.lo)}℃のまま` : `${fc(r.lo)}〜${fc(r.hi)}℃`,
      d: r.one ? `${r.first.word}の発表` : r.still ? `${r.first.word}の発表から` : `${r.first.word}の発表 ${fc(r.first.max)}℃ → ${r.last.word}の発表 ${fc(r.last.max)}℃`,
    });
    const newest = withMax[withMax.length - 1].kind;
    const main = spanOf(newest)!;
    const other = spanOf(newest === "VPFD51" ? "VPFW50" : "VPFD51");
    const text = textOf(main);
    const facts = { lo: main.lo, hi: main.hi };
    if (x.when === "ahead") out.push({ kind: "issue.range", section: "day", score: P.issue.mainScore, must: true, facts, text, ...(other ? { head: text, rows: [rowOf(other)] } : {}) });
    else out.push({ kind: "issue.range", section: "issue", score: P.issue.rangeScore, must: false, facts, text, rows: [spanOf("VPFW50"), spanOf("VPFD51")].filter((r) => r != null).map(rowOf) });
  }

  // 変わった回数（同じ種類の発表どうし）。比べる材料が無いときと、1度も変わっていないときは言わない（一覧の上の枠が言う）。
  if (x.changes.pairs > 0 && x.changes.temp + x.changes.rain > 0) {
    const t = x.changes.temp ? `気温の予報は${x.changes.temp}回` : "";
    const r = x.changes.rain ? `雨の予報は${x.changes.rain}回` : "";
    out.push({ kind: "issue.changes", section: "issue", score: P.issue.changesScore, facts: { temp: x.changes.temp, rain: x.changes.rain }, text: `同じ種類の発表どうしで比べると、${[t, r].filter(Boolean).join("、")}変わっ${x.when === "past" ? "た" : "ている"}。`, rows: [{ k: "予報が変わった回数", v: [x.changes.temp ? `気温 ${x.changes.temp}回` : "", x.changes.rain ? `雨 ${x.changes.rain}回` : ""].filter(Boolean).join("・"), d: "同じ種類の発表どうし" }] });
  }
  return out;
}
