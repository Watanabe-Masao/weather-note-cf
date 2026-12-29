// 予報の履歴 R6：選んだ発表と実績（2026-11-17。12/19 渡辺さん「A ものさしの札 2 枚」で上の段を作り替え）。
// - どの発表か（種類・時刻・何日前か）→ 当たったかの札 2 枚（最高・最低：一言、ものさしの上の予報の点と実績の点、根拠）→ 実績のそろい具合。
// - 下の段：降った時間帯の一言と、時間帯の表（行が「予報」「実績」）。予報は降水確率の数、実績は天気の絵と量。棒は使わない（棒は雨の量に見える）。
//   府県天気予報は4つの時間帯ごと、週間は「1日」で4列をまたぐ1マス。過ぎた時間帯は斜線の空き枠。

import type { OneState } from "../../../shared/claims/fetched";
import { JMA_MAX, JMA_MIN } from "../../../shared/timeBands";
import { WeatherIcon } from "../WeatherIcon";
import { weatherOf } from "../../../shared/ids/weather";
import { isNightAt, shownSunHours } from "../../data/sun";
import type { ReactNode } from "react";
import { type ActualDay, rangedTemps } from "./actual";
import {
  blanksOf,
  hasNumbers,
  hourOf,
  KIND_SHORT,
  leadLabel,
  md,
  type Slot,
  STATE_TEXT,
} from "../../../shared/forecastHistoryModel";
import { Wx } from "./parts";
import { InfoNote } from "../kit";
import { formatNumber } from "../../../shared/numbers";
import type { ActualRange } from "../../../shared/forecastCompare";
import { type ActualValue, hitOf } from "../../../shared/insights/issue";
import { FIGURE } from "../../design/figure";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { PositionFigure } from "../figures/figures";
import { niceScale } from "../figures/scale";
import { axisOf } from "../todayAnswer/tiles";

type Num = { s: string; v?: unknown } | null | undefined;
const numOf = (x: Num) => (x && x.s === "value" ? Number(x.v) : null);
// 予報と実績を並べる所なので、桁をそろえる（小数1桁。11/29 渡辺さん「20 と 20.3 ではなく 20.0」）。
const fmt = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "—" : formatNumber(v, 1));

function Delta({ now, before }: { now: number | null; before: number | null }) {
  if (now == null || before == null || now === before) return null;
  const d = now - before;
  return (
    <small className={`fh-delta ${d > 0 ? "up" : "down"}`}>
      {d > 0 ? `▲${d}` : `▼${-d}`}
    </small>
  );
}

const SLOTS = ["00-06", "06-12", "12-18", "18-24"];

/** しずくの印（降った時間帯）。字の大きさと色に合わせる。 */
function RainDrop() {
  return (
    <svg className="fh-drop" viewBox="0 0 12 12" width="1em" height="1em" aria-hidden>
      <path d="M6 1C6 1 2.2 5.6 2.2 7.9a3.8 3.8 0 0 0 7.6 0C9.8 5.6 6 1 6 1Z" fill="currentColor" />
    </svg>
  );
}

/** 「18-24」を「18〜24時」に。 */
const slotWord = (n: string) => `${Number(n.slice(0, 2))}〜${Number(n.slice(3))}時`;

/**
 * 当たったかの札：一言（shared/insights/issue.ts hitOf と同じ線・同じ言葉）→ ものさしの上の予報（枠の点）と実績（塗りの点）→ 根拠。
 * 実績が無い（今日・先の日）ときは予報の値だけ、予報が無いときは実績の値だけ。どちらも無ければ値なし。
 */
function HitTile({ label, tone, fc, actual, before, between }: { label: string; tone: string; fc: number | null; actual: ActualValue | null; before: number | null; between?: string }) {
  const lo = actual == null ? null : typeof actual === "number" ? actual : actual.lo;
  const hi = actual == null ? null : typeof actual === "number" ? actual : actual.hi;
  const span = axisOf([fc, lo, hi], 1);
  const ruled = span ? niceScale(span.lo - 0.5, span.hi + 0.5, 4) : null;
  const word = fc != null && actual != null ? hitOf(actual, fc) : null;
  const figure = ruled ? <PositionFigure size="m" color={tone} scale={ruled.scale} unit={UNIT.temp} target={lo} targetTo={hi} compare={fc} label={`${label}の予報と実績`} /> : undefined;
  const basis = <HitBasis fc={fc} lo={lo} hi={hi} between={between} />;
  if (word)
    return (
      <FactCard
        tone={tone}
        label={label}
        answer={
          <span className="fh-hit-say">
            {word.near ? (
              "ほぼ予報どおり"
            ) : word.near === null ? (
              "予報どおりか言い切れません"
            ) : (
              <>
                予報より{" "}
                <span className="fh-hit-d">
                  <b>
                    {word.abs}
                    {UNIT.temp}
                  </b>{" "}
                  {word.dir}
                </span>
              </>
            )}
          </span>
        }
        figure={figure}
        basis={basis}
      />
    );
  const one = fc ?? lo;
  return (
    <FactCard
      tone={tone}
      label={label}
      answer={fmt(one)}
      unit={UNIT.temp}
      none={one == null}
      delta={fc != null ? <Delta now={fc} before={before} /> : null}
      figure={figure}
      basis={one == null ? undefined : basis}
    />
  );
}

