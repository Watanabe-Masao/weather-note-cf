// 1日の画面の「ひと目」（2026-12-01 渡辺さん：「もっとグラフィカルな直感的な表現」「さっきの画面をメインに、文字のものはサブに」
// 「天気部分までは残す。文字では要らない。ここをタップすれば飛べるように」「最高・最低・平均まで入れて一度完成させましょう」）。
// 見本は UI の参考で、形はデザインシステム（カード2種類・見出しの線 SectionHead・選ぶのは Chip）に従う。
//
// 並び：まとめ（浮いた面：天気・出どころ・最高／最低／平均。押すと文字のまとめ）→ 気温の比べ（［最高｜最低｜平均］、数直線）
// → 1日の流れ（時間帯の天気と、気温の線・夜の陰・時間の最高と最低の点）→ 項目ごと（1つの絵と1つの数字。押すとその項目の画面）。
// 数字はどれも表と同じ日の値・時間の値と、要約の文と同じ計算（shared/insights）から。目盛りは今ある決まり（気象庁の強風・暴風の基準、
// 環境基準、標準気圧）だけを使う。新しい天気の値は作らない。
// 気温の順位は、データの選び方の土台ができてから。入れるときは、気温の比べの面に、同じチップに連動させる。
import { useMemo, useState, type ReactNode } from "react";
import { addDays, jstToday } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import { aheadOf, trendOf } from "../../shared/insights/month";
import { P } from "../../shared/insights/params";
import { diff } from "../../shared/insights/words";
import { STORM, stormOfRow } from "../../shared/storm";
import type { WeatherRow } from "../../shared/types";
import { SECTORS, windSummary } from "../../shared/windDirection";
import { airDay, PM25_STANDARD } from "../airSummary";
import { hourlyExtreme } from "../chartMetrics";
import { airInRange, useAir } from "../data/air";
import { dayInputOf } from "../data/insightInput";
import type { WeatherStore } from "../data/store";
import { shownDayLength, shownSun } from "../data/sun";
import { dateLabel, formatValue, num } from "../design/format";
import { DATA, STROKE } from "../design/tokens";
import { dayText } from "../sourceTag";
import type { MetricId } from "../metrics";
import { Badge, Button, Chip, confidenceOfRow, Glyph, type Kind, SectionHead } from "./kit";
import { MiniDayChart } from "./MiniDayChart";
import { PartsWeather } from "./PartsWeather";
import { TyphoonTag } from "./TyphoonTag";
import { DayWeatherIcon } from "./WeatherIcon";

