// 月・年の概要の「欠けた日と理由」の文（12/23 渡辺さん 案 A、提案書「日ごとの観測の欠けを確かめる見張り」段5）。1 日まるごとの値だけ。
// どの日が欠けたかは、集計が実際に値を使った日（MonthStats.usedDays）の残りから決める：上の数と、言う日数が食い違わない。
// 理由の分け方の正本は shared/availability.ts の observedGap。行の無い日と、気象庁の表がまだ来ていない日（速報・予報の行）だけをここで足す。
import { INSUFFICIENT, OBS_GAP_FIELDS, type ObsGap, type ObsGapField, observedGap } from "../shared/availability";
import { addDays } from "../shared/dates";
import { inRevalidation } from "../shared/fixed";
import type { WeatherRow } from "../shared/types";

/** 点検の種類のうち「取れていない」は、端末では取得の失敗と、記録が見つからない日に分かれる。 */
export type GapKind = Exclude<ObsGap, "untaken"> | "failed" | "none";

/** say：文の中の言い方。note：ⓘ の説明。 */
const KIND: Record<GapKind, { say: string; note: string }> = {
  insufficient: { say: "気象庁の資料不足", note: `資料不足：${INSUFFICIENT.note}。` },
  absent: { say: "気象庁の値なし", note: "値なし：気象庁の表に、欠測か、観測していないことを示す記号（×・///）が付いています。" },
  waiting: { say: "まだ公表前", note: "公表前：気象庁の表がまだ空欄です。値が出れば入ります。" },
  unreadable: { say: "読み取れていません", note: "読み取れていない：気象庁の表の書き方を、このアプリが読めませんでした。値が無いとは限りません。" },
  unexplained: { say: "理由が分かっていません", note: "理由が分かっていない：値が無いか、使えませんでした。気象庁の表にも、わけは書かれていません。" },
  failed: { say: "取れませんでした", note: "取れなかった：通信などで、記録を受け取れませんでした。開き直すと取り直します。" },
  none: { say: "記録が見つかりません", note: "見つからない：この日の記録がありません。まだ出ていないのか、観測していないのかは分かりません。" },
};
export const GAP_FIELD_NAME: Record<ObsGapField, string> = { temp: "平均気温", max: "最高気温", min: "最低気温", rain: "降水量", sun: "日照時間" };
/** 文の中に並べる期間の数（残りは ⓘ に）。 */
const SHOWN = 3;

export interface GapSpan {
  /** 続いた日（1 日以上、早い順）。 */
  dates: string[];
  kind: GapKind;
}
/** 同じ日・同じ理由で欠けた項目をまとめた 1 組。 */
export interface GapGroup {
  fields: ObsGapField[];
  /** 値を使った日の数。 */
  used: number;
  spans: GapSpan[];
}

/** 使わなかった日の理由。failed は、その日の取得に失敗したか。 */
export function gapKind(row: WeatherRow | null, failed: boolean, field: ObsGapField, today: string): GapKind {
  if (!row) return failed ? "failed" : "none";
  const g = observedGap(row, field, today);
  if (g === "insufficient" || g === "absent" || g === "unreadable" || g === "waiting") return g;
  // 速報・予報の行のままの日は、気象庁の過去の表の値がまだ来ていない
  return (row.provisional || row.type === "forecast") && inRevalidation(row.date, today) ? "waiting" : "unexplained";
}

/** 項目ごとの、欠けた日と理由。欠けの無い項目は入れない。 */
export function gapGroups(days: readonly string[], rows: readonly (WeatherRow | null)[], used: Partial<Record<ObsGapField, readonly string[]>>, failed: (date: string) => boolean, today: string): GapGroup[] {
  const out: GapGroup[] = [];
  for (const field of OBS_GAP_FIELDS) {
    const ok = new Set(used[field] ?? []);
    const spans: GapSpan[] = [];
    let n = 0;
    days.forEach((d, i) => {
      if (ok.has(d)) {
        n++;
        return;
      }
      const kind = gapKind(rows[i], failed(d), field, today);
      const last = spans.at(-1);
      if (last && last.kind === kind && addDays(last.dates.at(-1)!, 1) === d) last.dates.push(d);
      else spans.push({ dates: [d], kind });
    });
    if (!spans.length) continue;
    const same = out.find((g) => JSON.stringify(g.spans) === JSON.stringify(spans));
    if (same) same.fields.push(field);
    else out.push({ fields: [field], used: n, spans });
  }
  return out;
}

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const spanText = (s: GapSpan) => (s.dates.length === 1 ? md(s.dates[0]) : `${md(s.dates[0])}〜${md(s.dates.at(-1)!)}`);
const nameOf = (g: GapGroup) => (g.fields.length === OBS_GAP_FIELDS.length ? "どの項目" : g.fields.map((f) => GAP_FIELD_NAME[f]).join("・"));
/** 続けて同じ理由の期間は、日を並べて理由を 1 回だけ言う。 */
function spansText(spans: readonly GapSpan[]): string {
  const runs: { kind: GapKind; at: string[] }[] = [];
  for (const s of spans) {
    const last = runs.at(-1);
    if (last?.kind === s.kind) last.at.push(spanText(s));
    else runs.push({ kind: s.kind, at: [spanText(s)] });
  }
  return runs.map((r) => `${r.at.join("・")} は${KIND[r.kind].say}`).join("、");
}

/** 数字のすぐ下の文：「日照時間は28日分です。11/12 は気象庁の資料不足、11/30 はまだ公表前。」 */
export const gapLine = (groups: readonly GapGroup[]): string =>
  groups
    .map((g) => {
      const rest = g.spans.slice(SHOWN).flatMap((s) => s.dates).length;
      return `${nameOf(g)}${g.fields.length === OBS_GAP_FIELDS.length ? "も" : "は"}${g.used}日分です。${spansText(g.spans.slice(0, SHOWN))}${rest > 0 ? `、ほか${rest}日` : ""}。`;
    })
    .join("");
/** ⓘ の中：文に入りきらなかった組の全部と、出ている理由の説明。 */
export function gapMore(groups: readonly GapGroup[]): string[] {
  const kinds = new Set(groups.flatMap((g) => g.spans.map((s) => s.kind)));
  return [
    ...groups.filter((g) => g.spans.length > SHOWN).map((g) => `${nameOf(g)}：${spansText(g.spans)}`),
    ...(Object.keys(KIND) as GapKind[]).filter((k) => kinds.has(k)).map((k) => KIND[k].note),
    "欠けた日は、その項目の平均・合計・日数・目立った日に入れていません。",
  ];
}
