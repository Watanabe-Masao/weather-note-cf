// 気温の立ち位置（#646、12/1 渡辺さん「今日や明日の気温は、1週間や1か月の中でどこ？が見て分かる」）。
// ひと目の気温のグラフの下。［最高｜最低｜平均］に合わせて切り替わる。範囲の日を日付の順の線と点で並べ（12/20 渡辺さん：気温は棒にしない。何番目かは上のものさしの図）、
// 平均・中央値の線と「ふつうの幅」（中央の半分）の帯を重ねる。棒に触る（なぞる）と、その日と前後の日の何番目かが出る。
// 決まり：docs/data-selection.md DS-11、計算：tempStanding.ts。
// 平年との比べ（inbox-1・Q17、12/1）：順位は気温のまま。1か月・3か月は季節の流れを含むと添え、日付順の棒に平年の線。
// 「ふつう〜かなり」は平年との差で、境目はその時季（前後15日）の散らばり（shared/normalSpread.ts、research/standing-normal）。
// 資料不足（DS-10、12/1 Q10）：棒は値のまま出して「資料不足」を添え、順位・統計値・文には入れない。ⓘ で要るデータと足りない資料。
import { useEffect, useMemo, useRef, useState } from "react";
import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { addDays } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import { formatNumber } from "../../shared/numbers";
import type { WeatherRow } from "../../shared/types";
import { Priority } from "../data/plan";
import type { Normals } from "../data/normals";
import type { WeatherStore } from "../data/store";
import { num } from "../design/format";
import { Chip, InfoNote } from "./kit";
import { NormalWhy } from "./NormalWhy";
import { run } from "../../shared/wpe/op";
import { standingStats } from "../../shared/wpe/ops/standing";
import { seriesOfDays } from "../../shared/wpe/series";
import { SeasonWalk } from "./lazyScreens";
import { NORMAL_STEPS, normalWord, placeWord, r1, ranksOf, spreadRefAt, type StandDay, type Stats } from "./tempStanding";

type TempKey = "max" | "min" | "temp";
const NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };
const SPANS = [7, 30, 90] as const;
type Span = (typeof SPANS)[number];
const SPAN_NAME: Record<Span, string> = { 7: "1週間", 30: "1か月", 90: "3か月" };

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const sg = (v: number) => `${v >= 0 ? "+" : "−"}${formatNumber(Math.abs(v), 1)}`;

/**
 * 範囲の日の値と統計値（下の立ち位置の図と同じ決まり：値の無い日・資料不足の日は入れない。統計値は WPE の演算 standing.stats）。
 * ものさしの図（StandRulers）が、1週間・1か月・3か月を同じ計算で並べるために使う。
 */
export function standOf(tk: TempKey, dates: string[], rowOf: (d: string) => WeatherRow | null): { values: number[]; stats: Stats | null } {
  const values: number[] = [];
  for (const d of dates) {
    const v = num(rowOf(d)?.[tk]);
    if (v != null && !isInsufficient(rowOf(d), tk)) values.push(r1(v));
  }
  const ran = run(standingStats, seriesOfDays(`day.${tk}`, dates, rowOf));
  return { values, stats: "finding" in ran ? (ran.finding.claim as unknown as Stats) : null };
}