/** 根拠の行：○＝予報（図の枠の点）、●＝実績（図の塗りの点、幅のときは帯）。無い側は書かない。幅のときは、何と何ではさんだか。 */
function HitBasis({ fc, lo, hi, between }: { fc: number | null; lo: number | null; hi: number | null; between?: string }) {
  const wide = lo != null && hi != null && lo !== hi;
  return (
    <span className="fh-hit-basis">
      {fc != null && <span data-side="fc">○ 予報 {fmt(fc)}</span>}
      {lo != null && (
        <span data-side="actual">
          ● 実績 {fmt(lo)}
          {wide && `〜${fmt(hi)}`}
        </span>
      )}
      {wide && between && <span data-side="between">{between}</span>}
    </span>
  );
}

/** 実績の時間ごとの値が 24 時間そろわないときの一言（FH-01）。 */
export function actualLead(when: "past" | "today" | "ahead", state: OneState, lastHour: number | null, count: number): string {
  if (when === "today") return lastHour != null ? `${lastHour}時まで` : state === "loading" ? "読み込み中" : "観測はこれから";
  if (state === "loading") return "読み込み中";
  if (state === "failed") return "時間ごとの値を取れませんでした";
  if (count > 0) return `${count}時間分（欠けあり）`;
  return "時間ごとの記録はありません";
}

/** 時間帯（6 時間ずつ）ごとの雨の実績。full は、6 時間の雨の値がそろったか（値の無い時間を 0 と数えて「雨の観測なし」と言わない）。 */
export const rainSlots = (hours: ActualDay["hours"]) =>
  [0, 1, 2, 3].map((c) => {
    const hs = hours.filter((x) => x.h > c * 6 && x.h <= c * 6 + 6);
    return { full: hs.length === 6 && hs.every((x) => x.precip != null), sum: Math.round(hs.reduce((t, x) => t + (x.precip ?? 0), 0) * 10) / 10 };
  });

