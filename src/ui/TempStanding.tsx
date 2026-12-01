// 気温の立ち位置（#646、12/1 渡辺さん「今日や明日の気温は、1週間や1か月の中でどこ？が見て分かる」）。
// ひと目の気温のグラフの下。［最高｜最低｜平均］に合わせて切り替わる。範囲の日を棒で並べ（高い順／日付順）、
// 平均・中央値の線と「ふつうの幅」（中央の半分）の帯を重ねる。棒に触る（なぞる）と、その日と前後の日の何番目かが出る。
// 決まり：docs/data-selection.md DS-11、計算：tempStanding.ts。
// 資料不足（DS-10、12/1 Q10）：棒は値のまま出して「資料不足」を添え、順位・統計値・文には入れない。ⓘ で要るデータと足りない資料。
import { useEffect, useMemo, useRef, useState } from "react";
import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { addDays } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import type { WeatherRow } from "../../shared/types";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { num } from "../design/format";
import { Chip, InfoNote } from "./kit";
import { placeWord, r1, ranksOf, spreadWord, statsOf, type StandDay } from "./tempStanding";

type TempKey = "max" | "min" | "temp";
const NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };
const SPANS = [7, 30, 90] as const;
type Span = (typeof SPANS)[number];
const SPAN_NAME: Record<Span, string> = { 7: "1週間", 30: "1か月", 90: "3か月" };

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const sg = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`;

export function TempStanding({
  store,
  station,
  date,
  today,
  tk,
  color,
  rowOf,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  tk: TempKey;
  color: string;
  rowOf: (d: string) => WeatherRow | null;
}) {
  const [span, setSpan] = useState<Span>(7);
  const [order, setOrder] = useState<"rank" | "date">("rank");
  const [pick, setPick] = useState<string | null>(null);
  // 範囲は今日までで切る（先の日は予報なので、範囲にも統計値にも入れない）。
  const end = date > today ? today : date;
  const dates = useMemo(() => Array.from({ length: span }, (_, i) => addDays(end, i - span + 1)), [end, span]);
  // 3か月ぶんの日の値を、見ている日の後で取りに行く（まだ持っていない日だけ、store が数える）。
  useEffect(() => {
    store?.prefetch(station, Array.from({ length: 90 }, (_, i) => addDays(end, -i)), "standing", Priority.Ahead);
    return () => store?.prefetch(station, [], "standing");
  }, [store, station, end]);
  useEffect(() => setPick(null), [date, span, tk]);
  const figRef = useRef<SVGSVGElement>(null);
  const down = useRef(false);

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
  const stats = statsOf(values);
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
  const hiFirst = tk !== "min";
  if (order === "rank") list.sort((a, b) => (hiFirst ? b.v - a.v : a.v - b.v) || (a.date < b.date ? -1 : 1));
  const picked = pick ?? self?.date ?? selfIns?.date ?? (ahead && aheadV != null ? ahead : inRange[inRange.length - 1].date);

  // 描く：棒（範囲の日）、帯（中央の半分）、平均・中央値の線。
  const W = 340;
  const L = 8;
  const R = 34;
  const base = 104;
  const all = list.map((x) => x.v);
  const vmax = Math.max(...all);
  const vmin = Math.min(...all);
  const lo = vmin - (vmax - vmin) * 0.15 - 0.5;
  const hgt = (v: number) => 6 + ((v - lo) / (vmax - lo || 1)) * 70;
  const Y = (v: number) => base - hgt(v);
  const bw = (W - L - R) / list.length;
  const every = span === 7 ? 1 : span === 30 ? 7 : 21;
  const near = new Set([addDays(picked, -1), addDays(picked, 1)]);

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
          {selfName}の{NAME[tk]} <b>{self.v.toFixed(1)}℃</b>{isToday ? "（ここまで）" : ""} は、この{SPAN_NAME[span]}で <b>{placeWord(values, self.v)}</b>
          {same > 0 && <small>（同じ値が{same}日）</small>}
        </>
      );
    }
    if (selfIns)
      return (
        <>
          {selfName}の{NAME[tk]} <b>{selfIns.v.toFixed(1)}℃</b> は<b>{INSUFFICIENT.label}</b>のため、順位・統計値に入れていません
        </>
      );
    if (date > today && aheadV != null)
      return (
        <>
          {md(date)}の{NAME[tk]}（予報）<b>{aheadV.toFixed(1)}℃</b> は、今日までの{SPAN_NAME[span]}の値に入れると <b>{placeWord(values, aheadV)}</b>
        </>
      );
    return <>{selfName}の{NAME[tk]}は、まだありません</>;
  })();
  const subs = [
    date === today && tk === "temp"
      ? "明日の平均は予報が無いため出しません"
      : date === today && aheadV != null
        ? `明日（予報）${aheadV.toFixed(1)}℃ は、予報の値なら${placeWord(values, aheadV)}`
        : null,
    insDays.length > 0 ? `${stats.n}日で比べています（${insDays.length}日は${INSUFFICIENT.label}）` : null,
  ].filter((x): x is string => !!x);

  const one = (d: string) => {
    if (d === ahead) return aheadV != null ? `${aheadName}（予報）${aheadV.toFixed(1)}℃ 予報の値なら${placeWord(values, aheadV)}` : null;
    const x = placed.find((y) => y.date === d);
    if (x?.ins) return `${md(d)} ${x.v.toFixed(1)}℃ ${INSUFFICIENT.label}`;
    return x ? `${md(d)} ${x.v.toFixed(1)}℃ ${placeWord(values, x.v)}` : dates.includes(d) ? `${md(d)} 値なし` : `${md(d)} 範囲の外`;
  };
  const pv = picked === ahead ? aheadV : placed.find((x) => x.date === picked)?.v ?? null;
  const pIns = picked !== ahead && insDays.some((x) => x.date === picked);
  const pSame = pv != null && picked !== ahead && !pIns ? ranksOf(values, pv).same - 1 : 0;
  const z = self && stats.sd > 0 ? (self.v - stats.mean) / stats.sd : null;

  return (
    <section className="dg-stand" aria-label="この中での立ち位置">
      <div className="dg-stand-head">
        <span className="ds-note">この中での立ち位置</span>
        <span className="dg-pick" role="group" aria-label="範囲">
          {SPANS.map((n) => (
            <Chip key={n} size="sm" on={span === n} onClick={() => setSpan(n)}>
              {SPAN_NAME[n]}
            </Chip>
          ))}
        </span>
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
      <div className="dg-stand-head">
        <span />
        <span className="dg-pick" role="group" aria-label="並べ方">
          <Chip size="sm" on={order === "rank"} onClick={() => setOrder("rank")}>
            {hiFirst ? "高い順" : "低い順"}
          </Chip>
          <Chip size="sm" on={order === "date"} onClick={() => setOrder("date")}>
            日付順
          </Chip>
        </span>
      </div>
      <svg
        ref={figRef}
        viewBox={`0 0 ${W} 140`}
        className="dg-chart dg-stand-fig"
        role="img"
        tabIndex={0}
        aria-label={`${SPAN_NAME[span]}の${NAME[tk]}を${order === "rank" ? (hiFirst ? "高い順" : "低い順") : "日付順"}に並べた棒。左右の矢印で日を選ぶ`}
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
        {list.map((x, j) => {
          const bx = L + j * bw;
          const me = x.date === date;
          const on = x.date === picked;
          const cls = ["dg-stand-bar", on ? "on" : "", !on && near.has(x.date) ? "near" : "", x.ahead ? "fc" : "", x.ins ? "ins" : "", !me && !on && !x.ahead && !x.ins && !near.has(x.date) ? "dim" : ""].filter(Boolean).join(" ");
          const label = me || x.ahead ? (x.ahead ? aheadName : selfName) : null;
          // 資料不足の札：棒が広い（1週間）ときは棒の上に。狭いときは棒の形（点線の枠）だけで、選ぶと下の欄に出る。
          const insTag = x.ins && span === 7 && !label;
          const tick = order === "date" ? (x.ahead || (dates.indexOf(x.date) - (span - 1)) % every === 0) && !(span > 7 && me && ahead) : span === 7;
          return (
            <g key={x.date}>
              <rect x={bx + bw * 0.12} y={Y(x.v)} width={Math.max(1, bw * 0.76)} height={hgt(x.v)} rx={bw > 8 ? 2 : 0} className={cls} style={{ ["--c" as string]: color }} />
              {on && <path d={`M${bx + bw / 2 - 4} ${Y(x.v) - 9} h8 l-4 5z`} className="dg-stand-mark" />}
              {insTag && (
                <text x={bx + bw / 2} y={Y(x.v) - (on ? 12 : 4)} className="chart-tick dg-stand-ins" textAnchor="middle">
                  {INSUFFICIENT.label}
                </text>
              )}
              {label && (
                <text x={bx + bw / 2} y={Y(x.v) - (on ? 12 : 4)} className={on ? "chart-tick dg-stand-me" : "chart-tick"} textAnchor="middle">
                  {label}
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
        <line x1={L} x2={W - R} y1={Y(stats.mean)} y2={Y(stats.mean)} className="dg-stand-mean" />
        <text x={W - 2} y={Y(stats.mean) + 3} className="chart-tick dg-stand-me" textAnchor="end">
          平均
        </text>
        <line x1={L} x2={W - R} y1={Y(stats.median)} y2={Y(stats.median)} className="dg-stand-median" />
        <text x={W - 2} y={Y(stats.median) + (Math.abs(Y(stats.median) - Y(stats.mean)) < 9 ? (Y(stats.median) > Y(stats.mean) ? 10 : -4) : 3)} className="chart-tick" textAnchor="end">
          中央
        </text>
        <text x={L} y={136} className="chart-tick">
          {order === "rank" ? `← ${hiFirst ? "高い" : "低い"}` : "← 前"}
        </text>
        <text x={W - R} y={136} className="chart-tick" textAnchor="end">
          {order === "rank" ? `${hiFirst ? "低い" : "高い"} →` : `${selfName}${ahead && aheadV != null ? `・${aheadName}` : ""} →`}
        </text>
      </svg>
      <div className="dg-stand-pick" aria-live="polite">
        <span>
          <b>
            {picked === ahead ? `${aheadName}（予報）` : `${md(picked)}（${weekdayOf(picked)}）${picked === date ? `・${selfName}` : ""}`} {pv != null ? `${pv.toFixed(1)}℃` : "値なし"}
          </b>
          {pv != null && (
            <>
              {" "}
              {picked === ahead ? `予報の値なら${placeWord(values, pv)}` : pIns ? <span className="dg-stand-ins-tag">{INSUFFICIENT.label}（順位・統計値に入れない）</span> : `${placeWord(values, pv)}／${stats.n}日`}
              {pSame > 0 ? `（同じ値が${pSame}日）` : ""}
            </>
          )}
        </span>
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
          <dd>{stats.mean.toFixed(1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>中央値</dt>
          <dd>{stats.median.toFixed(1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>ふつうの幅（中央の半分）</dt>
          <dd>{stats.q1.toFixed(1)}〜{stats.q3.toFixed(1)}<small>℃</small></dd>
        </div>
        <div>
          <dt>いちばん高い・低い</dt>
          <dd>{stats.hi.toFixed(1)}・{stats.lo.toFixed(1)}<small>℃</small></dd>
        </div>
        {self && z != null && (
          <div className="wide">
            <dt>{selfName}は平均より</dt>
            <dd>
              {sg(self.v - stats.mean)}℃ <small>ばらつき（標準偏差 {stats.sd.toFixed(1)}℃）の {sg(z)} 個ぶん →「{spreadWord(z)}」</small>
            </dd>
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
                  ・{md(x.date)}（{weekdayOf(x.date)}） 日{NAME[tk]}気温 {x.v.toFixed(1)}℃：{INSUFFICIENT.label}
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
