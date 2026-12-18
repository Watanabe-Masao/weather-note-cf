// 気づきの候補の「出す条件」と「重み」。数の正本はここだけ。変えたら test/insights/pick-golden.json の並びが変わる。
// どれも初期値（2026-11-29、段階0の見本で決めた）。理由を数字ごとに書く。根拠の種類は下の BASIS（段2 工程7）。
import { WORD_BOUNDS } from "../wpe/ledger";

export const P = {
  /** 寒暖差＝最高気温と最低気温の差（その日の 0〜24時。朝晩・日中の区切りは使わない。表の行と同じ名前、2026-11-30）：10℃ 以上（今の dayComment と同じ）。重みは低め（毎日のように出る季節があるため）。 */
  diurnal: { at: 10, w: 0.7 },
  /** 雨：1mm 以上で必ず言う（見本：雨が気温の差より下に来た）。まとまった雨は 30mm（今と同じ）。floor：雨の日の点の下の端。sunBreak：雨の日でも日照がこれ以上なら「晴れ間もあり」。 */
  rain: { at: 1, heavy: 30, step: 10, w: 1.3, floor: 0.6, sunBreak: 5 },
  /** 台風の文は必ず言い、いちばん上に（点は最大の 3.3）。 */
  typhoon: { score: 3.3 },
  /** 日照：8時間以上／1時間未満（1 時間はまとめの文と同じ言葉の境目、WORD_BOUNDS.sunLittle の 1 か所から）。 */
  sunshine: { much: 8, none: WORD_BOUNDS.sunLittle, w: 0.7 },
  /** 強風・暴風（shared/storm.ts）は必ず言う。 */
  wind: { w: 1.5 },
  /** 前後との比べ：3℃ で 1.0 点。1℃ 未満は「ほぼ同じ」。 */
  flow: { step: 3, same: 1 },
  /** 次の日の朝：その日の最低より 3℃ 以上低い、または 5℃ 以下。見本で 0.90 点で下に落ちたので 1.2 に。 */
  nextMorning: { drop: 3, cold: 5, w: 1.2 },
  /**
   * 1か月の中での位置と流れ。順位は3番目まで。先の日は、予報なら7日先まで（8日先からは変わりやすく、順位が日ごとに
   * 入れ替わるため、渡辺さん 11/29）。流れは1週間に 1℃ 以上で当てはまり（R²）0.3 以上、ずれは 2℃ から言う。
   */
  month: { rank: 3, step: 3, slope: 1, r2: 0.3, off: 2, minDays: 20, aheadDays: 7, w: 1.1, rankStep: 0.4, flatScore: 0.6, aheadFloor: 0.6, aheadStep: 3, aheadSame: 1, aheadMin: 5 },
  /** 比較：雨の有無が違う（1mm）、日照が 4時間以上違う、週の向きは7日のうち5日以上そろう。 */
  pair: { rain: 1, sun: 4, week: 5, weekW: 0.9, rainStep: 10, sunW: 0.7, weekMin: 5, weekStep: 2, weekFlat: 0.8, premiseScore: 1 },
  /** 発表と実績：1℃ 未満の差は「ほぼ予報どおり」。今日の「ここまでの実績」は 15時から（朝のうちは最高がまだ出ていない）。 */
  issue: { hit: 1, soFarFrom: 15, mainScore: 2, rangeScore: 0.8, changesScore: 0.7, closestMin: 3, rangeMin: 2, closestScore: 1 },
  /** 出す境目：これ未満の候補は出さない（must は別）。 */
  show: 0.5,
  /** 書くものの 3 種類のうち「新たな視点」は 1 画面にこの数まで（点数の高い順。基本・即時は切らない）。 */
  views: 2,
} as const;

