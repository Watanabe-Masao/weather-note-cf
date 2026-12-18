// ひと目の気温の最低・平均の比べ（12/18 渡辺さん 案A「差の棒にそろえる」、実機 14:53 の写真）：最高（NearBars）と同じ形の差の棒。
// 真ん中の線がこの日（今日ここまで・今日（予報）・この日）で、線の上にその値。相手（先週・昨日・明日）ごとに、差は「その日 − この日」を言葉 1 つで
// （主語はその日：「5.3℃高い」。符号で言わない、V09。前の日の値の棒は「この日 − その日」の符号つきの数で、最高と色の向きが逆だった）。
// 値は日の値の棒と同じ所から読む（src/ui/DayBars.tsx dayBarsOf：予報か・資料不足か・今日ここまでの名前と添え書き）。
// 何時までどうしの比べ（最低・平均の X1）は作らない（12/18 1:43 渡辺さん：X1 を最高の外へ広げる話は段3 のあと）。だからスライダーは無い。
import { formatNumber, roundJma } from "../../../shared/numbers";
import { nearShort } from "../../../shared/insights/day";
import { type DayBarsInput, dayBarsOf, type Who } from "../DayBars";
import { DiffFigure } from "./DiffFigure";
import "./nearBars.css";

const KEY_NAME: Record<string, string> = { min: "最低", temp: "平均" };

/** 差の言葉は最高の差の棒と同じ所で作る（shared/insights/day.ts nearShort の確定の差。1℃ 未満は「ほぼ同じ」）。日の値どうしの差なので確定（fixed）。 */
const wordOf = (d: number) => nearShort({ off: 1, partner: "", T: null, fc: false, partnerValue: null, seenValue: null, vsSeen: { d, kind: "fixed" }, why: null });

export function DayDiffBars(props: DayBarsInput) {
  const { bars, own, note, insOf, digits } = dayBarsOf(props);
  const kName = KEY_NAME[props.valueKey] ?? "";
  const self = bars.find((b) => b.w === "self")!;
  const others = bars.filter((b): b is typeof b & { w: Who } => b.w !== "self");
  if (own == null && others.every((b) => b.v == null)) return null;
  // この日の名前：今日ここまでの観測なら「今日ここまで」（決定 ①）。予報の値なら「（予報）」を添える（今日の平均は予報の行の値で、観測ではない）。
  const here = self.name === "今日ここまで" || !self.fc ? self.name : `${self.name}（予報）`;
  const mark = (w: Who | "self") => (insOf(w) ? "]" : "");
  const rows = others.map((b) => {
    // 資料不足の値からは差を作らない（DS-10・決定 (a)）。値は「]」を添えて見せる。
    const d = own == null || b.v == null || insOf("self") || insOf(b.w) ? null : roundJma(b.v - own, digits);
    const why = b.v == null ? "値が無い" : own == null ? "この日の値が無い" : "資料不足";
    return {
      key: b.w,
      name: props.nameOf(b.w).replace("（予報）", ""),
      sub: b.v == null ? (b.fc ? "予報" : kName) : `${b.fc ? "予報" : kName} ${formatNumber(b.v, digits)}${mark(b.w)}`,
      d,
      word: d == null ? why : wordOf(d),
      fc: b.fc,
    };
  });
  const anyFc = rows.some((r) => r.fc);
  // 今日ここまでの添え書き（このあとの予報、todayLead）。時刻つきの予報の形はそのまま、「このあと下がることがある」の形は主語を言う。
  const tail = note ? (/^\d/.test(note) ? note : `${here}の${kName}は、${note}`) : "";
  const caption = `真ん中の線が${here}の${kName}。左は低い日、右は高い日。${anyFc ? "予報は斜線。" : ""}${tail}`.replace(/。$/, "");
  return (
    <DiffFigure
      id={props.valueKey}
      caption={caption}
      here={here}
      hereValue={own == null ? null : `${formatNumber(own, digits)}${mark("self")}`}
      rows={rows}
      label={[`${here}の${kName} ${own == null ? "値なし" : `${formatNumber(own, digits)}${mark("self")}`}`, ...rows.map((r) => `${r.name}（${r.sub}） ${r.d == null ? r.word : r.word === "ほぼ同じ" ? `${here}とほぼ同じ` : `${here}より ${r.word}`}`)].join("、")}
    />
  );
}
