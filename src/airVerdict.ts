// 空気のひとこと（2026-11-25 渡辺さん「空気の質と視程を統合」「分かりやすいか」）：その日の空気で、ふだんと違うところだけを1文に。
// Weather Note の判定（design-system 4.0a）。材料ごとに誰の値かを添える。
//
// - 2026-11-25（渡辺さん OK、research/air-usual の結果）：黄砂・PM2.5 は「ふだんより多い日」かを1日の値で決める（PM2.5 は日平均、
//   黄砂は日最大を、手前30日の1日の値の 90% と比べる）。1時間でも 90% を超えたら、だと2日に1日ほど出ていた（1日の値なら約1割）。
//   多い日だけ、1時間の目安（手前30日の1時間値の 90%）を超えた時間を添える。以下は 11/25 までの書き方（参考）：
// - 黄砂・PM2.5：その項目のふだん（手前30日の1時間値、shared/airUsual.ts）の 90% を超える時間（段 3 以上＝「多い」）を拾う。
//   PM2.5 は介良局の実測があれば実測で（その1時間の平均、「h時台」）、無ければ CAMS で。黄砂は CAMS だけ（高知に黄砂の実測は無い）。
//   11/25 の外部レビュー：実測で比べるのは、介良局のふだんがあるときだけ。実測の無い時間（まだ出ていない後の時間など）は CAMS で見て、
//   どちらの値か・どの時間かを分けて書く（1時間でも実測があると1日全部を実測で見たように読めていた）。
// - 視程：気象庁の黄砂観測の見通しの区分で 5km 未満の時間（観測だけ、予報は入れない）。
// - 何も無いときに「ふだんと大きな違いはありません」と言うのは、PM2.5（実測か CAMS のどちらかで比べられた時間）と黄砂（CAMS）が
//   それぞれ 20時間以上あるときだけ（データがそろわないのに「違いは無い」と言わない、thread-rules）。そうでなければ「比べる値がそろっていません」。
//
// 入口：状態（shared/claims/airVerdict.ts）を作り、言葉（shared/words/airVerdict.ts）で書く。
import type { AirHour, MeasuredHour } from "../shared/airQuality";
import type { Usual } from "../shared/airUsual";
import { airVerdictOf } from "../shared/claims/airVerdict";
import type { WeatherRow } from "../shared/types";
import { type AirFactSaid, airVerdictSaid } from "../shared/words/airVerdict";
import type { Said } from "../shared/said";

export interface AirVerdict {
  /** ふだんと違うところ（無ければ空）。 */
  facts: AirFactSaid[];
  /** facts が無いときの1文（そろっていれば「違いはありません」、そろっていなければそう言う）。 */
  quiet: Said | null;
}
export const airVerdict = (cams: { hours: AirHour[]; usual?: Usual } | null, measured: { hours: MeasuredHour[]; usual?: Usual } | null, visRows: WeatherRow[] | null): AirVerdict => airVerdictSaid(airVerdictOf(cams, measured, visRows));
