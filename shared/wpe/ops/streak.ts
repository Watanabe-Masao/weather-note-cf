// 終わりから続いた日の数（2026-12-18 渡辺さん：ウィジェットに要る型の 1 つ目「前の雨からの日数・続いた日数」）。
// 使い道：天気の窓「雨のない日が続いています（最後に雨が降ったのは 12 日前）」、天気の連続性・季節の現在地の「〜の日が続く」。
// 研究は要らない（事実の閾値を満たしたかを、日の並びで数えるだけ）。閾値は呼ぶ側の上書き（意味の台帳 shared/wpe/ledger.ts が
// shared/weatherThresholds.ts を参照して渡す）で、結果の params に残る。品質は試験（golden・わざと壊す）で確かめる。
//
// 意味の契約（数-1）：
//   入力：日の系列（期間の日ごとに 1 点、行の無い日は欠測。shared/wpe/series.ts の seriesOfDayRows）。系列の最後の日が「数える終わりの日」。
//         期間は終わった日まで（今日・確定前の途中の日を最後に置かない）は呼ぶ側の決まり（agg.count と同じ、集計の契約 Q6）。
//   日の状態は 3 つ：成り立つ（値 ≥ atLeast）・成り立たない（値 < atLeast）・分からない（欠測・資料不足・品質の外・打ち切り。op.ts の usable が外した日）。
//   数えるもの：meets＝1 なら「成り立つ日」、0 なら「成り立たない日」（雨のない日）が、終わりの日からさかのぼって続いた日の数。
//   答え（claim）：
//     n      確かに続いた日の数（終わりの日から、数える状態が確かな日だけ。分からない日に当たったらそこで止める）＝下限。
//     most   続いた日の数の上限（終わりの日から、反対の状態が確かな日の手前まで。分からない日もその状態だったかもしれないとして数える）。
//            反対の状態の日が系列に無ければ持たない（系列の頭より前も続いていたかもしれない＝上に限りが無い）。
//     edge   上限を決めた、反対の状態が確かな日（例：最後に確かに雨が降った日）。most と同じく、無ければ持たない。
//     unknownDays  edge の次の日から終わりの日までの、分からない日の数。expected・used は agg.count と同じ（予定の日・使った日）。
//   3 つの場合：
//     そろったとき（edge があり、その後に分からない日が無い） → 確定：n ＝ most。
//     欠けがあるとき → 下限（lower：["n"]）。edge があれば most が上限（upper：["most"]、n〜most の範囲）、無ければ上は開く。
//     足りないとき（使える日が 1 日も無い） → 足りない（出さない）。
//   最後の日が分からないときは n ＝ 0 の下限。これを「続いていない」と言わない（継-1：下限 0 を否定にしない）。
//   「最後に雨が降ったのは N 日前」の N は、呼ぶ側が終わりの日と今日の差を足して作る（ここは系列の中の日数だけを返す）。
//   日は続いていること：系列の点が 1 日ずつ続いていなければ断る（投げる。呼ぶ側の誤り）。選んだ日々（土曜日だけ・公開の入口に
//   一部の日だけを渡す）は、間の日が数えから黙って抜けて「続いた」の意味が変わるため受けない。行の無い日は行 null で渡す（欠測＝分からない日）。
//   外部レビュー（12/18、ST-01〜08）で足した決まり：
//     ST-01 終わりの日は期間の最後の日（系列に frame があれば照らす。違えば断る）。
//     ST-02・03 edge は「確かめた最後の反対の日」で、本当の最後の反対の日は edge か、その後の分からない日のどれか。
//               「N 日ぶり」（終わりの次の日に反対の状態になったとき）は n＋1〜most＋1 の範囲で、edge から数えた 1 つの数ではない。
//     ST-04 meets 0 で数えるのは「閾値に満たない日」で、「降らなかった日」ではない（0.5 mm の日も数える）。言葉は閾値つきで言う。
//     ST-05 終わりの日が取得の時点（asOf.cutoff、使った日の取得の時刻のいちばん遅いもの）で終わっていなければ断る。
//           cutoff は日ごとの取得の時刻のいちばん遅いものなので、終わりの日より後に別の日を取り直した系列は見分けられない（限界）。
//     ST-06 空・全部分からない＝足りない。重複・逆順・飛び＝断る（日の続き）。正しくない日付は op.ts の checkSeries が断る。
//     ST-07 unknownDays は edge の次の日から終わりの日まで（edge が無ければ系列の全部）の分からない日。expected は系列の全部の日、used は使えた日。
//     ST-08 系列の頭は観測の始まりとしない（反対の状態の日が無ければ上は開く）。観測の始まりが分かっている場合の扱いは決めていない。
//     R4-06（12/18 外部レビュー R4・渡辺さん「観測の問いでは不明として扱い、理由を保持する」）：予報の行（pending）は断らず（投げず）、
//           分からない日にする（観測の続きに予報を混ぜない。理由は excluded の why "pending" に残る）。前は ST-T17 で投げていた。
//     R4-07（同）：疑問値（#）は確定的な演算に使わない（doubtful: "exclude"。分からない日になり、理由は excluded の why "doubtful"）。
//   打ち切りの値は外す（分からない日）：雨の「以上」の値でも成り立つと決めない（agg.count と同じ、慎重な側）。
import { defineOp, type Point } from "../op";

