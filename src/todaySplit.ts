// 今日の「ここまで（観測）／このあと（予報）」の値の分け方（画面は src/ui/TodaySplit.tsx）。
// 「このあと」は残りの時間の予報の値で言い、日の予報の値（表の最高・最低）は入れない（12/16 外部の点検 B02、渡辺さん「する」。
// 前は日の値にそろえていた：2026-11-24 渡辺さん「揃えてください」、withDay）。日の値は表の欄だけ。テストから読めるように .ts に分けた。
import { formatNumber } from "../shared/numbers";
import { type NextLow, nextMorningWord } from "./nextMorning";
import type { WeatherRow } from "../shared/types";
import { meets, TH } from "../shared/weatherThresholds";

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface Part {
  from: number;
  to: number;
  hours: number[];
  max: { v: number; n: number } | null;
  min: { v: number; n: number } | null;
  rain: number | null;
  /** 雨の値がそろった時刻（1〜24）。「このあと 0.5mm 以上の雨の予報はありません」は、このあとの時刻が全部そろったときだけ（12/12 渡辺さん、言い方は 12/13 J3）。 */
  rainHours?: number[];
  /** 気温の値がある時刻（1〜24）。「このあと」の気温の幅が、予報のある時間の分だけかを言うため（12/16 B02）。 */
  tempHours?: number[];
  wind: { v: number; n: number } | null;
}

function part(rows: WeatherRow[]): Part | null {
  if (!rows.length) return null;
  let max: Part["max"] = null;
  let min: Part["min"] = null;
  let rain: number | null = null;
  let wind: Part["wind"] = null;
  const rainHours: number[] = [];
  const tempHours: number[] = [];
  for (const r of rows) {
    const t = num(r.temp);
    if (t != null) tempHours.push(r.n);
    if (t != null && (!max || t > max.v)) max = { v: t, n: r.n };
    if (t != null && (!min || t < min.v)) min = { v: t, n: r.n };
    const p = num(r.rain);
    if (p != null) {
      rain = (rain ?? 0) + p;
      rainHours.push(r.n);
    }
    const w = num(r.wind);
    if (w != null && (!wind || w > wind.v)) wind = { v: w, n: r.n };
  }
  return { from: rows[0].n - 1, to: rows[rows.length - 1].n, hours: rows.map((r) => r.n), max, min, rain, rainHours, tempHours, wind };
}

/**
 * 今日を「ここまで（観測）／このあと（予報）」に分ける。Null unless the day has both observed and forecast hours.
 * hourNow（今の時、0〜23、日本時間）を渡すと、「このあと」は時計で決める：n が hourNow より後の予報の時間だけ（今の時台を含む）。
 * 過ぎた時間の予報（観測がまだ届いていない時間・観測が抜けた時間）は「このあと」に入れない（12/16 外部の点検 B03・B04、段3 中の決まり①）。
 * 最後の観測を時計の代わりにしない。まとめの雨の行（daySummaryLines.ts todayRainLine）も同じ hourNow で「このあと」を決めている。
 */
export function splitToday(rows: WeatherRow[] | null, hourNow?: number) {
  if (!rows?.length) return null;
  const sorted = [...rows].sort((a, b) => a.n - b.n);
  const obs = part(sorted.filter((r) => r.type !== "forecast"));
  const fc = part(sorted.filter((r) => r.type === "forecast" && (hourNow == null || r.n > hourNow)));
  if (!obs || !fc) return null;
  const pick = (a: Part["max"], b: Part["max"], hi: boolean) => (!a ? b : !b ? a : (hi ? a.v >= b.v : a.v <= b.v) ? a : b);
  return { rows: sorted, obs, fc, now: hourNow ?? null, max: pick(obs.max, fc.max, true), min: pick(obs.min, fc.min, false) };
}

/** 「このあと」の最初の時刻（n）：時計が渡されていれば今の時の次、無ければ観測の最後の次。 */
const restStart = (s: { obs: Part; now?: number | null }) => Math.max(s.obs.hours.length ? s.obs.hours[s.obs.hours.length - 1] : 0, s.now ?? 0) + 1;

