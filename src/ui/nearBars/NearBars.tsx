// ひと目の最高気温の比べ（X1 PR 5c、12/17 渡辺さん 21:09「C で。後、スライダーで時間を変えれるように」）：
// 今日（この日）を真ん中の線にした差の棒。左は低い、右は高い。昨日・先週とは 1〜T 時の最高どうし、明日とは予報どうし（斜線）。
// 差は言葉 1 つ（主語はその日：「1.9℃低い」。符号で言わない、V09）で、1 日の画面の比べの行と同じ（shared/x1/near.ts nearView を両方が使う）。
// スライダーで T（何時までの最高で比べるか）を 1 時から今の時まで変えられる。明日との比べ（予報どうし）は T に関わらない。
import { type ReactNode, useEffect } from "react";
import { addDays } from "../../../shared/dates";
import type { Said } from "../../../shared/said";
import { nearAll, nearView, type NearView } from "../../../shared/x1/near";
import { setNearPick, useNearTime } from "./nearPick";
import type { WeatherStore } from "../../data/store";
import { useX1Hours, x1InputOf } from "../../data/x1/input";
import { nearGapOf } from "../../../shared/insights/nearGap";
import { Slider } from "../kit";
import type { Who } from "../DayBars";
import { SaidText } from "../SaidText";
import { type BarValue, basisSaid, basisValueSaid, degreesSaid, gapHeadSaid, gapLink, type HereDay, hereSaid, nearBasis, nearGapText, nearCaptionSaid, noGapSaid, seenBasis, versusOutlookSaid } from "./barWords";
import { DiffFigure } from "./DiffFigure";
import { upToText } from "../../partText";
import "./nearBars.css";

const ROWS: { who: Who; off: -7 | -1 | 1 }[] = [
  { who: "week", off: -7 },
  { who: "prev", off: -1 },
  { who: "next", off: 1 },
];
export function NearBars({ store, station, date, today, nameOf }: { store: WeatherStore | null; station: string; date: string; today: string; nameOf: (w: Who, plain?: boolean) => string }) {
  // スライダーで選んだ T（この日を開いている間だけ。日を変えたら今の時に戻す）。今の時より先は選べない。
  // 見出しの文も同じ T を読む（nearPick.ts、表示の矛盾の審査 V12）。棒が消えたら時計に戻す。
  const { T, nowT, now } = useNearTime(station, date, today);
  useEffect(() => () => setNearPick(null), []);
  useX1Hours(store, "glance", station, date, today, nowT);
  if (!store) return null;
  const x = x1InputOf(store, station, date, today, now);
  const all = nearAll(x, date, today);
  const views = ROWS.map((r) => ({ ...r, v: nearView(all[[-7, -1, 1, 7].indexOf(r.off)]!, r.off) }));
  // 1〜T 時どうしの比べがあるときだけ、スライダーを出す（過ぎた日どうしは日の最高どうしで、時刻で切らない）。
  const usesT = views.some((r) => r.v.T != null);
  if (views.every((r) => !r.v.vsSeen && !r.v.partnerValue)) return null;
  const here: HereDay = { name: date === today ? "today" : "day", outlook: false };
  const label = (r: (typeof views)[number]) => nameOf(r.who, true);
  const partnerOf = (v: NearView): BarValue | null => (v.partnerValue ? { v: v.partnerValue.v, digits: 1, mark: null } : null);
  const seenOf = (v: NearView): BarValue | null => (v.seenValue ? { v: v.seenValue.v, digits: v.seenValue.digits, mark: v.seenValue.lower ? "atLeast" : null } : null);
  // 真ん中の線の上の値（12/18 案A）：前の日との比べ（1〜T 時か日の最高）の見ている日の側。前の比べが無ければ明日との比べ（予報）の側。
  const seenView = (views.find((r) => r.off < 0 && r.v.seenValue) ?? views.find((r) => r.v.seenValue))?.v;
  // 明日（予報どうし）の行は、比べた今日の予報の値も書く（真ん中の値は 1〜T 時の観測なので、差と合わないように見えた。12/18 渡辺さん ①）。
  const sub = (v: NearView): Said => {
    const seen = v.seenValue && { v: v.seenValue.v, digits: v.seenValue.digits, mark: null };
    if (!v.fc) return basisValueSaid(nearBasis(v), partnerOf(v));
    const own = basisValueSaid({ kind: "forecast" }, partnerOf(v));
    return seen ? versusOutlookSaid(own, here, seen) : own;
  };
  // 差の言葉は 1 日の画面の比べの行と同じ（shared/words/nearGap.ts）。差が出せないときは相手の値か、わけ。
  const spoken = (v: NearView): ReactNode => {
    const partner = partnerOf(v);
    return v.vsSeen ? (
      <>
        <SaidText said={gapHeadSaid(here, v.fc ? "outlook" : "value", gapLink(v.vsSeen.d))} />
        {nearGapText(nearGapOf(v.vsSeen))}
      </>
    ) : (
      <SaidText said={partner ? degreesSaid(partner) : noGapSaid("none")} />
    );
  };
  return (
    <DiffFigure
      id="max"
      caption={<SaidText said={nearCaptionSaid(here, usesT ? T : null)} />}
      here={hereSaid(here)}
      hereValue={seenView ? basisValueSaid(seenBasis(seenView), seenOf(seenView)) : null}
      label={views.map((r) => (
        <>
          {label(r)}（<SaidText said={basisSaid(nearBasis(r.v))} />） {spoken(r.v)}
        </>
      ))}
      rows={views.map((r) => ({
        key: r.who,
        name: label(r),
        sub: sub(r.v),
        d: r.v.vsSeen?.d ?? null,
        // 棒の言葉は 1℃ 未満も数で（「0.9℃高い・ほぼ同じ」、②）。
        word: r.v.vsSeen ? nearGapText(nearGapOf(r.v.vsSeen)) : <SaidText said={noGapSaid(r.v.why ?? "none")} />,
        fc: r.v.fc,
      }))}
    >
      {usesT && nowT > 1 && (
        <div className="nb-t">
          <Slider min={1} max={nowT} step={1} thumbs={[{ value: T, label: "何時までの最高で比べるか", valueText: upToText(T), onChange: (v) => setNearPick({ station, date, T: v }) }]} />
          <span className="nb-t-v">
            <SaidText said={basisSaid({ kind: "upTo", T })} />
          </span>
        </div>
      )}
    </DiffFigure>
  );
}

/** 開いた日の、比べに使う相手の日（試験の読み口）。 */
export const nearBarDates = (date: string) => ROWS.map((r) => addDays(date, r.off));
