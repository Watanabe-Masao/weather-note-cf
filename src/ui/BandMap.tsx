// 肌感マップ (spec 4.6–4.7): a summary of the target day (with where it differs most from the
// comparison day) and one map of 肌感 — seven days × the five 時間区分 朝・日中・昼・夕方・夜 — with the
// comparison day as a strip in every cell. Opened from a 肌感 bar.

import { type CSSProperties, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { dayRangeOf } from "../../shared/claims/dayRange";
import { addDays } from "../../shared/dates";
import { formatNumber, roundJma } from "../../shared/numbers";
import { clockOf, dayParts, PARTS } from "../../shared/dayParts";
import { hoursOf } from "../../shared/timeBands";
import { sunshineRadiation } from "../../shared/mrt";
import { type Band, type FeelSettings, describe, feelOf, hourlyBands, radiationOf, spread } from "../../shared/feel";
import { dayTone, weekdayOf } from "../../shared/holidays";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../data/store";
import { feelOn } from "../feelSeason";
import { BandTrend } from "./BandTrend";
import { useDrumPan } from "./useDrumPan";
import { CloseIcon } from "./icons";
import { DayLabel, IconButton, SectionHead, Segmented } from "./kit";
import { monthDay, num } from "../design/format";
import { bandsFor, FeelContext, legendOf, levelColor, levelName } from "./FeelBar";
import { feelFillLook } from "../design/tokens";

interface Props {
  store: WeatherStore | null;
  station: string;
  target: string;
  partner: (date: string) => string | null;
  /** Swipe the map sideways to move the target day. */
  onStep?: (days: number) => void;
}

/** "6:39–8:49": when a band runs that day at the station (by the sun, shared/dayParts.ts). */
/** A cell's fill and its inner edge (肌感の塗り, feelFillLook). */
const cellLook = (color: string) => feelFillLook(color) as CSSProperties;

export const bandSpan = (date: string, station: string, band: number) => {
  const w = dayParts(date, station)[band];
  return `${clockOf(w.from)}–${clockOf(w.to)}`;
};

/** Days drawn past each side, so a drag (or a flick of up to four days) never shows a gap. */
const BUFFER = 4;
const DRUM = Array.from({ length: 7 + 2 * BUFFER }, (_, i) => i - 3 - BUFFER);
/** Whole degrees with a sign, rounded first so a small difference reads "±0", never "−0". */
const signed = (v: number) => {
  const r = roundJma(v, 0);
  return r === 0 ? "±0" : `${r > 0 ? "+" : "−"}${Math.abs(r)}`;
};

/** Per-band difference a − b in 肌感（日なた/日かげ）, null where either side is missing. */
function bandDiffs(a: Band[] | null, b: Band[] | null): (number | null)[] {
  // The difference of the values as shown (whole numbers), so 17 and 21 read −4, never −5.
  return PARTS.map((_, i) => (a?.[i]?.feel != null && b?.[i]?.feel != null ? roundJma(a[i].feel!, 0) - roundJma(b[i].feel!, 0) : null));
}

function useExactBands(store: WeatherStore | null, station: string, date: string | null): Band[] | null {
  const settings = feelOn(store, station, date, useContext(FeelContext));
  if (!date) return null;
  const hours = store?.getHours(station, date);
  return hours?.state === "ready" && hours.rows.length ? hourlyBands(hours.rows, settings, station) : null;
}

function Summary({ store, station, target, partner }: Props) {
  const settings = useContext(FeelContext);
  const name = settings.sun ? "肌感（日なた）" : "肌感（日かげ）";
  const today = useExactBands(store, station, target);
  const before = useExactBands(store, station, addDays(target, -1));
  const compare = useExactBands(store, station, partner(target));
  const fallback = today ? null : bandsFor(store, station, target, feelOn(store, station, target, settings));
  const shown = today ?? fallback?.bands ?? null;
  const phrase = shown ? describe(shown) : null;
  const feelSpread = shown ? spread(shown) : null;
  // The air-temperature spread is the day's 最高−最低, the same as the table's 寒暖差.
  const dayRow = store?.getDay(station, target).row;
  const tempSpread = dayRangeOf(num(dayRow?.max), num(dayRow?.min));

  const diffRow = (label: string, diffs: (number | null)[]) =>
    diffs.some((d) => d != null) && (
      <p className="band-diff">
        <span className="band-diff-label">{label}</span>
        {PARTS.map((b, i) => (
          <span key={b.id} className={diffs[i] == null || Math.round(diffs[i]!) === 0 ? "muted" : Math.abs(diffs[i]!) >= 3 ? "big" : ""}>
            {b.label} {diffs[i] == null ? "—" : signed(diffs[i]!)}
          </span>
        ))}
      </p>
    );

  // Where the two days differ most: the one line to read first.
  // Read in whole degrees, as the rows below show them.
  const vs = bandDiffs(today, compare).map((d) => (d == null ? null : Math.round(d)));
  const known = vs.filter((d): d is number => d != null);
  let most = -1;
  vs.forEach((d, i) => {
    if (d != null && (most < 0 || Math.abs(d) > Math.abs(vs[most]!))) most = i;
  });
  const same = known.length > 1 && known.every((d) => d === known[0]);

  return (
    <div className="band-summary">
      <p className="band-phrase">
        {phrase ?? "データを取得中…"}
        {!today && phrase && <small>（日別の値からの目安）</small>}
      </p>
      {feelSpread != null && (
        <p className="band-spread">
          寒暖差（{name}） <b>{formatNumber(feelSpread, 0)}</b>
          {tempSpread != null && <small>　寒暖差（気温） {formatNumber(tempSpread, 1)}℃</small>}
        </p>
      )}
      {most >= 0 && vs[most] !== 0 && !same && (
        <p className="band-most">
          比較日といちばん違うのは
          <b>
            {PARTS[most].label}（{signed(vs[most]!)}）
          </b>
        </p>
      )}
      {most >= 0 && (vs[most] === 0 || same) && (
        <p className="band-most">
          {vs[most] === 0 ? (
            "どの時間区分も比較日と同じ（1℃ 単位）"
          ) : (
            <>
              どの時間区分も比較日より
              <b>{signed(vs[most]!)}</b>
            </>
          )}
        </p>
      )}
      {diffRow("前日比", bandDiffs(today, before))}
      {diffRow("比較日比", bandDiffs(today, compare))}
    </div>
  );
}

interface Selected {
  date: string;
  partner: string | null;
  band: number;
}

type Column = { date: string | null; state: string; bands: Band[] | null; estimate: boolean };

/**
 * Each day: the exact five bands from the hours; until then (or for forecast days without enough
 * hours) the same estimate the table shows, spread over the bands (朝・夜 from the low, the day from the high).
 */
function columnOf(store: WeatherStore | null, station: string, date: string | null, base: FeelSettings): Column {
  if (!date) return { date, state: "none", bands: null, estimate: false };
  const settings = feelOn(store, station, date, base); // the day's boundaries (#111)
  const hours = store?.getHours(station, date);
  const state = hours?.state ?? "empty";
  const exact = state === "ready" && hours!.rows.length ? hourlyBands(hours!.rows, settings, station) : null;
  if (exact && exact.some((b) => b.feel != null)) return { date, state, bands: exact, estimate: false };
  const est = bandsFor(store, station, date, settings);
  if (est && !est.exact) {
    const [low, high, late] = est.bands;
    return { date, state: "ready", bands: [low, high, high, high, late], estimate: true };
  }
  return { date, state, bands: exact, estimate: false };
}

/**
 * One map for both days: each cell is the target day's band (its colour and value), with the
 * comparison day's band as a strip along the bottom (its colour and value, smaller).
 */
function MapGrid({
  targets,
  partner,
  store,
  station,
  selected,
  onSelect,
}: {
  targets: string[];
  partner: (date: string) => string | null;
  store: WeatherStore | null;
  station: string;
  selected: Selected | null;
  onSelect: (s: Selected) => void;
}) {
  const settings = useContext(FeelContext);
  const cols = targets.map((d) => ({ a: columnOf(store, station, d, settings), b: columnOf(store, station, partner(d), settings) }));
  const mid = Math.floor(targets.length / 2);

  const half = (c: Column, b: number, side: "a" | "b") => {
    const cell = c.bands?.[b];
    const cls = `bm-${side}${c.estimate ? " estimate" : ""}${cell && cell.source !== "actual" ? " forecast" : ""}`;
    if (!c.date) return <span className={cls + " none"} />;
    if (c.state === "empty") return <span className={cls + " none"}><span className="skeleton" /></span>;
    if (c.state === "error" || !cell || cell.feel == null) return <span className={cls + " none"}>—</span>;
    return (
      <span className={cls} style={cellLook(levelColor(cell.level!, settings.scale))}>
        {side === "a" ? <b>{formatNumber(cell.feel, 0)}</b> : <small>{formatNumber(cell.feel, 0)}</small>}
      </span>
    );
  };

  return (
    <div className="band-map" role="table" aria-label="肌感マップ（対象日と比較日）" style={{ "--bm-days": targets.length } as CSSProperties}>
      <span className="band-map-corner" aria-hidden="true" />
      {cols.map(({ a, b }, i) => (
        <span key={"h" + i} className={`band-map-date bm-day${i === mid ? " center" : ""}`}>
          {a.date ? monthDay(a.date) : "—"}
          <small className={a.date ? `tone-${dayTone(a.date)}` : undefined}>{a.date ? weekdayOf(a.date) : ""}</small>
          {/* The comparison date only when it reads differently (前年同日 would repeat "11/8"). */}
          {b.date && monthDay(b.date) !== (a.date ? monthDay(a.date) : "") && <em className={`tone-${dayTone(b.date)}`}>{monthDay(b.date)}</em>}
        </span>
      ))}
      {PARTS.map((band, bi) => [
        <span key={band.id} className="band-map-label">
          {/* 「夜のはじめ」は名前の列（38px）に1行で入らないので、「夜の／はじめ」で折る（2026-11-30）。 */}
          {band.label === "夜のはじめ" ? (
            <>
              夜の
              <br />
              はじめ
            </>
          ) : (
            band.label
          )}
          {/* The middle day's times: the days around it differ by a minute or two. */}
          {/* Start and end on their own lines: the pair on one line is wider than the label column. */}
          {targets[mid] &&
            (() => {
              const [from, to] = bandSpan(targets[mid], station, bi).split("–");
              return (
                <small>
                  {from}
                  <br />–{to}
                </small>
              );
            })()}
        </span>,
        ...cols.map(({ a, b }, i) => {
          const ca = a.bands?.[bi];
          const cb = b.bands?.[bi];
          const isSelected = selected?.date === a.date && selected.band === bi;
          const pickable = !!a.date && a.state !== "error" && (!a.estimate || !b.estimate);
          const diff = ca?.feel != null && cb?.feel != null ? roundJma(ca.feel, 0) - roundJma(cb.feel, 0) : null;
          if (a.state === "error")
            return (
              <button key={bi + "-" + i} className="band-cell bm-day error" onClick={() => a.date && store?.retryDay(station, a.date)}>
                ×
              </button>
            );
          return (
            <button
              key={bi + "-" + i}
              className={["band-cell bm-day", i === mid ? "center" : "", isSelected ? "selected" : ""].join(" ")}
              disabled={!pickable}
              onClick={() => a.date && onSelect({ date: a.date, partner: b.date, band: bi })}
              aria-label={`${a.date} ${band.label} 対象 ${ca?.feel != null ? `${levelName(ca.level!, settings.scale)} ${formatNumber(ca.feel, 0)}` : "なし"}、比較 ${
                cb?.feel != null ? `${levelName(cb.level!, settings.scale)} ${formatNumber(cb.feel, 0)}` : "なし"
              }${diff != null ? `、差 ${signed(diff)}` : ""}`}
            >
              {half(a, bi, "a")}
              {half(b, bi, "b")}
            </button>
          );
        }),
      ])}
    </div>
  );
}

function DetailTable({
  store,
  station,
  date,
  band,
  title,
  year = false,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  band: number;
  title: string;
  year?: boolean;
}) {
  const settings = useContext(FeelContext);
  const hours = hoursOf(dayParts(date, station)[band]);
  const rows = (store?.getHours(station, date).rows ?? []).filter((r) => hours.includes(r.n));
  const fmt = (v: unknown, d = 1) => (typeof v === "number" && Number.isFinite(v) ? formatNumber(v, d) : "—");
  return (
    <>
      <p className="band-detail-day">
        {title} <DayLabel date={date} year={year} />
      </p>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              <th>時刻</th>
              <th>{settings.sun ? "日なた" : "日かげ"}</th>
              <th>気温</th>
              <th>湿度</th>
              <th>風速</th>
              <th>日射</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r: WeatherRow) => {
              const solar = radiationOf(r);
              const feel = feelOf(r.temp, r.humidity, r.wind, r.type === "forecast", settings, sunshineRadiation(r, station));
              return (
                <tr key={r.n}>
                  <td>{r.n}時</td>
                  <td>{fmt(feel)}</td>
                  <td>{fmt(r.temp)}</td>
                  <td>{fmt(r.humidity, 0)}</td>
                  <td>{fmt(r.wind)}</td>
                  <td>{solar == null ? "—" : formatNumber(solar, 0)}</td>
                  <td className="muted">{r.type === "forecast" ? "予報" : (r.origin as Record<string, string> | undefined)?.solar === "forecast" || r.solarSource === "forecast" ? "実績＊" : "実績"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="muted">時間ごとの値はまだありません（日別の値からの目安）。</p>
      )}
    </>
  );
}

function Detail({ store, station, selected, onClose }: { store: WeatherStore | null; station: string; selected: Selected; onClose: () => void }) {
  const band = PARTS[selected.band];
  return (
    <div className="band-detail">
      <header>
        <b>
          {band.label}
          <small className="muted"> {bandSpan(selected.date, station, selected.band)}</small>
        </b>
        <IconButton size="sm" label="時刻ごとの値を閉じる" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </header>
      <DetailTable store={store} station={station} date={selected.date} band={selected.band} title="対象日" />
      {selected.partner && <DetailTable store={store} station={station} date={selected.partner} band={selected.band} title="比較日" year={selected.partner.slice(0, 4) !== selected.date.slice(0, 4)} />}
      <p className="muted">単位：℃・%・m/s・W/㎡。＊日射は予報の値で補った値。</p>
    </div>
  );
}

/**
 * The map's drum (#151: 日を横に並べるものはドラム): the days follow the finger as in the table and the
 * daily graph, and settle on whole days. Fifteen days are drawn; the seven in the middle show, the
 * ones that slide out pass under the label column (left) or the edge (right).
 */
function DrumArea({ onStep, children }: { onStep?: (days: number) => void; children: (step: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const label = parseFloat(cs.getPropertyValue("--bm-label")) || 38;
      const gap = parseFloat(cs.getPropertyValue("--bm-gap")) || 3;
      setStep((el.clientWidth - label - gap * 7) / 7 + gap);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pan = useDrumPan(ref, step, onStep);
  return (
    <div ref={ref} className="bm-drum" style={{ "--bm-step": `${step}px`, "--bm-pan": pan.style.transform, "--bm-ease": pan.style.transition } as CSSProperties}>
      {step > 0 && children(step)}
      {/* The selected day's frame stays put while the days pass under it, as in the table and the
          daily graph (the frame marks a place, not a day). */}
      {step > 0 && <span className="bm-center-frame" aria-hidden />}
    </div>
  );
}

/** The 肌感 steps of the chosen scale: the colours behind every 肌感 view. */
function LevelLegend() {
  const settings = useContext(FeelContext);
  return (
    <p className="feel-legend">
      {legendOf(settings.scale).map(({ label, color }) => (
        <span key={label}>
          <i style={{ background: color }} />
          {label}
        </span>
      ))}
    </p>
  );
}

export function BandMap(props: Props) {
  const { store, station, target, partner } = props;
  const [selected, setSelected] = useState<Selected | null>(null);
  const [view, setView] = useState<"map" | "trend">("map");
  const onStep = props.onStep;
  const drumDays = DRUM.map((n) => addDays(target, n));
  const p = partner(target);
  const partnerYear = p && p.slice(0, 4) !== target.slice(0, 4) ? p.slice(0, 4) : null;
  return (
    <div className="band-face">
      <Summary {...props} />
      {/* The days and their parts under one head (#151: まとまりは見出しの線で区切る), the view's switch on its right. */}
      <SectionHead title="時間区分ごとの肌感">
        <Segmented
          label="表示"
          value={view}
          options={[
            { id: "map", label: "マップ" },
            { id: "trend", label: "推移" },
          ]}
          onChange={setView}
        />
      </SectionHead>
      {view === "map" ? (
        <>
          <DrumArea onStep={onStep}>
            {() => <MapGrid targets={drumDays} partner={partner} store={store} station={station} selected={selected} onSelect={setSelected} />}
          </DrumArea>
          {/* Legend right under the map, in the map's own marks. */}
          <p className="line-legend map-legend">
            <span>
              <i className="bm-key-a" />
              対象日
            </span>
            <span>
              <i className="bm-key-b" />
              比較日{partnerYear && `（${partnerYear}年）`}
            </span>
            <span>
              <i className="ls-forecast" />
              予報
            </span>
            <span>
              <i className="ls-estimate" />
              目安（日別の値から）
            </span>
          </p>
          <p className="hint map-hint">マスをタップすると、その時間区分の時刻ごとの値が開きます。</p>
          {selected && <Detail store={store} station={station} selected={selected} onClose={() => setSelected(null)} />}
        </>
      ) : (
        <BandTrend {...props} />
      )}
      <LevelLegend />
    </div>
  );
}

/** Days the face needs hourly data for: the map's seven days on both sides and the day before the target. */
export function bandMapDays(target: string, partner: (date: string) => string | null): string[] {
  const days = DRUM.map((n) => addDays(target, n));
  return [...days, ...days.map((d) => partner(d)).filter((d): d is string => !!d)];
}