/** 差の書き方：+3.0 ／ −1.2 ／ ±0.0（丸めた値どうしの差、DS-08）。 */
const signedText = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)}`;

type Key = "max" | "min" | "temp";
const NAME: Record<Key, string> = { max: "最高気温", min: "最低気温", temp: "平均気温" };
const CHIP: Record<Key, string> = { max: "最高", min: "最低", temp: "平均" };
const TONE: Record<Key, string> = { max: DATA.hot, min: DATA.cold, temp: DATA.temp };

export function DayGlance({
  store,
  station,
  date,
  kind,
  onOpenText,
  onPickItem,
  onPickAirq,
  extra,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  /** 出どころの札（確定・暫定・府県…）。 */
  kind: string;
  /** まとめの面を押したとき（文字のまとめを開く）。無ければ押せない。 */
  onOpenText?: () => void;
  /** 項目の絵を押したとき（その項目の画面へ）。無ければ押せない。 */
  onPickItem?: (id: MetricId) => void;
  onPickAirq?: () => void;
  /** まとめの面の下に添える物（台風の詳細への入口など）。 */
  extra?: ReactNode;
}) {
  const today = jstToday();
  const day = store?.getDay(station, date);
  const row = day?.state === "ready" ? (day.row ?? null) : null;
  const hv = store?.getHours(station, date);
  const hours = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  const v = (k: string, unit: string) => (row ? dayText(row, k, formatValue(row[k], unit)) : "—");
  const [key, setKey] = useState<Key>("max");
  if (!row) return <div className="dg-empty skeleton" />;

  return (
    <div className="dg">
      <Lead row={row} station={station} date={date} kind={kind} v={v} onOpen={onOpenText} />
      {extra}
      <Compare store={store} station={station} date={date} today={today} row={row} k={key} setK={setKey} />
      <SectionHead title="1日の流れ" />
      <PartsWeather store={store} station={station} date={date} partner={null} />
      {hours && <Flow hours={hours} date={date} station={station} />}
      <SectionHead title="項目ごと">{onPickItem && <small className="dg-head-note">押すとその項目の画面</small>}</SectionHead>
      <Tiles row={row} hours={hours} station={station} date={date} today={today} v={v} onPickItem={onPickItem} onPickAirq={onPickAirq} />
    </div>
  );
}

/** まとめ（浮いた面）：天気・出どころ・最高／最低／平均。押すと文字のまとめ。 */
function Lead({ row, station, date, kind, v, onOpen }: { row: WeatherRow; station: string; date: string; kind: string; v: (k: string, u: string) => string; onOpen?: () => void }) {
  const body = (
    <>
      <span className="dg-wx">
        <DayWeatherIcon row={row} station={station} size={44} />
        <TyphoonTag date={date} inline />
        {kind && <Badge kind={kind as Kind} confidence={confidenceOfRow(row)} />}
      </span>
      <span className="dg-temps">
        {(["max", "min", "temp"] as const).map((k) => (
          <span key={k} className={`dg-t dg-t-${k}`}>
            <small>{CHIP[k]}</small>
            <b className={k === "max" ? "tone-hot" : k === "min" ? "tone-cold" : ""}>
              {v(k, "℃")}
              <i>℃</i>
            </b>
          </span>
        ))}
      </span>
      {/* 降水と、強風・暴風の言葉はここに集める（12/1 渡辺さん「降水はここに集約」「強風のバッジは見出し」）。 */}
      <span className="dg-lead-sub">
        <span className="tone-rain">
          降水 <b>{v("rain", "mm")}</b> mm
        </span>
        {stormOfRow(row) && (
          <span className="dg-storm">
            {STORM[stormOfRow(row)!].label}
            {row.type === "forecast" ? "の見込み" : ""}（最大瞬間 {v("gust", "m/s")} m/s）
          </span>
        )}
      </span>
      {onOpen && <Glyph name="next" />}
    </>
  );
  return (
    <div className="ds-lead dg-lead">
      {onOpen ? (
        <Button kind="quiet" className="dg-lead-btn" onClick={onOpen} aria-label={`${dateLabel(date)}の文字のまとめを開く`}>
          {body}
        </Button>
      ) : (
        <div className="dg-lead-btn">{body}</div>
      )}
    </div>
  );
}

/** 気温の比べ：この日と、昨日・先週の同じ曜日・この1か月の流れの値を、1本の数直線に点で。 */
function Compare({ store, station, date, today, row, k, setK }: { store: WeatherStore | null; station: string; date: string; today: string; row: WeatherRow; k: Key; setK: (k: Key) => void }) {
  const x = dayInputOf(store, station, date, today, null);
  const own = num(row[k]);
  const isToday = date === today;
  const pts: { label: string; v: number }[] = [];
  let trendNote = "";
  if (own != null) {
    const add = (label: string, r: WeatherRow | null) => {
      const q = num(r?.[k]);
      if (q != null) pts.push({ label, v: q });
    };
    add(isToday ? "昨日" : "1日前", x.prev);
    add(`${isToday ? "先週" : "1週前"}${x.prevWeek ? `の${weekdayOf(x.prevWeek.date)}曜` : ""}`, x.prevWeek);
    const before = x.before.filter((r) => num(r[k]) != null);
    const t = before.length >= P.month.minDays ? trendOf(before, own, k) : null;
    if (t?.clear) pts.push({ label: "1か月の流れ", v: +(own - t.off).toFixed(1) });
    else trendNote = t ? "この1か月は、はっきりした上がり下がりの流れが無い" : "";
  }
  const limit = addDays(today, P.month.aheadDays);
  const after = x.after.filter((r) => num(r[k]) != null && (r.type !== "forecast" || r.date <= limit));
  const ahead = own != null ? aheadOf(date, today, x.before.filter((r) => num(r[k]) != null), after, k) : null;
  const fc = row.type === "forecast";
  return (
    <>
      <SectionHead title="気温の比べ">
        <span className="dg-pick" role="group" aria-label="比べる気温">
          {(["max", "min", "temp"] as const).map((q) => (
            <Chip key={q} size="sm" on={k === q} tone={TONE[q]} onClick={() => setK(q)}>
              {CHIP[q]}
            </Chip>
          ))}
        </span>
      </SectionHead>
      <div className="dg-cmp" aria-live="polite">
        {own == null ? (
          <p className="ds-note">この日の{NAME[k]}がまだありません。</p>
        ) : (
          <>
            <NumberLine own={own} pts={pts} color={TONE[k]} label={`${NAME[k]}の比べ`} />
            {trendNote && <p className="ds-note">{trendNote}</p>}
            {ahead && (
              <p className="dg-cmp-foot">
                <span>この先{ahead.days}日の{NAME[k]}の平均は、直前の7日より</span>
                <b style={{ color: ahead.d === 0 ? undefined : ahead.d > 0 ? DATA.hot : DATA.cold }}>{signedText(ahead.d)}℃</b>
              </p>
            )}
            <p className="ds-note">
              右の数は この日 − 相手{fc ? "（見込み）" : ""}
            </p>
          </>
        )}
      </div>
    </>
  );
}

/** 相手ごとの印（昨日 ○・1週前 □・1か月の流れ ◇）。数直線の点と、下の一覧で同じ形。 */
const SHAPES = ["circle", "square", "diamond"] as const;
function Mark({ shape, x, y, r }: { shape: (typeof SHAPES)[number]; x: number; y: number; r: number }) {
  if (shape === "square") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} className="dg-pt" />;
  if (shape === "diamond") return <path d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} className="dg-pt" />;
  return <circle cx={x} cy={y} r={r} className="dg-pt" />;
}

/**
 * 数直線：この日（塗りの大きな点、名前は線の上）と、相手の印。相手の名前と値は、線の下の一覧に（12/1 渡辺さん「間隔が狭いとき見にくい」：
 * 点の横に名前を書くと、近い値どうしで重なっていた）。
 */
function NumberLine({ own, pts, color, label }: { own: number; pts: { label: string; v: number }[]; color: string; label: string }) {
  const W = 320;
  const vals = [own, ...pts.map((p) => p.v)];
  const lo = Math.floor(Math.min(...vals)) - 1;
  const hi = Math.ceil(Math.max(...vals)) + 1;
  const xOf = (q: number) => 16 + ((q - lo) / (hi - lo || 1)) * (W - 32);
  const step = hi - lo > 12 ? 4 : 2;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  const ox = xOf(own);
  return (
    <>
      <svg className="dg-line" viewBox={`0 0 ${W} 64`} role="img" aria-label={`${label}：この日 ${own.toFixed(1)}℃、${pts.map((p) => `${p.label} ${p.v.toFixed(1)}℃（差 ${signedText(diff(own, p.v))}）`).join("、")}`}>
        <line x1={16} x2={W - 16} y1={34} y2={34} className="dg-axis" />
        {ticks.map((t) => (
          <g key={t}>
            <line x1={xOf(t)} x2={xOf(t)} y1={30} y2={38} className="dg-axis" />
            <text x={xOf(t)} y={58} className="chart-tick" textAnchor="middle">
              {t}
            </text>
          </g>
        ))}
        {pts.map((p) => (
          <line key={`band-${p.label}`} x1={xOf(p.v)} x2={ox} y1={34} y2={34} stroke={color} strokeOpacity={0.25} strokeWidth={6} />
        ))}
        {pts.map((p, i) => (
          <Mark key={p.label} shape={SHAPES[i % SHAPES.length]} x={xOf(p.v)} y={34} r={5} />
        ))}
        <circle cx={ox} cy={34} r={8} fill={color} />
        <text x={ox} y={16} className="dg-own" textAnchor={ox > W - 60 ? "end" : ox < 60 ? "start" : "middle"} style={{ fill: color }}>
          この日 {own.toFixed(1)}
        </text>
      </svg>
      <ul className="dg-vs">
        {pts.map((p, i) => {
          const d = diff(own, p.v);
          return (
            <li key={p.label}>
              <svg className="dg-vs-mark" viewBox="0 0 14 14" aria-hidden>
                <Mark shape={SHAPES[i % SHAPES.length]} x={7} y={7} r={5} />
              </svg>
              <span className="dg-vs-k">{p.label}</span>
              <span className="dg-vs-v">{p.v.toFixed(1)}</span>
              <b className="dg-vs-d" style={{ color: d === 0 ? undefined : d > 0 ? DATA.hot : DATA.cold }}>
                {signedText(d)}℃
              </b>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** 1日の流れ：気温の線と雨の棒に、夜の陰と、時間の最高・最低の点。 */
function Flow({ hours, date, station }: { hours: WeatherRow[]; date: string; station: string }) {
  const night = useMemo(() => {
    const s = shownSun(date, station);
    return s.rise != null && s.set != null ? { rise: s.rise / 60, set: s.set / 60 } : null;
  }, [date, station]);
  return (
    <div className="ds-hours">
      <MiniDayChart rows={hours} otherRows={null} units night={night} extremes height={150} label={`${dateLabel(date)}の時間ごとの気温と降水。淡い所は日の出前と日の入り後`} />
    </div>
  );
}

/** 項目ごと：1つの絵と1つの数字。押すとその項目の画面。 */
function Tiles({
  row,
  hours,
  station,
  date,
  today,
  v,
  onPickItem,
  onPickAirq,
}: {
  row: WeatherRow;
  hours: WeatherRow[] | null;
  station: string;
  date: string;
  today: string;
  v: (k: string, u: string) => string;
  onPickItem?: (id: MetricId) => void;
  onPickAirq?: () => void;
}) {
  const rain = num(row.rain);
  const sun = num(row.sun);
  const dayLen = shownDayLength(shownSun(date, station)) / 60;
  const wind = hours ? windSummary(hours) : null;
  const windMax = num(row.windMax);
  const gust = num(row.gust);
  const hum = num(row.humidity);
  const pLo = hourlyExtreme(hours, "pressure", "min");
  const pHi = hourlyExtreme(hours, "pressure", "max");
  const visMin = hourlyExtreme(hours, "visibility", "min");
  const air = useAir(station, date, true);
  const pm = air.r?.hours.length ? airDay(air.r.hours) : null;
  const airOn = airInRange(date, today) && !air.unsupported;

  const tile = (id: string, head: ReactNode, body: ReactNode, onClick?: () => void) => (
    <div key={id} className="dg-tile">
      {onClick ? (
        <Button kind="quiet" className="dg-tile-btn" onClick={onClick}>
          <span className="dg-tile-head">{head}</span>
          {body}
        </Button>
      ) : (
        <div className="dg-tile-btn">
          <span className="dg-tile-head">{head}</span>
          {body}
        </div>
      )}
    </div>
  );
  const pick = (id: MetricId) => (onPickItem ? () => onPickItem(id) : undefined);

  return (
    <div className="dg-tiles">
      {tile(
        "rain",
        <>
          <span>降水</span>
          <span className="tone-rain">{rain == null ? "" : rain > 0 ? "雨あり" : "雨なし"}</span>
        </>,
        <>
          <b className="dg-v tone-rain">
            {v("rain", "mm")}
            <i>mm</i>
          </b>
          <svg className="dg-strip" viewBox="0 0 120 12" role="img" aria-label="1時間ごとの雨（降った時間を塗る）">
            {Array.from({ length: 24 }, (_, i) => {
              const r = num(hours?.find((h) => h.n === i + 1)?.rain);
              return <rect key={i} x={i * 5} y={1} width={4} height={10} className={r != null && r > 0 ? "dg-cell on" : r == null ? "dg-cell none" : "dg-cell"} style={r != null && r > 0 ? { opacity: Math.min(1, 0.35 + r / 5) } : undefined} />;
            })}
          </svg>
          <small className="dg-s">1時間ごと（降った時間を塗る）</small>
        </>,
        pick("rain"),
      )}
      {tile(
        "sun",
        <>
          <span>日照</span>
          <span>{sun != null && dayLen > 0 ? `昼の ${Math.round(Math.min(1, sun / dayLen) * 100)}%` : ""}</span>
        </>,
        <span className="dg-row">
          <Ring part={sun != null && dayLen > 0 ? Math.min(1, sun / dayLen) : null} color={DATA.sun} />
          <b className="dg-v tone-sun">
            {v("sun", "h")}
            <i>h</i>
          </b>
        </span>,
        pick("light"),
      )}
      {tile(
        "wind",
        <>
          <span>風</span>
          <span>{wind?.mode != null ? `主に${SECTORS[wind.mode]}` : ""}</span>
        </>,
        <>
          <span className="dg-row">
            {wind?.mode != null && (
              <svg className="dg-arrow" viewBox="0 0 30 30" aria-hidden>
                <circle cx="15" cy="15" r="13" className="dg-ring-bg" fill="none" strokeWidth={STROKE.hair} />
                {/* 風が吹いてくる向きから、吹いていく向きへ（16方位の n 番目、北から時計回り）。 */}
                <g transform={`rotate(${wind.mode * 22.5 + 180} 15 15)`}>
                  <path d="M15 4 L19 13 L15 11 L11 13 Z" fill={DATA.wind} />
                  <line x1="15" y1="11" x2="15" y2="25" stroke={DATA.wind} strokeWidth={STROKE.focus} />
                </g>
              </svg>
            )}
            <b className="dg-v tone-wind">
              {v("wind", "m/s")}
              <i>m/s 平均</i>
            </b>
          </span>
          <Bar value={windMax} max={25} color={DATA.wind} marks={[STORM.strong.mean, STORM.storm.mean]} label={`最大風速 ${windMax == null ? "—" : windMax.toFixed(1)}`} />
          <small className="dg-s">最大 {v("windMax", "m/s")}・瞬間 {v("gust", "m/s")} m/s{gust != null && gust >= STORM.strong.gust ? "（強風の目安）" : ""}</small>
        </>,
        pick("wind"),
      )}
      {tile(
        "humidity",
        <>
          <span>湿度</span>
          <span>1日の平均</span>
        </>,
        <span className="dg-row">
          <Ring part={hum == null ? null : hum / 100} color={DATA.humidity} />
          <b className="dg-v tone-humidity">
            {v("humidity", "%")}
            <i>%</i>
          </b>
        </span>,
        pick("humidity"),
      )}
      {tile(
        "pressure",
        <>
          <span>気圧</span>
          <span>1日の幅</span>
        </>,
        <>
          <b className="dg-v tone-pressure">
            {pLo == null || pHi == null ? "—" : `${pLo.toFixed(0)}〜${pHi.toFixed(0)}`}
            <i>hPa</i>
          </b>
          <Range lo={pLo} hi={pHi} min={980} max={1040} mark={1013} color={DATA.pressure} label="1013（標準）" />
        </>,
        pick("pressure"),
      )}
      {airOn &&
        tile(
          "air",
          <>
            <span>空気</span>
            <span>{air.r ? (air.r.kind === "forecast" ? "CAMS の予測" : "CAMS のモデル") : ""}</span>
          </>,
          <>
            <small className="dg-s dg-s-main">PM2.5 {pm?.pmMean != null ? `${Math.round(pm.pmMean)} µg/m³${pm.pmHours < 24 ? "（取れた時間の平均）" : ""}` : air.failed ? "取れませんでした" : air.r ? "なし" : "読み込み中"}</small>
            <Bar value={pm?.pmMean ?? null} max={PM25_STANDARD * 2} color={DATA.humidityLow} marks={[PM25_STANDARD]} label={`環境基準 ${PM25_STANDARD}`} />
            <small className="dg-s">見通しの最小 {visMin == null ? "—" : `${visMin.toFixed(1)} km`}</small>
          </>,
          onPickAirq,
        )}
    </div>
  );
}

/** 輪：part（0〜1）だけ塗る。値が無ければ輪だけ。 */
function Ring({ part, color }: { part: number | null; color: string }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="dg-ring" viewBox="0 0 42 42" aria-hidden>
      <circle cx="21" cy="21" r={r} fill="none" strokeWidth="6" className="dg-ring-bg" />
      {part != null && part > 0 && <circle cx="21" cy="21" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${c * part} ${c}`} strokeLinecap="round" transform="rotate(-90 21 21)" />}
    </svg>
  );
}

