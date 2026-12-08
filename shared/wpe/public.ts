// 解析の公開の入口（WPE M3a、12/7）：利用者に結果を出す経路は、ここだけを呼ぶ。資産ごとの関数を1つずつ置く（汎用の実行の仕組みは作らない）。
// どれも、入口（gate.ts の checkUse：用途は入力から・公開の承認・段・状態・依存・確かめた範囲・構成資産の値）を通してから走らせ、
// 断ったら結果を返さない（気象の答えにしない）。由来は本番の日々のデータとして付ける（traceable。再現の証拠は作らない）。
import { checkUse, dataUseOf, type UseAnswer, type UseRequest } from "./gate";
import type { FetchState, Traced } from "./provenance";
import { RAIN_COOL, rainCoolComponentParams, type RainCoolResult, runRainCoolTraced } from "./rainCool";
import type { WeatherRow } from "../types";
import { type HourDay, seriesOfHours } from "./series";
import type { Series } from "./types";

export const RAIN_COOL_NAME = `${RAIN_COOL.id}@${RAIN_COOL.version}`;

/**
 * 降水と気温の下がりの重なり（recipe.rainCool@1）を、公開の経路で走らせる。パラメータは登録の値だけ（画面からは変えない）。
 * rain：対象の期間の時別の降水量。temp：対象の期間の 2 時間前からの時別の気温（seriesOfHours で、実際の行から作ったもの）。
 */
export function rainCoolPublic(
  rain: Series,
  temp: Series,
  target: { from: string; to: string },
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
  fetched: { rain?: FetchState[]; temp?: FetchState[] } = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult> } {
  const params = { rainAt: RAIN_COOL.params.rainAt.value, lag: RAIN_COOL.params.lag.value };
  const answer = checkUse(RAIN_COOL_NAME, { ...req, channel: "public", inputs: [rain, temp], params, componentParams: rainCoolComponentParams() });
  if (!answer.ok) return { answer };
  return { answer, traced: runRainCoolTraced(rain, temp, target, { kind: "production" }, {}, fetched) };
}

/** 1日の時別の値（画面の store の getHours）。fetchedAt は取得の時刻（ms）、fixed はその日の値が確定しているか。 */
export interface DayHours {
  rows: readonly WeatherRow[];
  fetchedAt?: number;
  fixed: boolean;
}

const nextDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const jst = (ms: number | undefined) => (typeof ms === "number" && Number.isFinite(ms) ? new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16) : undefined);

/**
 * その日（確定した過去の観測）の、降水と気温の下がりの重なり。画面は時別の行を渡すだけで、系列は実際の行から作る（seriesOfHours）。
 * 前の日は、2時間の下がりを求めるために借りる（前の日の 22時〜）。
 * 取得の時刻（M3a 第1回実装審査 R02）：それぞれの日の値を、その日の取得の時刻で確かめる（取得より後の観測の点は断る）。
 *   両方がそろった時刻（遅い方）を、組み合わせの基準の時刻にする。早い方を共通にすると、前の日だけ先に取っていたとき正しい値まで断ってしまう。
 * 前の日が確定していなければ（R03）、前の日の値は使わず「まだ」にする（その値に頼る組は判定できない）。その日は確定していなければ断る。
 * 取得の時刻が分からない値は、取得の時点で有ったと確かめられないので、その日なら断り、前の日なら確定していないときと同じく使わない
 *   （画面の store は、取得した値には取得の時刻を付ける。付いていない値を、実行の時刻で確かめたことにしない）。
 */
export function rainCoolOfDay(
  where: string,
  date: string,
  hours: { prev: DayHours; day: DayHours },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult>; fetchedAt?: string } {
  const prevDate = nextDay(date, -1);
  const target = { from: `${date}T00:00`, to: `${nextDay(date, 1)}T00:00` };
  const refuse = (why: string): { answer: UseAnswer } => ({ answer: { ok: false, asset: RAIN_COOL_NAME, refused: "data-use", why } });
  if (!hours.day.fixed) return refuse(`${date} の値が確定していない`);
  // 取得の時刻が分からない値は、取得の時点で有ったと確かめられない（第1回実装審査の対応確認 2 章）：その日なら断る、前の日なら使わない（判定できない）
  const dayAt = jst(hours.day.fetchedAt);
  if (!dayAt) return refuse(`${date} の値の取得の時刻が分からない`);
  const prevAt = hours.prev.fixed ? jst(hours.prev.fetchedAt) : undefined;
  // それぞれの日を、その日の取得の時刻で確かめる
  const parts: { label: string; days: HourDay[]; frame: { from: string; to: string }; fetchedAt: string }[] = [{ label: date, days: [{ date, rows: hours.day.rows }], frame: target, fetchedAt: dayAt }];
  if (prevAt) parts.push({ label: prevDate, days: [{ date: prevDate, rows: hours.prev.rows }], frame: { from: `${prevDate}T22:00`, to: target.from }, fetchedAt: prevAt });
  for (const p of parts)
    for (const v of ["hour.rain", "hour.temp"]) {
      const s = seriesOfHours(v, p.days, p.frame, { where, fetchedAt: p.fetchedAt });
      const u = req.now ? dataUseOf([s], undefined, req.now) : dataUseOf([s]);
      if (!("use" in u) || u.use !== "past-observed") return refuse(`${p.label} の値：${"why" in u ? u.why : `用途が ${u.use}`}`);
    }
  // 両方がそろった時刻（遅い方）を、組み合わせの基準にする
  const fetchedAt = parts.map((p) => p.fetchedAt).sort().at(-1)!;
  const days: HourDay[] = [
    { date: prevDate, rows: hours.prev.rows },
    { date, rows: hours.day.rows },
  ];
  const opts = { where, fetchedAt, ...(prevAt ? {} : { pending: [prevDate] }) };
  const rain = seriesOfHours("hour.rain", days, target, opts);
  const temp = seriesOfHours("hour.temp", days, { from: `${prevDate}T22:00`, to: target.to }, opts);
  return { ...rainCoolPublic(rain, temp, target, { dataUse: "past-observed", claimUse: "fact", fetchedAt, ...req }), fetchedAt };
}
