// 季節の歩み（「気温の立ち位置」の範囲［この季節］、12/11 渡辺さん 見本 v6 で OK）。上が基準の年（今の季節）、下が比べる年。
// 2 つの図は同じ目盛り・同じ平年の線と「ふつうの幅」の帯。比べる年は横のスワイプ（と ‹ ›）で替える。
// 比べる年は、今年と同じ日々を濃く、そのあとを薄く描く。数は図の下の 1 つの表（今年・比べる年の同じ日々・差・比べる年の季節まるごと）。
// 言葉の判定（「去年より暖かい」など）はしない。計算と決まりは shared/seasonWalk.ts。年の並び（1978 年から、YearStrip.tsx）は今年の図と比べる年の図の間。
import { useEffect, useMemo, useRef, useState } from "react";
import { isInsufficient } from "../../shared/availability";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { formatNumber } from "../../shared/numbers";
import { dateIn, pairGap, runningGap, type SeasonDay, seasonGrid, seasonOf, yearStats } from "../../shared/seasonWalk";
import type { WeatherRow } from "../../shared/types";
import { r1, spreadRefAt } from "./tempStanding";
import { Priority } from "../data/plan";
import type { Normals } from "../data/normals";
import type { WeatherStore } from "../data/store";
import { num } from "../design/format";
import { Glyph, IconButton } from "./kit";
import { useSeasonHistory } from "../data/seasonHistory";
import { YearStrip } from "./YearStrip";

type TempKey = "max" | "min" | "temp";
/** 比べる年を、今の季節から何年前までさかのぼれるか（日ごとの値は 1977 年から。季節まるごとは 1978 年から）。 */
const FIRST_SEASON_YEAR = 1978;

const sg = (v: number) => `${v >= 0 ? "+" : "−"}${formatNumber(Math.abs(v), 1)}℃`;
const mdLabel = (md: string) => `${+md.slice(0, 2)}/${+md.slice(3)}`;

