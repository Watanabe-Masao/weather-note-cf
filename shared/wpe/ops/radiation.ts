// 平均日射（10〜14時）（12/6 渡辺さん、外部審査「日射の日の指標」で A 平均・時計基準・W/㎡ に決めた）。
// その日の、日本時間 10〜14時に水平な面が受けた全天日射の、平均の強さ（W/㎡）。直射光と散乱光を含む。
// 材料：気象庁の1時間ごとの全天日射量（MJ/㎡、前1時間の積算。時刻は区間の終わり）の、時刻ラベル 11・12・13・14 時の4つ（10〜11時 … 13〜14時）。
//   平均 = (E11 + E12 + E13 + E14) × 10⁶ ÷ (4 × 3600)  [W/㎡]
// 定義は時計基準（docs/time-bands.md：時刻で切る区切りは時刻で名前を書く）。「南中に近い時間の強さを見る」は範囲を選んだ理由で、
//   「南中の前後2時間」と同じ量ではない（審査：時間帯の決まりを当てると 2026 年は 86 日が 9〜13 時になる）。
// 4つがそろうことが条件（審査 ⑤）：その日の枠（frame がちょうど1日）の4時刻が、それぞれ1回ずつ、使える値であること。
//   重なりは時刻の続く系列の確かめ（checkSeries）が断る。別の日の値・欠測・未公表・資料不足・疑問値・品質の外は、その時刻が無いのと同じ（足りない）。
//   0 は値（日が出ていても曇りで 0.0 のことがある）。窓の外の欠けは関係しない。
// 品質（12/6 渡辺さん承認）：正常・準正常（「)」）は使う。資料不足（「]」）・疑問値（「#」）は使わない。
// 丸め（数と単位の正本 N0）：結果は計算値のまま返す（丸めない）。表示の桁は表示の側。
// 予報：Open-Meteo の shortwave_radiation（前1時間の平均 W/㎡）は、取得の契約の換算（× 3600 ÷ 10⁶）で同じ hour.radiation（MJ/㎡）になって入る
//   （12/6 渡辺さん「変数は1つ・換算を契約に」）。演算は変わらない。系列は出どころ（origin）を1つだけ持つので、観測と予報は別々の系列で渡す（chartMetrics.ts の middayRadiationOf）。
import { MS_H, strictMsOf, isoOf } from "../grid";
import { defineOp } from "../op";

/** 窓の終わりの時刻ラベル（時）：11・12・13・14（10〜14時の4つの1時間）。 */
export const MIDDAY_HOURS = [11, 12, 13, 14] as const;
const MJ_TO_W_HOUR = 1e6 / 3600;

/** 系列の枠がちょうど1日（0時から24時間）なら、窓の4時刻（ISO）。そうでなければ null。 */
export function middayStamps(frame: { from: string; to: string } | undefined): string[] | null {
  if (!frame) return null;
  const from = strictMsOf(frame.from);
  const to = strictMsOf(frame.to);
  if (to - from !== 24 * MS_H || isoOf(from).slice(11) !== "00:00") return null;
  return MIDDAY_HOURS.map((h) => isoOf(from + h * MS_H));
}

export const radiationMidday = defineOp({
  id: "radiation.midday",
  version: 1,
  stage: 1,
  label: "平均日射（10〜14時）",
  unit: "W/㎡",
  grain: "1h",
  needs: ["hour.radiation"],
  time: ["sum"],
  axis: "time",
  quality: ["normal", "partial", "none"],
  doubtful: "exclude",
  params: {},
  enough: (pts, _p, s) => {
    const want = middayStamps(s.frame);
    if (!want) return { have: 0, need: MIDDAY_HOURS.length, of: "10〜14時の1時間値（系列の枠がちょうど1日でない）" };
    const have = want.filter((t) => pts.some((p) => p.t.slice(0, 16) === t)).length;
    return have === want.length ? null : { have, need: want.length, of: "10〜14時の1時間値" };
  },
  compute: (pts, _p, s) => {
    const want = middayStamps(s.frame)!;
    const used = want.map((t) => pts.find((p) => p.t.slice(0, 16) === t)!.v);
    const sumMJ = used.reduce((a, b) => a + b, 0);
    return { mean: (sumMJ * MJ_TO_W_HOUR) / used.length, sumMJ, n: used.length, from: `${want[0].slice(0, 11)}10:00`, to: want[want.length - 1] };
  },
});