/** 次の日（YYYY-MM-DD）。shared/dates.ts を読まない（演算が読む WPE の外のファイルは許した一覧だけ：test/wpe/m6-version.test.ts C-08b）。 */
const nextDay = (t: string) => new Date(Date.parse(`${t}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export const aggStreak = defineOp({
  id: "agg.streak",
  version: 1,
  stage: 1,
  label: "続いた日の数",
  unit: "日",
  grain: "1d",
  // 材料は今は雨だけ（使う意味が雨だけ。日照・最高・最低は使う所ができたときに足す）
  needs: ["day.rain"],
  time: ["sum"],
  doubtful: "exclude",
  params: {
    atLeast: { value: 1, unit: "（系列の単位）", basis: "既定は雨の日（1 mm 以上）" },
    meets: { value: 0, unit: "（0 か 1）", basis: "1＝満たす日・0＝満たさない日", min: 0, max: 1, int: true },
  },
  enough: (pts) => (pts.length >= 1 ? null : { have: 0, need: 1, of: "日" }),
  compute: (pts, p, s) => {
    for (let i = 1; i < s.points.length; i++) {
      if (nextDay(s.points[i - 1].t) !== s.points[i].t) throw new Error(`agg.streak：日が飛んだ ${s.points[i - 1].t}→${s.points[i].t}`);
    }
    // ST-01：終わりの日は期間の最後の日（呼ぶ側が期間の最後の日を渡し忘れたら断る）
    const end = s.points[s.points.length - 1].t;
    if (s.frame && nextDay(end) !== s.frame.to.slice(0, 10)) throw new Error(`agg.streak：終わりの日 ${end} が期間の最後でない`);
    // ST-05：終わりの日が取得の時点でまだ終わっていなければ断る（途中の日を終わった日として数えない）
    if (s.asOf && s.asOf.cutoff.slice(0, 16) < `${nextDay(end)}T00:00`) throw new Error(`agg.streak：${end} は取得の時点で終わっていない`);
    const byT = new Map<string, Point>(pts.map((x) => [x.t, x]));
    const want = p.meets === 1;
    // 終わりの日から 1 日ずつさかのぼる。state：true＝数える状態、false＝反対の状態、null＝分からない
    const stateOf = (t: string): boolean | null => {
      const x = byT.get(t);
      return x ? x.v >= p.atLeast === want : null;
    };
    let n = 0;
    let sure = true;
    let unknownDays = 0;
    let edge: string | null = null;
    let most = 0;
    for (let i = s.points.length - 1; i >= 0; i--) {
      const t = s.points[i].t;
      const st = stateOf(t);
      if (st === false) {
        edge = t;
        break;
      }
      most++;
      if (st === null) {
        unknownDays++;
        sure = false;
      } else if (sure) n++;
    }
    const exact = edge != null && unknownDays === 0;
    const claim = { n, ...(edge != null ? { most, edge } : {}), unknownDays, expected: s.points.length, used: pts.length };
    return { claim, ...(exact ? {} : { lower: ["n"], ...(edge != null ? { upper: ["most"] } : {}) }), __full: true };
  },
});
