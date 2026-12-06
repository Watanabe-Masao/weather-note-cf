// 雨の量の予報と実績（参考）（2026-11-29）：発表と実績のページで、選んだ発表・時点までに受け取った予報と実績を比べる。
// 元は #569・#575 の「前日14時の予報と実績」。時点を選べる形にした（前日14時は選べる時点の 1 つ）。
//   - 予報：選んだ時点までにアプリが受け取った予報（worker/src/skyHistory.ts skyAsOfDay、雨の量は気象庁の予報に無いので Open-Meteo）。
//   - 実績：気象庁の1時間ごとの観測（確定 → 暫定 → 速報、src/sourceTag.ts の札）。
//   - 計算は「実績 − 予報」。当日の途中は、観測がそろった時刻までで両方を集計する。
//   - 桁は小数1桁にそろえる（アメダスは 0.5 mm 刻み。整数に丸めると小雨が消える。11/29 渡辺さん「1はそれで」）。
//     差は、表の桁に丸めた値どうしの差。
//   - 時間帯は時刻で書く（6時間ごと、降水確率と同じ区切り。朝・日中…は一日全部を覆わないので使わない、11/29）。
//   - 午前・午後は 0〜12時と 12〜24時のどちらに多く降ったか（11/29）。
// ここは計算と文だけ（画面は src/ui/RainAsOfCard.tsx）。

import { formatNumber } from "./numbers";

/** 1時間の値（n は JMA の時の書き方：n 時までの1時間、1〜24）。予報・実績とも、無ければ null。 */
export interface RainHour {
  n: number;
  value: number | null;
}

export interface RainBand {
  /** 0・6・12・18 時から。 */
  from: number;
  /** ここまで（当日の途中は、観測がそろった時刻で切る）。 */
  to: number;
  fc: number | null;
  ac: number | null;
  diff: number | null;
  /** 当日で、まだ観測の無い時間帯。 */
  pending?: boolean;
  /** 時点より前の時間帯（その時点では、もう過ぎていた時間。比べない）。 */
  before?: boolean;
}

export type RainAsOfState =
  /** 一日（または観測がそろった時刻まで）を比べられた。 */
  | "ok"
  /** 前日14時までに受け取った予報が、比べる時間の一部でも無い。 */
  | "noForecast"
  /** 実績が一部そろっていない（欠測・まだ載っていない）。 */
  | "actualMissing"
  /** 当日で、まだ1時間も観測がそろっていない。 */
  | "notYet";

export interface RainAsOf {
  state: RainAsOfState;
  /** 比べた時刻（24 なら一日）。 */
  upTo: number;
  /** 比べ始めの時刻（0 なら一日の始めから。時点が当日なら、その時刻から）。 */
  from: number;
  fc: number | null;
  ac: number | null;
  diff: number | null;
  bands: RainBand[];
  sentence: string;
}

/** 小数1桁に丸める（0.05 の誤差で 0.1 にならないよう、10 倍して丸める）。 */
const r1 = (v: number) => Math.round(v * 10 + 1e-9) / 10;
export const mm = (v: number) => `${formatNumber(v, 1)}mm`;

const sum = (hours: Map<number, number | null>, from: number, to: number): number | null => {
  let s = 0;
  for (let n = from + 1; n <= to; n++) {
    const v = hours.get(n);
    if (v == null) return null;
    s += v;
  }
  return r1(s);
};

const BANDS = [0, 6, 12, 18];

/**
 * 予報（24時間分、無い時間は null）と実績（そろっている時間だけ。欠測は null）から。
 * when：時点の言葉（「前日 14時」「11/27 5時の発表の時点」）。時点は 1 つに固定しない（11/29 渡辺さん）。
 * fromHour：時点が当日のとき、その時刻（それより前の時間は、その時点ではもう過ぎていたので比べない。気象庁の表の斜線と同じ考え）。
 * today：当日か（当日は、比べ始めの次の時刻からつながってそろっている時刻までで比べる。過ぎた日は 24 時まで）。
 */