/**
 * 今日の「このあと」の気温（今日の差の添え書き src/ui/chartDiff.ts todayLead に渡す。12/16 23:42 実機、渡辺さん「過ぎたこととこれからの事を
 * 分けて言う」）。分け方は splitToday と同じ（今の時より後の予報の時間、B02）。from〜to は「このあと（from〜to時）」の時刻。
 * complete は、このあとの時間がどれも予報の気温を持ち、観測待ちの時間（最後の観測の次〜今の時）も無いとき。
 */
export type RestTemp = { from: number; to: number; min: number | null; max: number | null; complete: boolean };
export function restTempOf(rows: WeatherRow[] | null, hourNow: number): RestTemp | null {
  if (!rows?.length) return null;
  // 最後に気温を観測した時刻（時刻の並びで、気温の値の集計ではない）
  let last = 0;
  for (const r of rows) if (r.type !== "forecast" && num(r.temp) != null && r.n > last) last = r.n;
  const start = Math.max(last, hourNow) + 1;
  const fc = new Map(rows.filter((r) => r.type === "forecast" && r.n > hourNow).map((r) => [r.n, num(r.temp)]));
  let min: number | null = null;
  let max: number | null = null;
  let complete = last >= hourNow;
  for (let n = start; n <= 24; n++) {
    const t = fc.get(n);
    if (t == null) complete = false;
    else {
      if (min == null || t < min) min = t;
      if (max == null || t > max) max = t;
    }
  }
  return { from: start - 1, to: 24, min, max, complete };
}

/** 出す値：n はその時刻（日の行の値に置きかえたときは null：気象庁の日の値には時刻が無い）。 */
export type Fig = { v: number; n: number | null };
/** 出す区切り：最高・最低は Fig。 */
export type Shown = Omit<Part, "max" | "min"> & { max: Fig | null; min: Fig | null };
export type Split = NonNullable<ReturnType<typeof splitToday>>;

export const t1 = (v: number | null | undefined) => (v == null ? "—" : formatNumber(v, 1));
/** 時間の値も日の行の値も小数1桁（表と同じ書き方。11/29 から気象庁の日の値も「20.0」）。 */
export const fig = (m: { v: number; n: number | null }) => formatNumber(m.v, 1);

/** 出す形にする（このあとの最高・最低は、残りの時間の予報の値のまま。日の値は入れない。12/16 B02）。 */
export function shownOf(s: Split): Omit<Split, "fc"> & { fc: Shown } {
  return { ...s, fc: { ...s.fc } };
}

/** 「ここまで／このあと」で出す仲間（帯の仲間：気温は最高・最低、雨・風は降水・風）。 */
export type SplitGroup = "temp" | "rainwind";

/**
 * One line about the rest of the day, for the chosen group: 気温 — has the high already been, and how cold
 * tomorrow morning gets (nextMin: tomorrow's low as the table writes it; 2026-11-24 渡辺さん C — the night's
 * low comes at dawn, and the table already has it); 雨・風 — will it get wetter.
 */
/** このあと（観測の最後の時刻の次〜24 時）の時刻が、どれも雨の予報の値を持っているか。途中の空欄・抜けた時刻があれば false。 */
export function rainAllKnown(obs: Part, fc: Shown, now: number | null = null): boolean {
  const known = new Set(fc.rainHours ?? []);
  const start = restStart({ obs, now });
  if (start > 24) return false;
  for (let n = start; n <= 24; n++) if (!known.has(n)) return false;
  return true;
}

/**
 * 区切りの中で、雨の値がそろった時間の数と、あるはずの時間の数（12/13 試験の在り方の外の審査 T1-01）。
 * あるはずの時間は、ここまで（観測）なら 1 時〜観測の最後、このあと（予報）なら観測の最後の次〜24 時。
 * 行があって値が欠けた時間も、行そのものが抜けた時間も、そろっていない時間に数える。
 */
