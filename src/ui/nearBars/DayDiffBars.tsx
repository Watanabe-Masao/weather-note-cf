// ひと目の気温の最低・平均の比べ（12/18 渡辺さん 案A「差の棒にそろえる」、実機 14:53 の写真）：最高（NearBars）と同じ形の差の棒。
// 真ん中の線がこの日（今日ここまで・今日（予報）・この日）で、線の上にその値。相手（先週・昨日・明日）ごとに、差は「その日 − この日」を言葉 1 つで
// （主語はその日：「5.3℃高い」。符号で言わない、V09。前の日の値の棒は「この日 − その日」の符号つきの数で、最高と色の向きが逆だった）。
// 値は日の値の棒と同じ所から読む（src/ui/DayBars.tsx dayBarsOf：予報か・資料不足か・今日ここまでの名前と添え書き）。
// 何時までどうしの比べ（最低・平均の X1）は作らない（12/18 1:43 渡辺さん：X1 を最高の外へ広げる話は段3 のあと）。だからスライダーは無い。
import type { TempKey } from "../../../shared/claims/dayTile";
import { roundJma } from "../../../shared/numbers";
import { num } from "../../design/format";
import { overlayOfficial } from "../../data/official";
import type { WeatherStore } from "../../data/store";
import type { WeatherRow } from "../../../shared/types";
import { nearBarWord } from "../../../shared/insights/day";
import { type DayBarsInput, dayBarsOf, type Who } from "../DayBars";
import { soFarNoteOf } from "../../dayDiff";
import { SaidText } from "../SaidText";
import { type BarValue, barValueSaid, basisValueSaid, dayCaptionSaid, gapHeadSaid, gapLink, type HereDay, hereSaid, hereValueSaid, type NoGap, noGapSaid, versusOutlookSaid } from "./barWords";
import { DiffFigure } from "./DiffFigure";
import "./nearBars.css";

/** 差の言葉は最高の差の棒と同じ所で作る（shared/insights/day.ts nearBarWord。1℃ 未満は「0.9℃高い・ほぼ同じ」）。日の値どうしの差なので確定（fixed）。 */
const wordOf = (d: number) => nearBarWord({ off: 1, partner: "", T: null, fc: false, partnerValue: null, seenValue: null, vsSeen: { d, kind: "fixed" }, why: null });

/** 今日の観測を重ねない日の行（気象庁の予報は重ねる。店の getDay と同じ重ね方：src/data/store.ts withOfficial）。予報の行でなければ null。 */
function forecastRowOf(store: WeatherStore | null, station: string, date: string): WeatherRow | null {
  const r = store?.rawDay(station, date)?.rec?.row;
  return r && r.type === "forecast" ? overlayOfficial(r, store!.officialDay(station, date) ?? undefined) : null;
}

export function DayDiffBars(props: DayBarsInput) {
  const { bars, own, self: selfName, scope, note, insOf, digits } = dayBarsOf(props);
  const key: TempKey = props.valueKey === "min" ? "min" : "temp";
  const self = bars.find((b) => b.w === "self")!;
  const others = bars.filter((b): b is typeof b & { w: Who } => b.w !== "self");
  if (own == null && others.every((b) => b.v == null)) return null;
  // この日の名前：今日ここまでの観測なら「今日ここまで」（決定 ①）。予報の値なら「（予報）」を添える（今日の平均は予報の行の値で、観測ではない）。
  const here: HereDay = { name: selfName, outlook: selfName !== "soFar" && self.fc };
  const valueOf = (w: Who | "self", v: number | null): BarValue | null => (v == null ? null : { v, digits, mark: insOf(w) ? "insufficient" : null });
  const TODAY: HereDay = { name: "today", outlook: false };
  // 明日（予報）とは今日の予報どうしで比べる（12/18 渡辺さん「全部勧めどおり」③、最高の差の棒と同じ）。今日の最低が観測に替わっているときだけ、
  // 観測を重ねない今日の行（forecastRowOf）の予報の値を相手にする。今日の平均や替わっていない最低は、もともと予報の値。
  const swapped = props.date === props.today && !!(props.rowOf(props.date)?.observed as Record<string, unknown> | undefined)?.[props.valueKey];
  const fcRaw = swapped ? num(forecastRowOf(props.store, props.station, props.date)?.[props.valueKey]) : null;
  const ownFc = fcRaw == null ? null : roundJma(fcRaw, digits);
  const rows = others.map((b) => {
    const vsFc = b.w === "next" && ownFc != null;
    const base = vsFc ? ownFc : own;
    // 資料不足の値からは差を作らない（DS-10・決定 (a)）。値は「]」を添えて見せる。
    const d = base == null || b.v == null || insOf("self") || insOf(b.w) ? null : roundJma(b.v - base, digits);
    const why: NoGap = b.v == null ? "none" : own == null ? "noSelf" : "insufficient";
    const value = basisValueSaid(b.fc ? { kind: "forecast" } : { kind: "item", key }, valueOf(b.w, b.v));
    return {
      key: b.w,
      name: props.nameOf(b.w).replace("（予報）", ""),
      // 今日の予報と比べた行は、比べた今日の予報の値も書く（真ん中の値と差が合わないように見えないため、①③）。
      sub: vsFc && b.v != null ? versusOutlookSaid(value, TODAY, { v: ownFc, digits, mark: null }) : value,
      d,
      word: d == null ? <SaidText said={noGapSaid(why)} /> : wordOf(d),
      fc: b.fc,
      vsFc,
    };
  });
  const anyFc = rows.some((r) => r.fc);
  const fcPair = rows.some((r) => r.vsFc);
  // 今日ここまでの添え書き（このあとの予報、src/dayDiff.ts。最低だけ）。時刻つきの予報の形はそのまま、「このあと下がることがある」の形は主語を言う。
  const tail = scope?.target === "soFar" ? (scope.rest?.range ? note : soFarNoteOf(scope, "min")) : null;
  const caption = dayCaptionSaid(here, key, fcPair ? "paired" : anyFc ? "some" : "none", tail);
  const ownValue = valueOf("self", own);
  return (
    <DiffFigure
      id={props.valueKey}
      caption={<SaidText said={caption} />}
      here={hereSaid(here)}
      hereValue={ownValue && barValueSaid(ownValue)}
      rows={rows}
      label={[
        <SaidText said={hereValueSaid(here, key, ownValue)} />,
        ...rows.map((r) => (
          <>
            {r.name}（<SaidText said={r.sub} />） {r.d != null && <SaidText said={r.vsFc ? gapHeadSaid(TODAY, "outlook", gapLink(r.d)) : gapHeadSaid(here, "value", gapLink(r.d))} />}
            {r.word}
          </>
        )),
      ]}
    />
  );
}
