// 1日の「まとめ」の行（2026-11-24 渡辺さん「その一日のまとめたもの。それぞれの項目を最小限にまとめて見せる」）。
//
// 帯の仲間ごとに1行。言葉が中心で、数字は上の表（まとめでは天気・最高・最低）に無いものだけ（数字は1か所）。
// 状態は shared/claims/daySummary.ts、文は shared/words/daySummary.ts。ここは材料を集めて渡し、行の名前と並びを決める入口。
// 行を押すとその仲間の画面へ（src/ui/DaySummary.tsx）。値はどれも、ほかの画面と同じものから（新しく計算しない）：
//   気温：日中の肌感（表の肌感と同じ）・明日の朝の最低（表の明日と同じ値と書き方、今日だけ）
//   雨：1時間ごとの雨（0.5mm 以上の時間の数・いちばん多い時刻）と日の雨の量
//   風：主な風向（windSummary）と日中（太陽基準：昼前＋昼過ぎ＋夕方、2026-11-30）の風速の幅
//   空・光：日照の時間と日の出・日の入り（計算の値、src/data/sun.ts）
//   大気：湿度の平均と気圧の幅
//   空気：見通し（視程）の最小と PM2.5・黄砂（CAMS、11/25）
import { isInsufficient, withoutInsufficient } from "../shared/availability";
import { airState, type DaySummaryInput, rainState, skyState, tempState, visibilityState, windState } from "../shared/claims/daySummary";
import type { Claim } from "../shared/claims/types";
import { CALM_NAME, compassAt } from "../shared/ids/windDir";
import { formatNumber } from "../shared/numbers";
import type { Said } from "../shared/said";
import type { WeatherRow } from "../shared/types";
import { windOf } from "../shared/windDirection";
import { airSaid, NOTHING_SAID, rainSaid, skySaid, tempSaid, visibilitySaid, windSaid } from "../shared/words/daySummary";
import { extremePartial, hourlyExtreme } from "./chartMetrics";
import { claimValueParts } from "./claimWords";
import { digitsOf } from "./design/format";

export type SummaryGroup = "temp" | "rainwind" | "sky" | "air" | "airq";