/** 棒：0 から value まで。marks は基準の目盛り（注意の黄）。 */
function Bar({ value, max, color, marks, label }: { value: number | null; max: number; color: string; marks: number[]; label: string }) {
  const W = 140;
  const x = (q: number) => Math.min(W, (q / max) * W);
  return (
    <svg className="dg-bar" viewBox={`0 0 ${W} 14`} role="img" aria-label={label}>
      <rect x={0} y={4} width={W} height={6} rx={3} className="dg-track" />
      {value != null && value > 0 && <rect x={0} y={4} width={Math.max(4, x(value))} height={6} rx={3} fill={color} />}
      {marks.map((m) => (
        <line key={m} x1={x(m)} x2={x(m)} y1={0} y2={14} className="dg-mark" />
      ))}
    </svg>
  );
}

/** 幅：lo〜hi を min〜max の中に。mark は基準の線。 */
function Range({ lo, hi, min, max, mark, color, label }: { lo: number | null; hi: number | null; min: number; max: number; mark: number; color: string; label: string }) {
  const W = 140;
  const x = (q: number) => Math.max(0, Math.min(W, ((q - min) / (max - min)) * W));
  return (
    <svg className="dg-bar" viewBox={`0 0 ${W} 24`} role="img" aria-label={`${min}〜${max} hPa の中の位置。${label}`}>
      <rect x={0} y={4} width={W} height={6} rx={3} className="dg-track" />
      {lo != null && hi != null && <rect x={x(lo)} y={4} width={Math.max(5, x(hi) - x(lo))} height={6} rx={3} fill={color} />}
      <line x1={x(mark)} x2={x(mark)} y1={0} y2={14} className="dg-axis" />
      <text x={x(mark)} y={23} className="chart-tick" textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}
