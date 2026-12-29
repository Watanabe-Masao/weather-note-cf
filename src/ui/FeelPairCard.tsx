// 「比べる」のまとめの、体感が変わったわけの札（2026-12-29 渡辺さんの札「「比べる」から作る」）：選んだ 2 日の同じ時間帯どうしの体感温度の差を、日差し・風・気温・湿度に分ける。
// 札の本体と文は「今日」のページの札と同じ（src/ui/today/FeelReason.tsx の FeelCard）。ここは、どの 2 日を比べるかを渡すだけ。
import { presetOf } from "../compare";
import { useFeelPair } from "../data/useFeelPair";
import { FEEL_STATION, FeelCard } from "./today/FeelReason";

export function FeelPairCard({ station, base, target, today }: { station: string; base: string | null; target: string; today: string }) {
  // まだ来ていない日は出さない：わけは、観測がそろってから言う物なので
  if (station !== FEEL_STATION || !base || base === target || base > today || target > today) return null;
  // 日を替えたら、押していた時間帯を忘れて、その 2 日の一言から
  return <Pair key={`${base}/${target}`} station={station} base={base} target={target} today={today} />;
}

function Pair({ station, base, target, today }: { station: string; base: string; target: string; today: string }) {
  const { answer, waiting } = useFeelPair(station, base, target, today);
  return <FeelCard answer={answer && { same: answer.reason }} waiting={waiting} pair={presetOf(target, base) ?? "custom"} refused={answer?.refused ?? null} />;
}