export function SplitHeader({
  s,
  slots,
  day,
  a,
  aPrev,
  ranges = null,
  dayIcon,
  station,
  hoursState = "ready",
  when = "past",
}: {
  s: Slot;
  slots: Slot[];
  day: string;
  /** 実績の時間ごとの値の状態（S-03 と同じ分け方、src/data/dayStates.ts）。「まだ」の代わりに、わけを言う（FH-01）。 */
  hoursState?: OneState;
  /** この日が今日か（今日は「N時まで」、過ぎた日は欠けたわけ）。 */
  when?: "past" | "today" | "ahead";
  a: ActualDay | null | undefined;
  /** 前の日の実績（朝の最低 0〜9時 の 0時の値＝前の日の24時の値のため） */
  aPrev?: ActualDay | null;
  /** 予報と比べる実績（shared/forecastCompare.ts actualRange）。渡さなければ、毎正時の値だけ（前の作り）。 */
  ranges?: { max: ActualRange; min: ActualRange } | null;
  /** 実績の日の天気の絵（アプリの日の表の天気、DayWeatherIcon） */
  dayIcon?: ReactNode;
  /** 天気の絵の夜（日の入りから日の出まで）を、その日・その地点の太陽で決める。 */
  station?: string;
}) {
  // 3時間ごとの天気の絵の昼・夜：区切りの真ん中の時刻が日の出より前か日の入りより後なら夜の絵（2026-11-30。いままでは 6時・18時で固定）。
  const sunH = shownSunHours(day, station ?? null);
  const ok = s.state === "ok" && !!s.values;
  const blanks = ok ? blanksOf(s) : [];
  const v = s.values;
  const i = slots.indexOf(s);
  const prev =
    !ok || s.lead === 0
      ? null
      : (slots
          .slice(0, i)
          .reverse()
          .find((p) => p.kind === s.kind && p.state === "ok" && p.values) ??
        null);
  const mx = ok ? numOf(v!.max) : null;
  const mn = ok ? numOf(v!.min) : null;
  const rel =
    ok && s.kind === "VPFW50" && v!.reliability?.s === "value"
      ? String(v!.reliability.v)
      : null;
  const hours = a?.hours ?? [];
  const done = hours.length >= 24;
  // 予報と同じ範囲の実績（要件 R4「気温の範囲」）：府県天気予報は 最高（9〜18時）・最低（0〜9時）を
  // 1時間ごとの値（毎正時）から数え直す。週間は 0〜24時（日最高・日最低）のまま。
  const ranged = s.kind === "VPFD51";
  const plain = rangedTemps(s.kind, a ?? null, aPrev ?? null);
  // 府県の時間帯の実績は、毎正時の値と日の値ではさんだ幅（12/20 段階 3）。資料不足・食い違う値は実績にしない。
  const valueOf = (r: ActualRange): ActualValue | null => (r.state === "exact" ? r.v : r.state === "bounded" ? { lo: r.lo, hi: r.hi } : null);
  const aMax: ActualValue | null = ranges ? valueOf(ranges.max) : plain.max;
  const aMin: ActualValue | null = ranges ? valueOf(ranges.min) : plain.min;
  const poor = !!ranges && [ranges.max, ranges.min].some((r) => r.state === "unknown" && r.reason === "insufficient-quality");

  // どこで降ったかの一言は、4 つともそろったときだけ言う。
  const rains = rainSlots(hours);
  const wet = rains.every((r) => r.full) ? SLOTS.filter((_, c) => rains[c].sum > 0) : null;

  return (
    <div className="fh-split">
      {/* どの発表か：種類・発表の時刻・何日前か（上の表や一覧で選んだ発表）。 */}
      <div className="fh-split-meta fh-which">
        <span className="fh-split-pic">{ok ? <Wx s={s} size={FIGURE.issueTable.icon} /> : null}</span>
        <span className={`fh-kchip ${s.kind}`}>{KIND_SHORT[s.kind]}</span>
        <span>
          {md(s.at.slice(0, 10))} {hourOf(s.at)}時
        </span>
        <span className="fh-lead">{leadLabel(s.lead)}</span>
        {rel && <span className="fh-lead">信頼度{rel}</span>}
        {!ok && <span className="fh-focus-state">{STATE_TEXT[s.state]}</span>}
        {/* 空欄の理由（2026-11-19）：取り損ねたのではなく、この発表にもともと無い値。府県天気予報の明後日は天気だけ */}
        {ok && blanks.length > 0 && (
          <InfoNote
            className="fh-blanks"
            more={blanks.map((b) => (
              <span key={b.item} className="fh-blank">
                {b.item}：{b.reason}
              </span>
            ))}
          >
            {!hasNumbers(s)
              ? s.kind === "VPFD51" && s.lead >= 2
                ? "降水確率・気温は無い発表（明後日は天気だけ）"
                : "降水確率・気温は無い発表"
              : `空欄の理由（${blanks.length}）`}
          </InfoNote>
        )}
      </div>
      {/* 当たったか（12/19 渡辺さん「A ものさしの札 2 枚」）：一言 → ものさしの上の予報（枠の点）と実績（塗りの点）→ 根拠。
          実績は、予報と同じ範囲の値（府県：最高 9〜18時・最低 0〜9時、週間：1 日）。 */}
      <div className="fh-hit">
        <HitTile label={ranged ? JMA_MAX.label : "最高気温"} tone={DATA.hot} fc={mx} actual={a ? aMax : null} before={prev?.values ? numOf(prev.values.max) : null} between="毎正時の最高〜日の最高" />
        <HitTile label={ranged ? JMA_MIN.label : "最低気温"} tone={DATA.cold} fc={mn} actual={a ? aMin : null} before={prev?.values ? numOf(prev.values.min) : null} between="日の最低〜毎正時の最低" />
      </div>
      <div className="fh-split-meta fh-actual-meta">
        {dayIcon && <span className="fh-split-pic">{dayIcon}</span>}
        <span className="fh-kchip actual">実績</span>
        <span>{md(day)}</span>
        {/* 実績のそろい具合（FH-01）：「まだ」は使わない（shared/availability.ts の予約の言葉）。今日は「N時まで」、
            過ぎた日は、読み込み中・取れなかった・時間が欠けた・記録が無い、を分けて言う。 */}
        {!done && <span className="fh-lead">{actualLead(when, hoursState, hours.length ? hours[hours.length - 1].h : null, hours.length)}</span>}
        {/* 値が無いわけ（2026-11-19）：今日はその範囲がまだ終わっていない。過ぎた日は時間ごとの値がそろわない */}
        {poor && <span className="fh-lead">資料不足の値があるので、予報とは比べません</span>}
        {!done && a && aMax == null && (
          <span className="fh-lead">
            {when === "today" ? (ranged ? "最高（9〜18時）は18時まで決まらない" : "最高はその日が終わるまで決まらない") : "最高は時間ごとの値がそろわず決められない"}
          </span>
        )}
      </div>

      {wet && <p className="fh-wet">{wet.length ? <>降ったのは <b>{wet.map(slotWord).join("・")}</b></> : "どの時間帯も雨の観測なし"}</p>}
      {/* 時間帯の表：行が予報と実績、列が時間帯 */}
      <div className="fh-ctab">
        <span className="rh" />
        {SLOTS.map((n) => (
          <span key={n} className="h">
            {n}
          </span>
        ))}

        {/* 予報 */}
        <span className="rh fc">予報</span>
        {ok && s.kind === "VPFW50" ? (
          <span className="c span4">
            <small>日降水確率</small>{" "}
            {numOf(v!.popDay) == null ? "---" : `${numOf(v!.popDay)}%`}
            <Delta
              now={numOf(v!.popDay)}
              before={prev?.values ? numOf(prev.values.popDay) : null}
            />
          </span>
        ) : ok && !v!.wx3 ? (
          // 3時間ごとの天気が無い発表（取り込んだ記録など）：その日の天気の絵を1つ、4列をまたいで。
          // 降水確率は6時間ごとのまま。作った値は入れない。
          <span className="c span4 dayw">
            <Wx s={s} size={18} />
            <span className="pops">
              {[0, 1, 2, 3].map((c) => {
                const q = v!.pop6?.[c];
                const p = numOf(q);
                const past =
                  q === null ||
                  q === undefined ||
                  (s.lead === 0 && p == null && c * 6 <= hourOf(s.at));
                const b = prev?.values?.pop6
                  ? numOf(prev.values.pop6[c])
                  : null;
                return (
                  <span
                    key={c}
                    className={`${past ? "past" : ""}${p != null && b != null && p !== b ? " ch" : ""}`}
                  >
                    {past ? "" : p == null ? "---" : `${p}%`}
                    <Delta now={p} before={b} />
                  </span>
                );
              })}
            </span>
          </span>
        ) : ok ? (
          [0, 1, 2, 3].map((c) => {
            const q = v!.pop6?.[c];
            const p = numOf(q);
            const past =
              q === null ||
              q === undefined ||
              (s.lead === 0 && p == null && c * 6 <= hourOf(s.at));
            const b = prev?.values?.pop6 ? numOf(prev.values.pop6[c]) : null;
            const w = v!.wx3 ? [v!.wx3[c * 2], v!.wx3[c * 2 + 1]] : null;
            return (
              <span
                key={c}
                className={`c fc3${past ? " past" : ""}${p != null && b != null && p !== b ? " ch" : ""}`}
              >
                {/* 3段を固定：絵・値・前の発表からの変化。どの列も同じ高さに並ぶ */}
                <span className="icons">
                  {!past &&
                    w &&
                    w.map((t, k) =>
                      t ? (
                        <WeatherIcon
                          key={k}
                          wx={weatherOf(t)}
                          size={16}
                          night={isNightAt((c * 2 + k) * 3 + 1.5, sunH)}
                        />
                      ) : (
                        <span key={k} className="w-none" />
                      ),
                    )}
                </span>
                <span className="v">
                  {past ? "" : p == null ? "---" : `${p}%`}
                </span>
                <span className="d">
                  <Delta now={p} before={b} />
                </span>
              </span>
            );
          })
        ) : (
          <span className="c span4 past" />
        )}

        {/* 実績 */}
        <span className="rh ac">実績</span>
        {[0, 1, 2, 3].map((c) => {
          const { full, sum } = rains[c];
          const w = [c * 6 + 3, c * 6 + 6].map(
            (h) => hours.find((x) => x.h === h)?.wx ?? null,
          );
          return (
            <span
              key={c}
              className={`c${full ? "" : " past"}${full && sum > 0 ? " ch wet" : ""}`}
            >
              {full && (
                <span className="icons">
                  {w.map((t, k) =>
                    t ? (
                      <WeatherIcon
                        key={k}
                        wx={weatherOf(t)}
                        size={16}
                        night={
                          c * 6 + (k + 1) * 3 <= 6 || c * 6 + (k + 1) * 3 > 18
                        }
                      />
                    ) : (
                      <span key={k} className="w-none" />
                    ),
                  )}
                </span>
              )}
              {/* 降った時間帯は、しずくの印と雨の色（棒は使わない）。降らなかった時間帯は量の数だけ。 */}
              {full && (
                <span className="fh-rain-v">
                  {sum > 0 && <RainDrop />}
                  {`${fmt(sum)}mm`}
                </span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