export interface SummaryLine {
  group: SummaryGroup;
  /** 行の名前（気温・雨・風・空・光・大気）。 */
  label: string;
  /** 行の文。空気の行で見通しが無いときだけ null（air だけを出す）。 */
  said: Said | null;
  /** 空気の行の PM2.5・黄砂の文。said の後に「。」でつないで出す。 */
  air: string | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface SummaryInput extends Omit<DaySummaryInput, "insufficientRain" | "pressure" | "visibility" | "digits"> {
  /**
   * 空気の行の PM2.5・黄砂の文（11/25「項目を分けませんか」。airSummary.ts airGistText、または読み込み中・取れなかった・
   * 無い）。空気質を持っていない日（2023 年より前・5日より先）は null で、見通しだけ。
   */
  air?: string | null;
  /**
   * その日の雨の主張（shared/claims/day.ts dayValueClaim。ひと目・日のカードと同じ）。資料不足（「]」）の日の量は、まとめの行も
   * この主張から「7.5]mm（資料不足）」と見せる（12/15 渡辺さん (a)：同じ日量は、どこでも値に「]」を添える。比べ・雨の時間には使わない）。
   */
  rainDay?: Claim | null;
}

/** 資料不足の日の量。主張が無い・資料不足でない・値が無いなら null。 */
function insufficientAmount({ row, rainDay: c }: SummaryInput): number | null {
  const p = c?.marks.insufficient && isInsufficient(row, "rain") ? claimValueParts(c, 1) : null;
  return p && Number(p.num);
}

/** 気圧・視程のその日の値。「取得できた範囲」は極値と同じ数え方で（extremePartial：資料不足・予報の時間は数えない。12/13 完了審査 R1-04）。 */
function hourly({ hours }: SummaryInput): Pick<DaySummaryInput, "pressure" | "visibility"> {
  const [lo, hi, vis] = [hourlyExtreme(hours, "pressure", "min"), hourlyExtreme(hours, "pressure", "max"), hourlyExtreme(hours, "visibility", "min")];
  return {
    pressure: lo != null && hi != null ? { lo, hi, partial: extremePartial(hours, "pressure") } : null,
    visibility: vis != null ? { min: vis, partial: extremePartial(hours, "visibility") } : null,
  };
}

/** まとめの6行（気温・雨・風・空・光・大気・空気）。雨と風は帯では同じ仲間（雨・風）。 */
export function summaryLines(input: SummaryInput): SummaryLine[] {
  // 資料不足の値（気象庁の表の「]」）は、まとめの文に入れない（DS-10、全体レビュー D-02）。品質の印は残るので、行は「資料不足」と言える。
  const x: DaySummaryInput = { ...input, row: withoutInsufficient(input.row), insufficientRain: insufficientAmount(input), ...hourly(input), digits: { humidity: digitsOf("%"), pressure: digitsOf("hPa") } };
  const air = input.air ?? null;
  const vis = visibilitySaid(visibilityState(x));
  return [
    { group: "temp", label: "気温", said: tempSaid(tempState(x)), air: null },
    { group: "rainwind", label: "雨", said: rainSaid(rainState(x)), air: null },
    { group: "rainwind", label: "風", said: windSaid(windState(x)), air: null },
    { group: "sky", label: "空・光", said: skySaid(skyState(x)), air: null },
    // まとめの欄の名前は具体的に（#569、11/30 渡辺さん）。下の帯の名前（大気・空気）は、ボタンが狭いのでそのまま。
    { group: "air", label: "湿度・気圧", said: airSaid(airState(x)), air: null },
    // 空気の行（11/25 渡辺さん「項目を分けませんか」）：見通しの最小と、PM2.5・黄砂。
    { group: "airq", label: "黄砂・PM2.5・視程", said: vis ?? (air === null ? NOTHING_SAID : null), air },
  ];
}

/**
 * いまの値（今日、項目の画面の上、2026-11-24 渡辺さん「今の気温や湿度は個別の項目別として切り出す」）：アメダスのいちばん
 * 新しい10分の観測から、その仲間の項目だけ。無い値は出さない（日射はアメダスに無い）。
 */
const NOW_ITEMS: Record<string, { key: string; label: string; unit: string; digits: number; tone: string }[]> = {
  temp: [{ key: "temp", label: "気温", unit: "℃", digits: 1, tone: "temp" }],
  sky: [{ key: "sun", label: "日照（この1時間）", unit: "h", digits: 1, tone: "sun" }],
  rainwind: [
    { key: "rain", label: "降水（この1時間）", unit: "mm", digits: 1, tone: "rain" },
    { key: "wind", label: "風速", unit: "m/s", digits: 1, tone: "wind" },
  ],
  air: [
    { key: "humidity", label: "湿度", unit: "%", digits: 0, tone: "humidity" },
    { key: "pressure", label: "気圧", unit: "hPa", digits: 1, tone: "pressure" },
  ],
  airq: [{ key: "visibility", label: "視程", unit: "km", digits: 1, tone: "visibility" }],
};
// 今日のページの上の「いま」の 1 行（12/20 渡辺さん「上に『いま』の1行を置く」）：仲間ごとの欄と同じ項目の決まりから、気温・湿度・風速・この1時間の降水。
NOW_ITEMS.today = [NOW_ITEMS.temp[0], NOW_ITEMS.air[0], NOW_ITEMS.rainwind[1], { ...NOW_ITEMS.rainwind[0], label: "降水・1時間" }];

export function nowValues(latest: WeatherRow, group: string) {
  const w = windOf(latest);
  const items = (NOW_ITEMS[group] ?? [])
    .map((x) => {
      const v = num(latest[x.key]);
      return { ...x, v, text: v == null ? "" : formatNumber(v, x.digits), note: x.key === "wind" && w != null ? (w === "calm" ? CALM_NAME : compassAt(w)) : "" };
    })
    .filter((x) => x.v != null);
  return { at: typeof latest.observedAt === "string" ? latest.observedAt : null, items };
}
