// 根拠の台帳（仮の 1 か所。12/23 23:09 渡辺さん「状態と根拠を分けて管理」、23:27「値は根拠とセットで定数になる」）。
// 線や読み方ごとに、使う値・版・根拠の確かさ・根拠の場所を 1 つの組で持つ。どれに当たるかを決めるのはこの台帳で、
// 部品（dayFlow.ts など）は台帳の番号（id）と確かさの名前を答えに入れるだけ。研究の場所（ref）は台帳だけが持つ（外部レビュー 1 勧め 6）。
// 値は部品の定数と同じでなければならず、値を変えたら版を上げる（test/data/day-flow.test.ts が見張る、外部レビュー 1 勧め 3）。
// 言葉の層は確かさの名前で言うかどうか・言い切りの強さを選ぶ（強さの段は渡辺さんの答え待ち）。
// 根拠を性質で 3 つに分ける設計（決める根拠／判定の記録／値の質、設計の 1 枚）が決まったら、ここは「決める根拠」の台帳へ移す。

/** checked＝人が確かめた線、provisional＝仮置き、none＝根拠が無い（言わない）、unknown＝台帳に無い・決められない。 */
export type Grounds = "checked" | "provisional" | "none" | "unknown";

export interface GroundsEntry {
  /** 何の線か（人が読む）。 */
  says: string;
  /** 部品が使う値（部品の定数と同じ。試験が照らす）。 */
  value: Readonly<Record<string, number>>;
  /** 値か確かさを変えたら上げる。 */
  version: number;
  grounds: Grounds;
  /** 根拠の場所（研究の README など）。 */
  ref: string;
}

const TREND_A = { span: 5, sum: 2, moves: 3 };
const TREND_REF = "research/trend-line/README.md（PR 1254、線の直しは渡辺さんの答え待ち）・research/flow-trend/README.md";
const MOVE_REF = "research/forecast-move/README.md";

export const GROUNDS = {
  // 連続の 1℃ の線（観測どうしのつなぎ）。高知 16 年で「1 日の差の 1℃＝よくある」と数えた。場面ごとの重さは未決
  "flow.run.line": { says: "観測のつなぎの上がる・下がるの線（℃）", value: { nearSame: 1 }, version: 1, grounds: "provisional", ref: "research/one-degree/README.md" },
  // 予報を含むつなぎの向きの線。予報は 1℃ 単位で、丸めだけで向きが食い違う日がある（PR 1241）
  "flow.ahead.line": { says: "予報を含むつなぎの上がる・下がるの線（℃）", value: { nearSame: 1 }, version: 1, grounds: "provisional", ref: "research/one-degree/README.md" },
  // 今日の最高が出そろったと見なす時刻。12/24 渡辺さんの札で選んだ（勧めの 18 時）。最高の起きた時刻を数えて確かめてはいない
  "flow.today.settled": { says: "今日の最高が出そろったと見なす時刻（日本時間の時）", value: { hour: 18 }, version: 1, grounds: "provisional", ref: "12/24 渡辺さんの札（夕方の切り替え）。起時の数えはまだ" },
  // 傾向の読み方 A。PR 1254：3〜4 日では言えない、最高の下がりは 8 地点とも言えない、確かめられた線は 1 つも無い（README で「7 日・2℃ の最低の上がり」を取り下げた）。12/24 渡辺さん：根拠がそろうまで「傾向」と言わず事実の数で言う。当面は仮置き（外部レビュー 1 必須 3）
  "flow.trend.max.up": { says: "傾向（最高・上がり）", value: TREND_A, version: 1, grounds: "provisional", ref: TREND_REF },
  "flow.trend.max.down": { says: "傾向（最高・下がり）", value: TREND_A, version: 1, grounds: "provisional", ref: TREND_REF },
  "flow.trend.min.up": { says: "傾向（最低・上がり）", value: TREND_A, version: 1, grounds: "provisional", ref: TREND_REF },
  "flow.trend.min.down": { says: "傾向（最低・下がり）", value: TREND_A, version: 1, grounds: "provisional", ref: TREND_REF },
  // 1 日の日照が「ほとんど無い」。まとめの文の言葉の境目で、気づき（shared/insights/params.ts）と同じ数（shared/wpe/ledger.ts WORD_BOUNDS.sunLittle）。数えて決めた数ではない
  "day.sun.little": { says: "1 日の日照がほとんど無いとみなす線（時間、これ未満）", value: { hours: 1 }, version: 1, grounds: "provisional", ref: "shared/wpe/ledger.ts WORD_BOUNDS.sunLittle" },
  // 予報がこの先動きそうかの手がかり（shared/claims/forecastMove.ts）。高知の過去の 2 期間のどちらでも関係があった線だが、同じ過去のデータで見つけて重ねた数えで、これからの予報ではまだ確かめていない
  "move.clue.models": { says: "モデルの真ん中が気象庁の予報から離れている線（℃）と、場所のくせを引くための日数", value: { gap: 1, biasDays: 60, biasMin: 40 }, version: 1, grounds: "provisional", ref: MOVE_REF },
  "move.clue.issue": { says: "1 日前に出た予報から大きく動いたばかりの線（℃）", value: { step: 2 }, version: 1, grounds: "provisional", ref: MOVE_REF },
  "move.clue.rain": { says: "降水確率が高い線（％、最高だけ）", value: { pop: 50 }, version: 1, grounds: "provisional", ref: MOVE_REF },
} as const satisfies Record<string, GroundsEntry>;
export type GroundsId = keyof typeof GROUNDS;

/** 台帳の確かさ（無い番号は unknown）。 */
export const groundsOf = (id: string): Grounds => (id in GROUNDS ? GROUNDS[id as GroundsId].grounds : "unknown");