/**
 * 重みと境目の根拠（段2 工程7、設計 第5版 柱4「重みの物差し」）。P の数 1 つに 1 行。P に数を足したら、ここにも足す
 * （test/insights/params-basis.test.ts が、足し忘れと消し忘れを落とす）。
 * - 外の定義：気象庁など外の決まり（出典を書く）
 * - 決定：渡辺さんが決めた（いつ）
 * - 言葉の境目：ほかの文と同じ境目の正本を使う
 * - 仮：見本（段階0、2026-11-29）を見て決めた初期値。数えた根拠は無い。決め直すまで「仮」と読む
 *
 * 決め直す手順（段3 で、結果を見る前に決める。設計 柱4・research-frame）：
 *   1. 物差しを先に決める：安全に関わるか／変化の大きさが言葉の境目を越えたか／まれさ（年数を添える）／今日・この先に近いか／4 つの問いに関わるか。
 *   2. 重みを変える前に、今の並び（pick-golden.json）を記録し、調整に使う期間と確かめに使う期間を分ける。
 *   3. 候補 2〜4 つの重みで、確かめの期間の並びを比べ、物差しに照らして選ぶ。結果を見てから物差しを変えない。
 *   4. 選んだ重みは種類を「決定」にし、いつ・何で決めたかを書く。並びが変われば意味修正の PR（渡辺さんの OK）。
 */