export function SeasonWalk({
  store,
  station,
  end,
  today,
  tk,
  color,
  rowOf,
  normals,
}: {
  store: WeatherStore | null;
  station: string;
  /** 見ている日（今日より先なら今日）。 */
  end: string;
  today: string;
  tk: TempKey;
  color: string;
  rowOf: (d: string) => WeatherRow | null;
  normals: Normals | null;
}) {
  const season = seasonOf(end);
  const grid = useMemo(() => seasonGrid(season.startMonth), [season.startMonth]);
  const maxBack = season.startYear - FIRST_SEASON_YEAR;
  const [back, setBack] = useState(1);
  const hist = useSeasonHistory(station, season.startMonth);
  const k = Math.min(back, Math.max(1, maxBack));
  const cmpYear = season.startYear - k;
  const endMd = end.slice(5);
  const endIdx = grid.indexOf(endMd);

  const datesOf = (y: number) => grid.map((md) => dateIn(y, season.startMonth, md));
  const baseDates = useMemo(() => datesOf(season.startYear), [season.startYear, grid]); // eslint-disable-line react-hooks/exhaustive-deps
  const cmpDates = useMemo(() => datesOf(cmpYear), [cmpYear, grid]); // eslint-disable-line react-hooks/exhaustive-deps

  // 今の季節（今日まで）と、比べる年の季節まるごとを取りに行く（まだ持っていない日だけ、store が数える）。
  useEffect(() => {
    const want = [...baseDates.filter((d): d is string => !!d && d <= today), ...cmpDates.filter((d): d is string => !!d)];
    store?.prefetch(station, want, "season", Priority.Ahead);
    return () => store?.prefetch(station, [], "season");
  }, [store, station, baseDates, cmpDates, today]);

  // 平年と帯は、その年に暦の日があれば引く（今年の先の日・予報の日にも。12/11 渡辺さん：予報も平年と比べられるように）。
  // 値は観測だけ（useValue が false の日と予報の日は null）。数は観測の日だけで数える。
  const dayOf = (d: string | null, md: string, useValue = true): SeasonDay => {
    const n0 = normals?.days.get(md)?.[tk];
    const row = d && useValue ? rowOf(d) : null;
    const v0 = num(row?.[tk]);
    const isFc = row?.type === "forecast";
    return {
      md,
      v: v0 == null || isFc ? null : r1(v0),
      n: n0 == null ? null : r1(n0),
      p: d ? spreadRefAt(NORMAL_SPREAD, station, tk, d)?.p ?? null : null,
      ins: isInsufficient(row, tk) || undefined,
    };
  };
  const base = grid.map((md, i) => dayOf(baseDates[i], md, !!baseDates[i] && baseDates[i]! <= end));
  const cmp = grid.map((md, i) => dayOf(cmpDates[i], md));
  const fc = grid.map((_md, i) => {
    const d = baseDates[i];
    if (!d || d <= end) return null;
    const row = rowOf(d);
    const v = num(row?.[tk]);
    return row?.type === "forecast" && v != null ? r1(v) : null;
  });
  const same = endIdx < 0 ? 0 : endIdx + 1;
  // 目盛りは 2 つの図で同じ：平年と薄い帯と、両方の年の値が全部入るように 5℃刻みで広げる。
  const ext = [...base, ...cmp].flatMap((d) => [...(d.v != null ? [d.v] : []), ...(d.n != null && d.p ? [d.n - d.p[1], d.n + d.p[1]] : [])]);
  for (const v of fc) if (v != null) ext.push(v);
  const scale: [number, number] = ext.length ? [Math.floor((Math.min(...ext) - 1) / 5) * 5, Math.ceil((Math.max(...ext) + 1) / 5) * 5] : [0, 10];
  // 通算のずれ：今年は今日まで、比べる年は季節まるごと。目盛りは 2 つの図で同じ（両方の線が収まる幅、1℃ 刻み、少なくとも ±3℃）。
  const runBase = runningGap(base.slice(0, same));
  const runCmp = runningGap(cmp);
  const runSpan = Math.max(3, Math.ceil(Math.max(0, ...[...runBase, ...runCmp].map((v) => (v == null ? 0 : Math.abs(v))))));
  const baseS = yearStats(base.slice(0, same));
  const cmpS = yearStats(cmp.slice(0, same));
  const cmpAll = yearStats(cmp);
  const diff = pairGap(base.slice(0, same), cmp.slice(0, same));
  const cmpName = k === 1 ? "去年" : `${k}年前`;
  const span = (y: number) => `${y}/${season.startMonth}〜${season.startMonth === 12 ? y + 1 : y}/${season.startMonth === 12 ? 2 : season.startMonth + 2}`;

  // 横のスワイプで比べる年を替える（左へ＝さらに前の年）。
  const sx = useRef<number | null>(null);
  const go = (d: number) => setBack((b) => Math.max(1, Math.min(maxBack, Math.min(b, Math.max(1, maxBack)) + d)));

  if (endIdx < 0 || !normals) {
    return <p className="ds-note">この季節：{normals ? "日付をそろえています" : "平年値を読み込んでいます"}</p>;
  }
  return (
    <div className="sw">
      <Chart title={`今年（${span(season.startYear)}）`} sub={`${mdLabel(endMd)} まで・点線は予報`} days={base} upTo={endIdx} fc={fc} color={color} grid={grid} scale={scale} run={runBase} runSpan={runSpan} now />
      <YearStrip
        history={hist.data}
        loading={hist.loading}
        station={station}
        tk={tk}
        grid={grid}
        endIdx={endIdx}
        startMonth={season.startMonth}
        baseYear={season.startYear}
        baseGap={baseS.gap}
        cmpYear={cmpYear}
        color={color}
        normals={normals}
        onPick={(y) => setBack(Math.max(1, season.startYear - y))}
      />
      <div
        className="sw-cmp"
        onPointerDown={(e) => (sx.current = e.clientX)}
        onPointerUp={(e) => {
          if (sx.current == null) return;
          const dx = e.clientX - sx.current;
          sx.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        <div className="sw-cmp-head">
          <IconButton label="前の年" disabled={k >= maxBack} onClick={() => go(1)}>
            <Glyph name="prev" />
          </IconButton>
          <b>
            {cmpName}（{span(cmpYear)}）
          </b>
          <IconButton label="次の年" disabled={k <= 1} onClick={() => go(-1)}>
            <Glyph name="next" />
          </IconButton>
        </div>
        <Chart title="" sub="" days={cmp} upTo={endIdx} fc={null} color={color} grid={grid} scale={scale} run={runCmp} runSpan={runSpan} />
      </div>
      <div className="sw-tw">
        <table className="sw-tb">
          <thead>
            <tr>
              <th />
              <th>平年との差</th>
              <th>ふつう</th>
              <th>高め</th>
              <th>低め</th>
              <th>日数</th>
            </tr>
          </thead>
          <tbody>
            <Row name={`今年 ${mdLabel(grid[0])}〜${mdLabel(endMd)}`} s={baseS} />
            <Row name={`${cmpName} 同じ日々`} s={cmpS} />
            <tr className="diff">
              <th>差（今年 − {cmpName}）</th>
              <td>{diff.gap == null ? "比べる日がない" : sg(diff.gap)}</td>
              <td colSpan={3} />
              <td>{diff.days}</td>
            </tr>
            <Row name={`${cmpName} 季節まるごと（参考）`} s={cmpAll} dim />
          </tbody>
        </table>
      </div>
      <p className="sw-foot">
        帯は平年のまわりの「ふつうの幅」（濃い帯：平年との差がこの時季の半分の日に入る幅、薄い帯：8割の日）。平年は気象庁（1991〜2020）。高め・低めは、やや〜かなりをまとめた日数。差は両方に値のある同じ日だけで比べています。
      </p>
    </div>
  );
}

function Row({ name, s, dim }: { name: string; s: ReturnType<typeof yearStats>; dim?: boolean }) {
  return (
    <tr className={dim ? "dim" : undefined}>
      <th>{name}</th>
      <td>{s.gap == null ? "値がない" : sg(s.gap)}</td>
      <td>{s.normal}</td>
      <td>{s.high}</td>
      <td>{s.low}</td>
      <td>{s.days}</td>
    </tr>
  );
}

const W = 340;
const H = 190;
const L = 26;
const R = 6;
const T = 8;
const B = 20;
const CH = 56;

function Chart({
  title,
  sub,
  days,
  upTo,
  fc,
  color,
  grid,
  scale,
  run,
  runSpan,
  now,
}: {
  scale: [number, number];
  /** 通算のずれ（親で数える：2 つの図で同じ目盛りにするため）。 */
  run: (number | null)[];
  /** 通算のずれの目盛りの幅（±runSpan ℃。2 つの図で同じ）。 */
  runSpan: number;
  title: string;
  sub: string;
  days: SeasonDay[];
  upTo: number;
  fc: (number | null)[] | null;
  color: string;
  grid: string[];
  now?: boolean;
}) {
  const N = grid.length;
  const x = (i: number) => L + ((W - L - R) * i) / (N - 1);
  const [lo, hi] = scale;
  const y = (v: number) => T + ((H - T - B) * (hi - v)) / (hi - lo || 1);
  const line = (f: (i: number) => number | null, from: number, to: number) => {
    let s = "";
    let pen = false;
    for (let i = from; i <= to; i++) {
      const v = f(i);
      if (v == null) {
        pen = false;
        continue;
      }
      s += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    }
    return s;
  };
  const band = (w: 0 | 1) => {
    const up: string[] = [];
    const dn: string[] = [];
    days.forEach((d, i) => {
      if (d.n == null || !d.p) return;
      up.push(`${x(i).toFixed(1)} ${y(d.n + d.p[w]).toFixed(1)}`);
      dn.unshift(`${x(i).toFixed(1)} ${y(d.n - d.p[w]).toFixed(1)}`);
    });
    return up.length ? `M${up.join("L")}L${dn.join("L")}Z` : "";
  };
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += 5) ticks.push(v);
  const monthStarts = grid.map((md, i) => (md.endsWith("-01") ? i : -1)).filter((i) => i >= 0);
  const cy = (v: number) => 4 + ((CH - 16) * (runSpan - v)) / (2 * runSpan);
  const half = Math.floor(runSpan / 2);
  const runTicks = runSpan <= 3 ? [-2, 2] : [-runSpan, -half, half, runSpan];
  const lastRun = run[Math.min(upTo, run.length - 1)];
  // 値の字は図の中に収める（上下は目盛りの端・下の説明と重ねない。右端近くでは線の左に置く）
  const runEndX = x(Math.min(upTo, run.length - 1));
  const runLabel = {
    end: runEndX > W - R - 44,
    x: runEndX > W - R - 44 ? runEndX - 4 : runEndX + 4,
    y: Math.min(CH - 12, Math.max(10, lastRun == null ? 0 : runEndX > W - R - 44 ? (lastRun >= 0 ? cy(lastRun) + 11 : cy(lastRun) - 4) : cy(lastRun) + 3)),
  };
  return (
    <figure className="sw-fig" style={{ ["--c" as string]: color }}>
      {title && (
        <figcaption>
          <b>{title}</b> <small>{sub}</small>
        </figcaption>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title || "比べる年"}の気温と平年の図`}>
        {ticks.map((v) => (
          <g key={v}>
            <line className="sw-grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
            <text className="sw-ax" x={L - 3} y={y(v) + 3} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {monthStarts.map((i, j) => (
          <text key={i} className="sw-ax" x={x(i)} y={H - 5} textAnchor={j === 0 ? "start" : "middle"}>
            {mdLabel(grid[i])}
          </text>
        ))}
        <path className="dg-stand-band" d={band(1)} />
        <path className="dg-stand-band" d={band(0)} />
        <path className="sw-normal" d={line((i) => days[i].n, 0, N - 1)} />
        {!now && <path className="sw-val faint" d={line((i) => days[i].v, upTo, N - 1)} />}
        <path className="sw-val" d={line((i) => days[i].v, 0, upTo)} />
        {days.slice(0, upTo + 1).map((d, i) => (d.v == null ? null : <circle key={d.md} className={d.ins ? "sw-dot ins" : "sw-dot"} cx={x(i)} cy={y(d.v)} r={1.8} />))}
        {fc && <path className="sw-val fc" d={line((i) => (i === upTo ? days[upTo].v : fc[i]), upTo, N - 1)} />}
        <line className="sw-today" x1={x(upTo)} x2={x(upTo)} y1={T} y2={H - B} />
        <text className="sw-ax" x={x(upTo) + 3} y={T + 8}>
          {now ? "今日" : "同じ日"}
        </text>
      </svg>
      <svg viewBox={`0 0 ${W} ${CH}`} role="img" aria-label="通算のずれ（季節の始まりからその日までの、平年との差の平均）">
        <line className="sw-normal" x1={L} x2={W - R} y1={cy(0)} y2={cy(0)} />
        {runTicks.map((v) => (
          <g key={v}>
            <line className="sw-grid" x1={L} x2={W - R} y1={cy(v)} y2={cy(v)} />
            {(runSpan <= 3 || Math.abs(v) === runSpan) && (
              <text className="sw-ax" x={L - 3} y={cy(v) + 3} textAnchor="end">
                {v > 0 ? `+${v}` : `−${-v}`}
              </text>
            )}
          </g>
        ))}
        {!now && <path className="sw-val faint" d={runPath(run, upTo, run.length - 1, x, cy)} />}
        <path className="sw-val" d={runPath(run, 0, Math.min(upTo, run.length - 1), x, cy)} />
        {lastRun != null && (
          <text className="sw-ax" x={runLabel.x} y={runLabel.y} textAnchor={runLabel.end ? "end" : "start"}>
            {sg(lastRun)}
          </text>
        )}
        <text className="sw-ax" x={W - R} y={CH - 3} textAnchor="end">
          通算のずれ（その日までの平年との差の平均）
        </text>
      </svg>
    </figure>
  );
}

function runPath(run: (number | null)[], from: number, to: number, x: (i: number) => number, cy: (v: number) => number) {
  let s = "";
  let pen = false;
  for (let i = from; i <= to; i++) {
    const v = run[i];
    if (v == null) {
      pen = false;
      continue;
    }
    s += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${cy(v).toFixed(1)}`;
    pen = true;
  }
  return s;
}
