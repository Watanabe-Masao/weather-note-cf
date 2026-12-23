// 根拠の台帳（仮の 1 か所。12/23 23:09 渡辺さん「状態と根拠を分けて管理」、23:27「値は根拠とセットで定数になる」）。
// 線や読み方ごとに、根拠の確かさと根拠の場所を決める。どれに当たるかを決めるのはこの台帳で、部品（dayFlow.ts など）は名前を渡すだけ。
// 言葉の層は確かさの名前で言い切りの強さを選ぶ（23:29 渡辺さん「言い方が強すぎる問題も根拠を別で管理することで…」、段は見本で決める）。
// 根拠を性質で 3 つに分ける設計（決める根拠／判定の記録／値の質、設計の 1 枚）が決まったら、ここは「決める根拠」の台帳へ移す。

/** checked＝人が確かめた線、provisional＝仮置き、none＝根拠が無い（言わない）、unknown＝台帳に無い・決められない。 */
export type Grounds = "checked" | "provisional" | "none" | "unknown";

export const FLOW_GROUNDS: Readonly<Record<"run" | "trend", { grounds: Grounds; ref: string }>> = {
  // 連続の 1℃ の線（WORD_BOUNDS.nearSame）。高知 16 年で「1 日の差の 1℃＝よくある」と数えた。場面ごとの重さは未決
  run: { grounds: "provisional", ref: "research/one-degree/README.md" },
  // 傾向の読み方 A の線（TREND_*）。高知の日最高だけで数えた。確かめは「1℃の重さと予報・観測の差を数える」の担当
  trend: { grounds: "provisional", ref: "research/flow-trend/README.md" },
};