export function rainAsOf(forecast: RainHour[], actual: RainHour[], today: boolean, when = "前日14時", fromHour = 0): RainAsOf {
  const fcH = new Map(forecast.map((h) => [h.n, h.value]));
  const acH = new Map(actual.map((h) => [h.n, h.value]));
  const f0 = Math.min(24, Math.max(0, fromHour));
  // 観測がそろった時刻：比べ始め（時点が当日ならその時刻、そうでなければ 0）の次の時刻から、つながって行がある所まで
  // （欠測の時も行はある＝「そろった」の中の欠測）。比べない時間（時点より前）の行が無くても止めない（A4）。
  // 比べる範囲の中で行が無い時刻は、そこで止まる（飛ばして先を数えない）。
  let upTo = today ? f0 : 0;
  while (upTo < 24 && acH.has(upTo + 1)) upTo++;
  if (!today && upTo < 24) upTo = 24; // 過ぎた日は一日で比べる（足りない時間は欠測として扱う）
  const fc = upTo > f0 ? sum(fcH, f0, upTo) : null;
  const ac = upTo > f0 ? sum(acH, f0, upTo) : null;
  const diff = fc != null && ac != null ? r1(ac - fc) : null;
  const bands: RainBand[] = BANDS.map((b0) => {
    // 時点より前に終わった時間帯は比べない。時点をまたぐ時間帯は、時点から。
    if (b0 + 6 <= f0) return { from: b0, to: b0 + 6, fc: null, ac: null, diff: null, before: true };
    const from = Math.max(b0, f0);
    // 当日：そろった時刻で切る。まだの時間帯は予報だけ（実績・差は無し、pending）。
    if (today && upTo <= from) return { from, to: b0 + 6, fc: sum(fcH, from, b0 + 6), ac: null, diff: null, pending: true };
    const to = today ? Math.min(b0 + 6, upTo) : b0 + 6;
    const f = sum(fcH, from, to);
    const a = sum(acH, from, to);
    return { from, to, fc: f, ac: a, diff: f != null && a != null ? r1(a - f) : null };
  });

  const base = { upTo, from: f0, fc, ac, diff, bands };
  // 時点が当日のとき：どこからの雨量かを添える（「（17時から）」）。
  const span = f0 > 0 ? `（${f0}時から）` : "";
  if (today && upTo <= f0) return { ...base, state: "notYet", sentence: "まだ今日の観測がそろっていません。" };
  const until = today && upTo < 24 ? (f0 > 0 ? `${f0}〜${upTo}時の雨量は、` : `${upTo}時までの雨量は、`) : "";
  if (ac == null) return { ...base, state: "actualMissing", sentence: today && upTo < 24 ? `${until}実績が一部そろっていないため、差は未確定です。` : `実績が一部そろっていないため、${f0 > 0 ? `${f0}時からの合計` : "一日合計"}の差は未確定です。` };
  if (fc == null) return { ...base, state: "noForecast", sentence: `${when}の予報を確認できません。${today && upTo < 24 ? `${upTo}時までの実績` : "実績"}は${mm(ac)}${span}でした。` };
  const d = diff!;
  if (today && upTo < 24) return { ...base, state: "ok", sentence: fc === ac ? `${until}予報・実績ともに${mm(ac)}。` : `${until}予報${mm(fc)}・実績${mm(ac)}。` };
  if (fc === 0 && ac === 0) return { ...base, state: "ok", sentence: `予報・実績ともに${mm(0)}${span}でした。` };
  if (d === 0) {
    const half = (h: Map<number, number | null>) => {
      const am = sum(h, 0, 12) ?? 0;
      const pm = sum(h, 12, 24) ?? 0;
      return am > pm ? "午前" : pm > am ? "午後" : null;
    };
    // 午前・午後の言い分けは、一日を比べたときだけ。
    const hf = f0 > 0 ? null : half(fcH);
    const ha = f0 > 0 ? null : half(acH);
    const when2 = hf && ha && hf !== ha ? `予報は${hf}、実際は${ha}に降りました。` : "";
    return { ...base, state: "ok", sentence: `${f0 > 0 ? `${f0}時からの合計` : "一日合計"}は予報・実績ともに${mm(ac)}。${when2}` };
  }
  return {
    ...base,
    state: "ok",
    sentence: `${when}の予報は${mm(fc)}、実績は${mm(ac)}${span}。予報より${mm(Math.abs(d))}${d > 0 ? "多く降りました" : "少なくなりました"}。`,
  };
}

/** 差の書き方（+3.0・−0.5・±0.0）。 */
export const signed = (v: number) => (v > 0 ? `+${formatNumber(v, 1)}` : v < 0 ? `−${formatNumber(Math.abs(v), 1)}` : "±0.0");

/** /api/rain-asof の答え：締め切り（選んだ時点）までに受け取った、対象日の1時間ごとの雨の予報（mm）。 */
export interface RainAsOfResponse {
  v: 1;
  station: string;
  date: string;
  /** 予報の履歴を持つ地点か（今は高知だけ）。 */
  supported: boolean;
  /** 締め切り（ISO）。 */
  cutoff?: string;
  /** 選んだ出典（Open-Meteo の予報）。どの時間にも記録が無ければ null。 */
  source?: string | null;
  hours?: { n: number; value: number | null; fetchedAt: string | null }[];
}
