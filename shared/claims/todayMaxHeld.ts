// 今日の最高の予報が、今日ここまでの観測に越えられていないか（12/23 札の言葉の骨格の外部レビュー 必須 4）。
// 「明日の最高気温は、今日より X℃ 高くなる予報」（shared/words/maxNear.ts の明日と今日）は、今日の側に今日の予報の最高を使う。
// 今日の観測がその予報を越えたあとは、今日の本当の最高は予報より高いので、古い予報との差で「高くなる」と言うと事実とずれる
// （DS-06「観測が予報に届いたら観測に替える」）。言葉の層は引き算しないので、越えたかはここで決め、言葉は答えだけを読む。
//
// 意味の契約（数-1）：
//   入力：今日と昨日の比べ（soFar、今日の側＝今日 T 時までの観測の最高）と、明日と今日の比べ（ahead、今日の側＝今日の予報の最高）。
//   答え（3 つ）：
//     held     今日ここまでの観測が予報以下（見せる桁で比べる。maxFlow の soFar.notAbove と同じ比べ）。今日の観測がまだ無い（none）も
//              ここに入れる：越えたと示す観測が無いので、今までどおり予報どうしで言う。
//     exceeded 今日ここまでの観測が予報を越えた。
//     unknown  予報か観測が読み込み中・断られた、観測が観測でない、など決められない。
//   未明の最高（前の日の暖かさが残った 0〜9 時の値）で越えた日も exceeded にする。言わない側に倒れるだけで、言い過ぎにはならない。
//   越えたあとの言い方（「明日は今日より低い予報」と確かに言える日）は、新しい言葉なのでここでは作らない。
import type { Compared } from "../x1/question";
import { shownDiff } from "../x1/question";
import type { X1Value } from "../x1/types";

export type TodayMaxHeld = "held" | "exceeded" | "unknown";

const todayObserved = (soFar: Compared): X1Value | "none" | null => {
  if (soFar.state === "ok") return soFar.later;
  const g = soFar.later;
  if (g.state === "ok") return g.value;
  return g.state === "none" ? "none" : null;
};

/** 今日の最高の予報が今日ここまでの観測に越えられていないか。soFar は今日と昨日、ahead は明日と今日の比べ。 */
export function todayMaxHeld(soFar: Compared, ahead: Compared): TodayMaxHeld {
  if (ahead.state !== "ok") return "unknown";
  if (soFar.q.later !== ahead.q.earlier) return "unknown";
  const s = todayObserved(soFar);
  if (s === "none") return "held";
  if (s == null || s.knowing.how !== "observed") return "unknown";
  const t = ahead.earlier;
  if (t.knowing.how !== "forecast") return "unknown";
  return heldBy(t, s);
}

/** 今日の予報 fc が、今日ここまでの観測 seen に越えられていないか（見せる桁で比べる）。 */
export const heldBy = (fc: Pick<X1Value, "knowing">, seen: Pick<X1Value, "knowing">): "held" | "exceeded" => (shownDiff(fc, seen).d >= 0 ? "held" : "exceeded");
