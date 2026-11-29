// 前日14時の予報と実績（雨）（2026-11-29 渡辺さん、#569）：発注の振り返りの初版。
//   - 予報：前日14時までにアプリが受け取った予報（worker/src/skyHistory.ts skyAsOfDay、雨の量は気象庁の予報に無いので Open-Meteo）。
//   - 実績：気象庁の1時間ごとの観測（確定 → 暫定 → 速報、src/sourceTag.ts の札）。
//   - 計算は「実績 − 予報」。当日の途中は、観測がそろった時刻までで両方を集計する。
//   - 桁は小数1桁にそろえる（アメダスは 0.5 mm 刻み。整数に丸めると小雨が消える。11/29 渡辺さん「1はそれで」）。
//     差は、表の桁に丸めた値どうしの差。
//   - 時間帯は時刻で書く（6時間ごと、降水確率と同じ区切り。朝・日中…は一日全部を覆わないので使わない、11/29）。
//   - 午前・午後は 0〜12時と 12〜24時のどちらに多く降ったか（11/29）。
// ここは計算と文だけ（画面は src/ui/RainAsOfCard.tsx）。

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
  fc: number | null;
  ac: number | null;
  diff: number | null;
  bands: RainBand[];
  sentence: string;
}

/** 小数1桁に丸める（0.05 の誤差で 0.1 にならないよう、10 倍して丸める）。 */
const r1 = (v: number) => Math.round(v * 10 + 1e-9) / 10;
export const mm = (v: number) => `${v.toFixed(1)}mm`;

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
 * today：当日か（当日は、1時からつながってそろっている時刻までで比べる。過ぎた日は 24 時まで）。
 */
export function rainAsOf(forecast: RainHour[], actual: RainHour[], today: boolean): RainAsOf {
  const fcH = new Map(forecast.map((h) => [h.n, h.value]));
  const acH = new Map(actual.map((h) => [h.n, h.value]));
  // 観測がそろった時刻：1時からつながって行がある所まで（欠測の時も行はある＝「そろった」の中の欠測）。
  let upTo = 0;
  while (upTo < 24 && acH.has(upTo + 1)) upTo++;
  if (!today && upTo < 24) upTo = 24; // 過ぎた日は一日で比べる（足りない時間は欠測として扱う）
  const fc = upTo ? sum(fcH, 0, upTo) : null;
  const ac = upTo ? sum(acH, 0, upTo) : null;
  const diff = fc != null && ac != null ? r1(ac - fc) : null;
  const bands: RainBand[] = BANDS.map((from) => {
    // 当日：そろった時刻で切る。まだの時間帯は予報だけ（実績・差は無し、pending）。
    if (today && upTo <= from) return { from, to: from + 6, fc: sum(fcH, from, from + 6), ac: null, diff: null, pending: true };
    const to = today ? Math.min(from + 6, upTo) : from + 6;
    const f = sum(fcH, from, to);
    const a = sum(acH, from, to);
    return { from, to, fc: f, ac: a, diff: f != null && a != null ? r1(a - f) : null };
  });

  const base = { upTo, fc, ac, diff, bands };
  if (today && upTo === 0) return { ...base, state: "notYet", sentence: "まだ今日の観測がそろっていません。" };
  const until = today && upTo < 24 ? `${upTo}時までの雨量は、` : "";
  if (ac == null) return { ...base, state: "actualMissing", sentence: today && upTo < 24 ? `${until}実績が一部そろっていないため、差は未確定です。` : "実績が一部そろっていないため、一日合計の差は未確定です。" };
  if (fc == null) return { ...base, state: "noForecast", sentence: `前日14時の予報を確認できません。${today && upTo < 24 ? `${upTo}時までの実績` : "実績"}は${mm(ac)}でした。` };
  const d = diff!;
  if (today && upTo < 24) return { ...base, state: "ok", sentence: fc === ac ? `${until}予報・実績ともに${mm(ac)}。` : `${until}予報${mm(fc)}・実績${mm(ac)}。` };
  if (fc === 0 && ac === 0) return { ...base, state: "ok", sentence: `予報・実績ともに${mm(0)}でした。` };
  if (d === 0) {
    const half = (h: Map<number, number | null>) => {
      const am = sum(h, 0, 12) ?? 0;
      const pm = sum(h, 12, 24) ?? 0;
      return am > pm ? "午前" : pm > am ? "午後" : null;
    };
    const hf = half(fcH);
    const ha = half(acH);
    const when = hf && ha && hf !== ha ? `予報は${hf}、実際は${ha}に降りました。` : "";
    return { ...base, state: "ok", sentence: `一日合計は予報・実績ともに${mm(ac)}。${when}` };
  }
  return {
    ...base,
    state: "ok",
    sentence: `前日14時の予報は${mm(fc)}、実績は${mm(ac)}。予報より${mm(Math.abs(d))}${d > 0 ? "多く降りました" : "少なくなりました"}。`,
  };
}

/** 差の書き方（+3.0・−0.5・±0.0）。 */
export const signed = (v: number) => (v > 0 ? `+${v.toFixed(1)}` : v < 0 ? `−${Math.abs(v).toFixed(1)}` : "±0.0");

/** /api/rain-asof の答え：前日14時の締め切りまでに受け取った、対象日の1時間ごとの雨の予報（mm）。 */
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