export const BASIS: Record<string, { kind: "外の定義" | "決定" | "言葉の境目" | "仮"; why: string }> = {
  views: { kind: "決定", why: "新たな視点は 1 画面 2 件まで（2026-12-13 渡辺さん、段2 の設計 J2。README 7.5）。入れたのは 2026-12-19（段3 の残り、渡辺さん「勧めどおり両方やってから完了」）" },
  "diurnal.at": { kind: "仮", why: "寒暖差 10℃ 以上（前の dayComment と同じ。見本で決めた）" },
  "diurnal.w": { kind: "仮", why: "毎日のように出る季節があるので低め（見本）" },
  "rain.at": { kind: "仮", why: "1mm 以上で必ず言う（2026-11-29 見本で雨が気温の差より下に来たのを直した）。気象庁の統計の「日降水量 1.0mm 以上の日数」と同じ線だが、それを根拠に決めた記録は無い" },
  "rain.heavy": { kind: "仮", why: "まとまった雨 30mm（前の dayComment と同じ。気象庁の大雨の基準ではない）" },
  "rain.step": { kind: "仮", why: "10mm ごとに点を上げる（見本）" },
  "rain.w": { kind: "仮", why: "雨は必ず言うので、並びの順だけに効く（見本）" },
  "rain.floor": { kind: "仮", why: "雨の日の点の下の端 0.6（少ない雨でも並びの下に落ちすぎない。見本。前は day.ts に直書き、12/14 段3 条件 5 で表へ）" },
  "rain.sunBreak": { kind: "仮", why: "雨の日でも日照 5 時間以上なら「晴れ間もあり」（見本。前は直書き）" },
  "typhoon.score": { kind: "仮", why: "台風の文は点の最大 3.3 でいちばん上に（must。安全に関わる。前は直書き）" },
  "sunshine.much": { kind: "仮", why: "日照 8 時間以上を「たっぷり」（前の dayComment と同じ）" },
  "sunshine.none": { kind: "言葉の境目", why: "1 時間未満は「ほとんどなし」（WORD_BOUNDS.sunLittle、まとめの文と同じ 1 か所）" },
  "sunshine.w": { kind: "仮", why: "寒暖差と同じ重さ（見本）" },
  "wind.w": { kind: "仮", why: "強風・暴風は必ず言う（must。安全に関わる。段は shared/storm.ts の気象庁の基準）。重みは並びの順だけに効き、数は見本" },
  "flow.step": { kind: "仮", why: "前後との差 3℃ で 1.0 点（見本）" },
  "flow.same": { kind: "仮", why: "1℃ 未満は「ほぼ同じ」（見本。言葉の境目として数えていない）" },
  "nextMorning.drop": { kind: "仮", why: "その日の最低より 3℃ 以上低い（見本）" },
  "nextMorning.cold": { kind: "仮", why: "5℃ 以下（見本）" },
  "nextMorning.w": { kind: "仮", why: "見本で 0.90 点で下に落ちたので 1.2 に（2026-11-29）" },
  "month.rank": { kind: "仮", why: "順位は 3 番目まで（見本）" },
  "month.step": { kind: "仮", why: "1 日前からの上がり幅・下がり幅の順位も 3 番目まで（見本）" },
  "month.slope": { kind: "仮", why: "流れは 1 週間に 1℃ 以上（見本）" },
  "month.r2": { kind: "仮", why: "当てはまり R² 0.3 以上（見本。偶然の物差しで確かめていない）" },
  "month.off": { kind: "仮", why: "流れからのずれは 2℃ から言う（見本）" },
  "month.minDays": { kind: "仮", why: "流れに要る観測の日 20 日（30 日の 2/3。数えていない）" },
  "month.aheadDays": { kind: "決定", why: "先の日は予報 7 日先まで（8 日先からは変わりやすく順位が日ごとに入れ替わる、渡辺さん 2026-11-29）" },
  "month.w": { kind: "仮", why: "見本" },
  "month.rankStep": { kind: "仮", why: "順位が 1 つ上がるごとに点を 0.4 足す（順位・下がり幅とも。見本。前は直書き 2 か所）" },
  "month.flatScore": { kind: "仮", why: "「はっきりした流れはない」の点 0.6（見本。前は直書き）" },
  "month.aheadFloor": { kind: "仮", why: "この先 7 日の平均の点の下の端 0.6（見本。前は直書き）" },
  "month.aheadStep": { kind: "仮", why: "この先 7 日の平均の差 3℃ で 1.0 点（flow.step と同じ数だが別に持つ。前は直書き）" },
  "month.aheadSame": { kind: "仮", why: "この先 7 日の平均の差 1℃ 未満は「ほぼ同じ」（flow.same と同じ数だが別に持つ。言葉の境目として数えていない。前は直書き 2 か所）" },
  "month.aheadMin": { kind: "仮", why: "この先・直前の 7 日のうち 5 日以上そろったときだけ言う（見本。前は直書き）" },
  "pair.rain": { kind: "仮", why: "雨の有無が違う（1mm。rain.at と同じ線）" },
  "pair.sun": { kind: "仮", why: "日照が 4 時間以上違う（見本）" },
  "pair.week": { kind: "仮", why: "週の向きは 7 日のうち 5 日以上そろう（見本。偶然でも 7 日のうち 5 日以上そろう割合は数えていない）" },
  "pair.weekW": { kind: "仮", why: "見本" },
  "pair.rainStep": { kind: "仮", why: "比べの雨の点は多い方の雨 10mm で 1.0（rain.step と同じ数だが別に持つ。前は直書き）" },
  "pair.sunW": { kind: "仮", why: "比べの日照の重さ 0.7（sunshine.w と同じ数だが別に持つ。前は直書き）" },
  "pair.weekMin": { kind: "仮", why: "週の比べは 7 日のうち 5 日以上の値で（見本。前は直書き）" },
  "pair.weekStep": { kind: "仮", why: "週の差の平均 2℃ で 1.0 点（見本。前は直書き）" },
  "pair.premiseScore": { kind: "仮", why: "比べの前提（空の違い・曜日・祝日・台風・値の種類）の点 1（must で必ず出す。並びの順だけに効く。前は直書き 5 か所）" },
  "pair.weekFlat": { kind: "仮", why: "週の差がはっきりしないときの点の倍率 0.8（見本。前は直書き）" },
  "issue.hit": { kind: "仮", why: "予報と実績の差 1℃ 未満は「ほぼ予報どおり」（見本）" },
  "issue.soFarFrom": { kind: "仮", why: "今日の「ここまでの実績」は 15 時から（朝のうちは最高がまだ出ていない）" },
  "issue.mainScore": { kind: "仮", why: "当たったか・ここまでの実績・先の日の予報の動きの点 2（見本。前は直書き 3 か所）" },
  "issue.rangeScore": { kind: "仮", why: "過ぎた日・今日の予報の動きの点 0.8（見本。前は直書き）" },
  "issue.changesScore": { kind: "仮", why: "変わった回数の点 0.7（見本。前は直書き）" },
  "issue.closestMin": { kind: "仮", why: "いちばん近かった発表は、発表が 3 つ以上のときだけ（2 つなら当たったかの文と同じことになる。前は直書き）" },
  "issue.closestScore": { kind: "仮", why: "いちばん近かった発表の点 1（見本。前は直書き）" },
  "issue.rangeMin": { kind: "仮", why: "予報の動きは、発表が 2 つ以上のときだけ（動きは 2 つから。前は直書き）" },
  show: { kind: "仮", why: "これ未満の候補は出さない（必ず言うものは別）。見本" },
};