export function TempStanding({
  store,
  station,
  date,
  today,
  tk,
  color,
  rowOf,
  normals = null,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  tk: TempKey;
  color: string;
  rowOf: (d: string) => WeatherRow | null;
  /** 平年値（気象庁 1991〜2020）。まだ・地点に無いときは null（平年の線と言葉を出さない）。 */
  normals?: Normals | null;
}) {
  const [span, setSpan] = useState<Span | "season">(7);
  const [pick, setPick] = useState<string | null>(null);
  // 範囲は今日までで切る（先の日は予報なので、範囲にも統計値にも入れない）。
  const end = date > today ? today : date;
  const nDays = span === "season" ? 7 : span;
  const dates = useMemo(() => Array.from({ length: nDays }, (_, i) => addDays(end, i - nDays + 1)), [end, nDays]);
  // 3か月ぶんの日の値を、見ている日の後で取りに行く（まだ持っていない日だけ、store が数える）。
  useEffect(() => {
    store?.prefetch(station, Array.from({ length: 90 }, (_, i) => addDays(end, -i)), "standing", Priority.Ahead);
    return () => store?.prefetch(station, [], "standing");
  }, [store, station, end]);
  useEffect(() => setPick(null), [date, span, tk]);
  const figRef = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const spanPick = (
    <span className="dg-pick" role="group" aria-label="範囲">
      {SPANS.map((n) => (
        <Chip key={n} size="sm" on={span === n} onClick={() => setSpan(n)}>
          {SPAN_NAME[n]}
        </Chip>
      ))}
      <Chip size="sm" on={span === "season"} onClick={() => setSpan("season")}>
        この季節
      </Chip>
    </span>
  );
  if (span === "season") {
    return (
      <section className="dg-stand" aria-label="この季節の歩み">
        <div className="dg-stand-head">
          <span className="ds-note">この季節の歩み</span>
          {spanPick}
        </div>
        <SeasonWalk store={store} station={station} end={end} today={today} tk={tk} color={color} rowOf={rowOf} normals={normals} />
      </section>
    );
  }

  const normalOf = (d: string) => {
    const v = normals?.days.get(d.slice(5))?.[tk];
    return v == null ? null : r1(v);
  };
  const valueOf = (d: string) => {
    const v = num(rowOf(d)?.[tk]);
    return v == null ? null : r1(v);
  };
  // 棒に置く日（資料不足も値のまま置く）と、順位・統計値に使う日（資料不足を外す）。
  const placed: (StandDay & { ins?: boolean })[] = [];
  let missing = 0;
  for (const d of dates) {
    const v = valueOf(d);
    if (v == null) missing++;
    else placed.push({ date: d, v, fc: rowOf(d)?.type === "forecast", ins: isInsufficient(rowOf(d), tk) || undefined });
  }
  const inRange = placed.filter((x) => !x.ins);
  const insDays = placed.filter((x) => x.ins);
  const values = inRange.map((x) => x.v);
  // 統計値は WPE の演算（shared/wpe/ops/standing.ts、Phase 1 の最初の使い道）：資料不足・値の無い日は演算の前に共通で外す。
  const statsRun = run(standingStats, seriesOfDays(`day.${tk}`, dates, rowOf));
  const stats = "finding" in statsRun ? (statsRun.finding.claim as unknown as Stats) : null;
  // 範囲の外に置く予報の日：先の日を見ているときはその日、今日を見ているときは明日。平均は予報が無いので置かない（DS-11）。
  const ahead = tk === "temp" ? null : date > today ? date : date === today ? addDays(today, 1) : null;
  const aheadV = ahead ? valueOf(ahead) : null;
  const self = date > today ? null : inRange.find((x) => x.date === date) ?? null;
  const selfIns = date > today ? null : insDays.find((x) => x.date === date) ?? null;
  if (!stats || stats.n < 2) {
    return (
      <section className="dg-stand" aria-label="この中での立ち位置">
        <p className="ds-note">この中での立ち位置：範囲の日の値をそろえています</p>
      </section>
    );
  }

  const isToday = date === today;
  const selfName = isToday ? "今日" : "この日";
  const aheadName = ahead === addDays(today, 1) ? "明日" : ahead ? md(ahead) : "";
  const list: (StandDay & { ahead?: boolean; ins?: boolean })[] = [...placed];
  if (ahead && aheadV != null) list.push({ date: ahead, v: aheadV, fc: true, ahead: true });
  const picked = pick ?? self?.date ?? selfIns?.date ?? (ahead && aheadV != null ? ahead : inRange[inRange.length - 1].date);

  // 描く：日付の順の線と点（範囲の日。気温は棒にしない＝図の辞書、12/20 渡辺さん）、帯（中央の半分）、平均・中央値の線。
  const W = 340;
  const L = 8;
  const R = 34;
  const base = 104;
  // 平年の線：範囲のすべての日に平年値があるときだけ引く。
  const normLine = list.map((x) => normalOf(x.date));
  const showNorm = normLine.length > 0 && normLine.every((v) => v != null);
  const all = [...list.map((x) => x.v), ...(showNorm ? (normLine as number[]) : [])];
  const vmax = Math.max(...all);
  const vmin = Math.min(...all);
  const lo = vmin - (vmax - vmin) * 0.15 - 0.5;
  const Y = (v: number) => base - 6 - ((v - lo) / (vmax - lo || 1)) * 70;
  const X = (j: number) => L + j * bw + bw / 2;
  // 線は、観測の日が 1 日ずつ続く所だけを結ぶ（値の無い日・資料不足の日・予報の日で切る）。
  const joins = list.map((x, j) => j > 0 && !x.ins && !x.ahead && !list[j - 1].ins && !list[j - 1].ahead && addDays(list[j - 1].date, 1) === x.date);
  const bw = (W - L - R) / list.length;
  const every = span === 7 ? 1 : span === 30 ? 7 : 21;
  const near = new Set([addDays(picked, -1), addDays(picked, 1)]);

  // 目が止まる数：範囲のいちばん高い日・低い日（順位に入る日だけ。同じ値なら新しい日）。見ている日・選んだ日には別に字があるので書かない。
  let top: (typeof list)[number] | null = null;
  let bottom: (typeof list)[number] | null = null;
  for (const x of list) {
    if (x.ins || x.ahead) continue;
    if (!top || x.v >= top.v) top = x;
    if (!bottom || x.v <= bottom.v) bottom = x;
  }
  // 右の名前（平均・中央・平年）は、線の高さに置き、近いときは下へずらして重ねない。
  const tags = [
    { y: Y(stats.mean), t: "平均", c: "chart-tick dg-stand-me" },
    { y: Y(stats.median), t: "中央", c: "chart-tick" },
    ...(showNorm ? [{ y: Y(normLine[normLine.length - 1] as number), t: "平年", c: "chart-tick dg-stand-normal-l" }] : []),
  ].sort((a, b) => a.y - b.y);
  for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 11) tags[i].y = tags[i - 1].y + 11;

  const hit = (clientX: number) => {
    const el = figRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    const i = Math.floor((x - L) / bw);
    const d = list[Math.max(0, Math.min(list.length - 1, i))]?.date;
    if (d && d !== picked) setPick(d);
  };
  const step = (k: number) => {
    const i = list.findIndex((x) => x.date === picked);
    const d = list[Math.max(0, Math.min(list.length - 1, i + k))]?.date;
    if (d) setPick(d);
  };

  // 言葉
  const head = (() => {
    if (self) {
      const same = ranksOf(values, self.v).same - 1;
      return (
        <>
          {selfName}の{NAME[tk]} <b>{formatNumber(self.v, 1)}℃</b>{isToday ? "（ここまで）" : ""} は、この{SPAN_NAME[span]}で <b>{placeWord(values, self.v)}</b>
          {same > 0 && <small>（同じ値が{same}日）</small>}
        </>
      );
    }
    if (selfIns)
      return (
        <>
          {selfName}の{NAME[tk]} <b>{formatNumber(selfIns.v, 1)}℃</b> は<b>{INSUFFICIENT.label}</b>のため、順位・統計値に入れていません
        </>
      );
    if (date > today && aheadV != null)
      return (
        <>
          {md(date)}の{NAME[tk]}（予報）<b>{formatNumber(aheadV, 1)}℃</b> は、今日までの{SPAN_NAME[span]}の値に入れると <b>{placeWord(values, aheadV)}</b>
        </>
      );
    return <>{selfName}の{NAME[tk]}は、まだありません</>;
  })();
  // 季節の流れ（30・90日）：範囲の始まりから終わりまでに平年が何℃動くか
  const n0 = normalOf(dates[0]);
  const n1 = normalOf(end);
  const flow =
    span > 7 && n0 != null && n1 != null
      ? `${SPAN_NAME[span]}は季節の流れを含みます（${n1 === n0 ? `この間、平年の${NAME[tk]}は ${formatNumber(n1, 1)}℃ で動かない` : `この間に平年の${NAME[tk]}は ${formatNumber(n0, 1)}℃ → ${formatNumber(n1, 1)}℃ と ${formatNumber(Math.abs(r1(n1 - n0)), 1)}℃ ${n1 > n0 ? "上がる" : "下がる"}`}）`
      : null;
  // 段の物差し（平年の版・散らばりを数えた期間）は境目と一緒に受け取る（ER-13）。
  const spreadPeriod = spreadRefAt(NORMAL_SPREAD, station, tk, end)?.period;
  const subs = [
    date === today && tk === "temp"
      ? "明日の平均は予報が無いため出しません"
      : date === today && aheadV != null
        ? `明日（予報）${formatNumber(aheadV, 1)}℃ は、予報の値なら${placeWord(values, aheadV)}`
        : null,
    flow,
    insDays.length > 0 ? `${stats.n}日で比べています（${insDays.length}日は${INSUFFICIENT.label}）` : null,
  ].filter((x): x is string => !!x);

  const one = (d: string) => {
    if (d === ahead) return aheadV != null ? `${aheadName}（予報）${formatNumber(aheadV, 1)}℃ 予報の値なら${placeWord(values, aheadV)}` : null;
    const x = placed.find((y) => y.date === d);
    if (x?.ins) return `${md(d)} ${formatNumber(x.v, 1)}℃ ${INSUFFICIENT.label}`;
    return x ? `${md(d)} ${formatNumber(x.v, 1)}℃ ${placeWord(values, x.v)}` : dates.includes(d) ? `${md(d)} 値なし` : `${md(d)} 範囲の外`;
  };
  const pv = picked === ahead ? aheadV : placed.find((x) => x.date === picked)?.v ?? null;
  const pIns = picked !== ahead && insDays.some((x) => x.date === picked);
  const pSame = pv != null && picked !== ahead && !pIns ? ranksOf(values, pv).same - 1 : 0;
  // 平年との差と言葉。資料不足の日・値の無い日・平年値の無い日は言わない。
  const gapOf = (d: string, v: number | null) => {
    const n = normalOf(d);
    return v == null || n == null ? null : { n, gap: r1(v - n), p: spreadRefAt(NORMAL_SPREAD, station, tk, d)?.p ?? null };
  };
  const selfGap = self ? gapOf(self.date, self.v) : null;
  const pGap = pv != null && !pIns ? gapOf(picked, pv) : null;

  return (
    <section className="dg-stand" aria-label="この中での立ち位置">
      <div className="dg-stand-head">
        <span className="ds-note">この中での立ち位置</span>
        {spanPick}
      </div>
      <p className="dg-stand-say">
        {head}
        {subs.map((t) => (
          <span key={t}>
            <br />
            <small>{t}</small>
          </span>
        ))}
      </p>
      <svg
        ref={figRef}
        viewBox={`0 0 ${W} 140`}
        className="dg-chart dg-stand-fig"
        role="img"
        tabIndex={0}
        aria-label={`${SPAN_NAME[span]}の${NAME[tk]}を日付の順に並べた線。左右の矢印で日を選ぶ`}
        onPointerDown={(e) => {
          down.current = true;
          hit(e.clientX);
        }}
        onPointerMove={(e) => down.current && hit(e.clientX)}
        onPointerUp={() => (down.current = false)}
        onPointerLeave={() => (down.current = false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          else if (e.key === "ArrowRight") step(1);
          else return;
          e.preventDefault();
        }}
      >
        <rect x={L} y={Y(stats.q3)} width={W - L - R} height={Math.max(1, Y(stats.q1) - Y(stats.q3))} className="dg-stand-band" />
        {list.map((x, j) => (joins[j] ? <line key={x.date} x1={X(j - 1)} x2={X(j)} y1={Y(list[j - 1].v)} y2={Y(x.v)} className="dg-stand-line" style={{ ["--c" as string]: color }} /> : null))}
        {list.map((x, j) => {
          const bx = L + j * bw;
          const me = x.date === date;
          const on = x.date === picked;
          const cls = ["dg-stand-pt", on ? "on" : "", !on && near.has(x.date) ? "near" : "", x.ahead ? "fc" : "", x.ins ? "ins" : "", !me && !on && !x.ahead && !x.ins && !near.has(x.date) ? "dim" : ""].filter(Boolean).join(" ");
          const label = me || x.ahead ? (x.ahead ? aheadName : selfName) : null;
          // 資料不足の札：棒が広い（1週間）ときは棒の上に。狭いときは棒の形（点線の枠）だけで、選ぶと下の欄に出る。
          const insTag = x.ins && span === 7 && !label;
          const tick = (x.ahead || (dates.indexOf(x.date) - (span - 1)) % every === 0) && !(span > 7 && me && ahead);
          return (
            <g key={x.date}>
              <circle cx={bx + bw / 2} cy={Y(x.v)} r={on || me ? 4.5 : span === 90 ? 1.6 : 3} className={cls} style={{ ["--c" as string]: color }} />
              {on && <path d={`M${bx + bw / 2 - 4} ${Y(x.v) - 13} h8 l-4 5z`} className="dg-stand-mark" />}
              {insTag && (
                <text x={bx + bw / 2} y={Y(x.v) - (on ? 16 : 8)} className="chart-tick dg-stand-ins" textAnchor="middle">
                  {INSUFFICIENT.label}
                </text>
              )}
              {!label && !on && (x === top || x === bottom) && (
                <text data-end={x === top ? "top" : "bottom"} x={Math.min(W - R - 12, Math.max(L + 12, bx + bw / 2))} y={x === top ? Y(x.v) - 7 : Y(x.v) + 14} className="chart-tick dg-stand-end" textAnchor="middle">
                  {formatNumber(x.v, 1)}
                </text>
              )}
              {label && (
                <text x={bx + bw / 2 + (me && bx > W - R - 60 ? 8 : 0)} y={Y(x.v) - (on ? 16 : 8)} className={on ? "chart-tick dg-stand-me" : "chart-tick"} textAnchor={me && bx > W - R - 60 ? "end" : "middle"}>
                  {label}
                  {me ? ` ${formatNumber(x.v, 1)}` : ""}
                </text>
              )}
              {tick && (
                <text x={bx + bw / 2} y={118} className="chart-tick" textAnchor="middle">
                  {x.ahead ? aheadName : md(x.date)}
                </text>
              )}
            </g>
          );
        })}
        {showNorm && (
          <>
            <polyline points={list.map((_, j) => `${L + j * bw + bw / 2},${Y(normLine[j] as number)}`).join(" ")} className="dg-stand-normal" />
          </>
        )}
        <line x1={L} x2={W - R} y1={Y(stats.mean)} y2={Y(stats.mean)} className="dg-stand-mean" />
        <line x1={L} x2={W - R} y1={Y(stats.median)} y2={Y(stats.median)} className="dg-stand-median" />
        {tags.map((x) => (
          <text key={x.t} x={W - 2} y={x.y + 3} className={x.c} textAnchor="end">
            {x.t}
          </text>
        ))}
        <text x={L} y={136} className="chart-tick">
          ← 前
        </text>
        <text x={W - R} y={136} className="chart-tick" textAnchor="end">
          {`${selfName}${ahead && aheadV != null ? `・${aheadName}` : ""} →`}
        </text>
      </svg>
      <div className="dg-stand-pick" aria-live="polite">
        <span>
          <b>
            {picked === ahead ? `${aheadName}（予報）` : `${md(picked)}（${weekdayOf(picked)}）${picked === date ? `・${selfName}` : ""}`} {pv != null ? `${formatNumber(pv, 1)}℃` : "値なし"}
          </b>
          {pv != null && (
            <>
              {" "}
              {picked === ahead ? `予報の値なら${placeWord(values, pv)}` : pIns ? <span className="dg-stand-ins-tag">{INSUFFICIENT.label}（順位・統計値に入れない）</span> : `${placeWord(values, pv)}／${stats.n}日`}
              {pSame > 0 ? `（同じ値が${pSame}日）` : ""}
            </>
          )}
        </span>
        {pGap && (
          <span>
            平年 {formatNumber(pGap.n, 1)}℃ より {sg(pGap.gap)}℃{pGap.p ? ` →「${normalWord(pGap.gap, pGap.p)}」` : ""}
          </span>
        )}
        <span className="dg-stand-nb">
          {[addDays(picked, -1), addDays(picked, 1)].map((d, i) => {
            const t = one(d);
            return t ? <span key={d}>{i === 0 ? "前の日" : "次の日"} {t}</span> : null;
          })}
        </span>
      </div>
      <dl className="dg-stand-stats">
        <div>
          <dt>平均</dt>
          <dd>{formatNumber(stats.mean, 1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>中央値</dt>
          <dd>{formatNumber(stats.median, 1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>ふつうの幅（中央の半分）</dt>
          <dd>{formatNumber(stats.q1, 1)}〜{formatNumber(stats.q3, 1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>いちばん高い・低い</dt>
          <dd>{formatNumber(stats.hi, 1)}・{formatNumber(stats.lo, 1)}<small>℃</small></dd>
        </div>
        {self && selfGap && (
          <div className="wide dg-stand-normal-row">
            <dt>{selfName}は平年より</dt>
            <dd>
              {sg(selfGap.gap)}℃{selfGap.p ? <> →「{normalWord(selfGap.gap, selfGap.p)}」</> : null} <small>（平年 {formatNumber(selfGap.n, 1)}℃）</small>
            </dd>
            {selfGap.p && (
              <>
                <span className="dg-stand-steps" aria-hidden="true">
                  {NORMAL_STEPS.map((w) => (
                    <span key={w} className={w === normalWord(selfGap.gap, selfGap.p!) ? "on" : ""}>
                      {w === "ふつう" ? `ふつう ±${formatNumber(selfGap.p![0], 1)}` : w}
                    </span>
                  ))}
                </span>
                <InfoNote
                  className="dg-stand-normal-note"
                  more={
                    <>
                      <span>平年は気象庁の平年値（1991〜2020年）。境目は、この時季（{md(self.date)} の前後15日）に平年との差がどれだけ出るかから決めています：半分の日は {formatNumber(selfGap.p[0], 1)}℃ 以内（ふつう）、8割は {formatNumber(selfGap.p[1], 1)}℃ 以内（やや）、95% は {formatNumber(selfGap.p[2], 1)}℃ 以内（高め・低め）、その先が「かなり」。</span>
                      <span>数えたのは {spreadPeriod ?? "—"} の気象庁の値です。順位（何番目）は気温そのもので、平年とは関係なく並べています。</span>
                      <span className="dg-stand-ins-h">「高め」の側に出やすいわけ</span>
                      <span>平年は 1991〜2020年の30年の気温で、その真ん中（2005年ごろ）の姿です。日本の気温は 100年あたり約 1.4℃ のペースで上がっていて、2023〜2025年は観測史上もっとも暑い3年でした（日本の平均で平年より +1.2〜+1.5℃、気象庁）。高知の最高気温も、2022〜2026年は平年より年平均で +0.5〜+1.3℃ 高めでした。そのため今の気温を平年と比べると、「高め」と出る日が多くなります。</span>
                      <NormalWhy station={station} />
                    </>
                  }
                >
                  この時季は、平年との差が {formatNumber(selfGap.p[0], 1)}℃ 以内の日が半分、{formatNumber(selfGap.p[1], 1)}℃ 以内が8割
                </InfoNote>
              </>
            )}
          </div>
        )}
      </dl>
      {insDays.length > 0 && (
        <InfoNote
          className="dg-stand-ins-note"
          more={
            <>
              <span className="dg-stand-ins-h">この機能に要るデータ</span>
              <span>・気象庁の日ごとの値の表（過去の気象データ）：日{NAME[tk]}気温（{md(dates[0])}〜{md(isToday ? addDays(end, -1) : end)}）</span>
              {isToday && <span>・今日：アメダスの今日の値（ここまで）</span>}
              <span className="dg-stand-ins-h">足りない資料</span>
              {insDays.map((x) => (
                <span key={x.date}>
                  ・{md(x.date)}（{weekdayOf(x.date)}） 日{NAME[tk]}気温 {formatNumber(x.v, 1)}℃：{INSUFFICIENT.label}
                </span>
              ))}
              <span>{INSUFFICIENT.note}</span>
            </>
          }
        >
          {INSUFFICIENT.label}（{insDays.length}日）
        </InfoNote>
      )}
      <p className="ds-note">
        範囲：{selfName === "今日" || date > today ? "今日" : "この日"}を含む直近{span}日（{md(dates[0])}〜{md(end)}）{missing > 0 ? `。値の無い${missing}日は置いていない` : ""}。
        {isToday ? "今日はここまでの値。" : ""}
        {ahead && aheadV != null ? "予報の日は順位・統計値に入れない。" : ""}
      </p>
    </section>
  );
}
