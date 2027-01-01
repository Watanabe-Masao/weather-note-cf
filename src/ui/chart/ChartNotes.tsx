// 日別の図の ⓘ の中身。
import type { ChartMetric } from "../../chartMetrics";

/** What the graph's marks mean, behind the legend's ⓘ: 信頼度 and the item's own notes. */
export function ChartNotes({ lined, metric, range, meanName, spread, feel, mean }: { lined: boolean; metric: ChartMetric; range: string | null; meanName: string; spread: boolean; feel: boolean; mean: boolean }) {
  const notes = [
    range && `棒は${range}まで${mean ? `、白い印は${meanName}` : ""}。`,
    spread && "寒暖差は最高−最低。",
    feel && "肌感は日中（昼前・昼過ぎ・夕方）の平均。",
    metric.under?.some((r) => r.key === "probability") && "降水確率は予報の日だけ、雪は降った日だけ。",
    metric.under?.some((r) => r.key === "gust") && `${lined ? "棒" : "線"}は平均風速、数字は最大瞬間風速。`,
    metric.under?.some((r) => r.key === "sun") && "棒は日射量、数字は日照時間。",
    "予報の日の A・B・C は信頼度。気象庁の予報の日は気象庁の信頼度（確度：A が高い、B がやや高い、C がやや低い）、補完の日は Weather Note がアンサンブルのばらつきから計算した印（気象庁の信頼度ではない）。",
  ].filter(Boolean);
  return (
    <>
      {notes.map((n) => (
        <span key={n as string} className="chart-key-note">
          {n}
        </span>
      ))}
    </>
  );
}