export function rainCoverage(s: { obs: Part; fc: Part | Shown; now?: number | null }, kind: "obs" | "fc"): { known: number; expected: number } {
  const last = s.obs.hours.length ? s.obs.hours[s.obs.hours.length - 1] : 0;
  const [first, end] = kind === "obs" ? [1, last] : [restStart(s), 24];
  const have = new Set((kind === "obs" ? s.obs : s.fc).rainHours ?? []);
  let known = 0;
  for (let n = first; n <= end; n++) if (have.has(n)) known++;
  return { known, expected: Math.max(0, end - first + 1) };
}

/** 雨の合計に添える言葉：そろっていなければ「（N時間分）」（1 日のまとめの雨の行と同じ書き方）。そろっていれば空。 */
export function rainPartNote(s: { obs: Part; fc: Part | Shown; now?: number | null }, kind: "obs" | "fc"): string {
  const c = rainCoverage(s, kind);
  return c.known < c.expected ? `（${c.known}時間分）` : "";
}

export function restWord(s: { obs: Part; fc: Shown; now?: number | null }, group: SplitGroup = "temp", nextMin: NextLow | null = null, nowTemp: number | null = null): string {
  const out: string[] = [];
  if (group === "temp") {
    // ここまでの観測と、このあとの予報を分けて言う（12/16 外部の点検 B02）。日の予報の最高を「このあと」に入れない。
    // 「もう過ぎました」は言わない（観測と時間ごとの予報だけでは、このあとにもっと上がらないとは言い切れない）。主語は決定①の「今日ここまで」。
    if (s.obs.max) out.push(`今日ここまでの最高は${s.obs.max.n}時の ${formatNumber(s.obs.max.v, 1)}℃`);
    if (s.fc.max && s.fc.min) {
      const range = s.fc.max.v === s.fc.min.v ? `${fig(s.fc.max)}℃` : `${fig(s.fc.min)}〜${fig(s.fc.max)}℃`;
      // 予報の気温が欠けた時刻があれば、幅は予報のある時間の分だと言う（そろった幅に見せない）。
      const expected = s.fc.to - restStart(s) + 1;
      const known = s.fc.tempHours?.length ?? expected;
      out.push(`このあと（${s.fc.from}〜${s.fc.to}時）は ${range} の見込み${known < expected ? `（予報のある ${known} 時間分）` : ""}`);
    }
    // 明日の朝：今の観測が明日の最低より高いときだけ「下がりそう」（まとめの気温の行と同じ決め方、src/nextMorning.ts。12/16 実機）。
    if (nextMin != null) out.push(nextMorningWord(nowTemp, nextMin, "まで下がりそう"));
  } else {
    // 1 時間の雨の判定は shared/weatherThresholds.ts の正本（P4a、移すだけ）。
    // このあとの時刻が欠けていれば、合計は分かっている時間の分なので「少なくとも」（今日のまとめの雨の行と同じ、12/13 渡辺さん J5・J6。T1-01 の同じ型）。
    if (meets(TH.hourRainLikely, s.fc.rain ?? 0))
      out.push(`このあと雨 ${rainAllKnown(s.obs, s.fc, s.now ?? null) ? "" : "少なくとも "}${formatNumber(s.fc.rain ?? 0, 1)}mm の予報`);
    // このあとの雨の予報が 1 時間でも欠けている・時刻が抜けているときは「ありません」と言わない（否定の文はそろったときだけ、P10b・12/12 渡辺さん）。
    // このあとの合計は 0.5mm に届かない（0.4mm でもありうる）ので、過ぎた日（D10）とそろえて「0.5mm 以上の」と言う（12/13 完了審査 F-04、渡辺さん J3）。
    else if (rainAllKnown(s.obs, s.fc, s.now ?? null) && meets(TH.hourRainLikely, s.obs.rain ?? 0)) out.push("このあと 0.5mm 以上の雨の予報はありません");
  }
  return out.join("。") + (out.length ? "。" : "");
}

