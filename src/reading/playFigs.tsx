// 空の読みもの：触って動かす扉の図（日付のスライダーと再生）。
// 12/21 渡辺さん「再生かスライダーで触れるようにし、静止画では伝えれない直感に響く設計を」。
// 動かすのは日付だけ。図は模式で、時刻の数は図に書かない（記事は仕組み、数は札）。言葉は図の動きの向き（遅く・早く…）だけ。
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { solarTimes } from "../../shared/sunTimes";
import { Button, Slider } from "../ui/kit";
import { TOJI_FACTS as F } from "./toji";

const DAY_MS = 86_400_000;

/** 年月日（"YYYY-MM-DD"）から n 日あとの年月日。 */
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}
export const md = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

/**
 * 再生の速さの決まり（2027-01-02 渡辺さん「全部のスライダーに共通で、再生スピードを規格化」「速い」）：
 * どの図も、つまみが左の端から右の端まで同じ時間で動く。図ごとの速さは持たない。途中から押したときは、残りのぶんだけ。
 */
export const PLAY_MS = 24_000;
/** 描き直しの間の下限（ミリ秒）。きざみの細かい図は、1 回で何目盛りか進めて、全体の時間をそろえる。 */
const FRAME_MS = 64;
/** 予定よりこれだけ（描き直し 16 回ぶん、およそ 1 秒）遅れたら、画面の裏にいたとみなす。 */
const AWAY_MS = 16 * FRAME_MS;
/** 再生を始めてから ms たったときの目盛り。 */
export const playAt = (from: number, count: number, ms: number) => Math.min(count - 1, from + Math.floor((ms * (count - 1)) / PLAY_MS + 1e-6));

/** 日付の目盛り：再生の印・スライダー・いまの日付。値は 0〜count-1 の日の番号。日付でない物を動かす図は unit に名前を渡す。再生の速さは PLAY_MS だけで決まる。 */
export function Scrub({ count, value, set, label, ticks, name, unit = "日付" }: { count: number; value: number; set: (v: number) => void; label: (i: number) => string; ticks: number[]; name: string; unit?: string }) {
  const [playing, setPlaying] = useState(false);
  const due = useRef(value); // 再生が次に見せるはずの所。図の側の札でほかの所へ動かされたら、そこで止める
  const start = useRef({ at: 0, from: 0 }); // 再生を始めた時刻と目盛り
  useEffect(() => {
    if (!playing) return;
    if (value >= count - 1 || value !== due.current) {
      setPlaying(false);
      return;
    }
    const { at, from } = start.current;
    const next = at + ((value + 1 - from) * PLAY_MS) / (count - 1);
    const wait = Math.max(FRAME_MS, next - performance.now());
    const planned = performance.now() + wait;
    const id = setTimeout(() => {
      // 別のアプリやタブへ移っていた間は数えない（戻ったときに、見ていないぶんを飛ばさない）
      const away = performance.now() - planned;
      if (away > AWAY_MS) start.current.at += away;
      due.current = Math.max(value + 1, playAt(from, count, performance.now() - start.current.at));
      set(due.current);
    }, wait);
    return () => clearTimeout(id);
  }, [playing, value, count, set]);
  const toggle = () => {
    const from = value >= count - 1 ? 0 : value;
    if (!playing) {
      due.current = from;
      start.current = { at: performance.now(), from };
      if (from !== value) set(from);
    }
    setPlaying(!playing);
  };
  return (
    <div className="rd-scrub" data-no-sheet-drag>
      <Button kind="quiet" className="rd-scrub-play" aria-label={playing ? "止める" : `${name}を再生`} aria-pressed={playing} onClick={toggle}>
        <svg viewBox="0 0 16 16" aria-hidden>
          {playing ? <path className="rd-scrub-ic" d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path className="rd-scrub-ic" d="M4 2.5l9.5 5.5L4 13.5z" />}
        </svg>
      </Button>
      <Slider
        className="rd-scrub-slider"
        min={0}
        max={count - 1}
        step={1}
        ticks={[...new Set(ticks)]} // 2 つの印が同じ日に重なる町がある（春分の図 2 の稚内・札幌）
        thumbs={[
          {
            value,
            label: `${name}の${unit}`,
            valueText: label(value),
            onChange: (v) => {
              setPlaying(false);
              set(v);
            },
          },
        ]}
      />
      <span className="rd-scrub-date" aria-hidden>
        {label(value)}
      </span>
    </div>
  );
}

/** 動きの向きの升（帯の図の結果と同じ形）。読み上げは文で。 */
export function Says({ date, cells, more = "" }: { date: string; cells: readonly (readonly [string, string])[]; more?: string }) {
  return (
    <>
      <p className="rd-band-ends rd-scrub-says" aria-hidden>
        {cells.map(([k, v]) => (
          <span key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </span>
        ))}
      </p>
      <p className="sr-only" aria-live="polite">
        {`${date}。` + cells.map(([k, v]) => `${k}は${v}`).join("、") + "。" + more}
      </p>
    </>
  );
}

/** 読みものの小さな表（図の下の比べ、補足の町ごとの値）。はじめの列が行の名前。children は表の下の注。 */
export const Table = ({ head, rows, children }: { head: readonly string[]; rows: readonly (readonly string[])[]; children?: ReactNode }) => (
  <>
    <table className="rd-table">
      <thead>
        <tr>
          {head.map((h, k) => (
            <th key={k} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, ...cells]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            {cells.map((x, k) => (
              <td key={k}>{x}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    {children}
  </>
);

// ---- 科学の扉：昼の弧が縮みながら遅い方へずれ、夕方の端が先に折り返す ----

/** 図の計算に使う所：日本の中ほどの緯度、日本標準時の子午線（経度による南中のずれが無い所）。地点の名前・時刻は出さない。 */
export const ARC_MODEL = { lat: 35, lon: 135 } as const;

/** 11 月 1 日から 1 月の終わりまでの、毎日の日の出・日の入り・中心（分、日本標準時）。 */
export function arcSeries(year: number = F.solstice.year) {
  const start = `${year}-11-01`;
  const end = `${year + 1}-01-31`;
  const n = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS) + 1;
  const days = Array.from({ length: n }, (_, i) => {
    const date = addDays(start, i);
    const { rise, set } = solarTimes(date, ARC_MODEL.lat, ARC_MODEL.lon);
    return { date, rise, set, mid: (rise + set) / 2 };
  });
  const argBy = (f: (d: (typeof days)[number]) => number) => days.reduce((b, d, i) => (f(d) < f(days[b]!) ? i : b), 0);
  return {
    days,
    /** 日の入りがいちばん早い日（夕方の折り返し）。 */
    setTurn: argBy((d) => d.set),
    /** 日の出がいちばん遅い日（朝の折り返し）。 */
    riseTurn: argBy((d) => -d.rise),
    solstice: days.findIndex((d) => d.date === F.solstice.date),
  };
}

/** 前の日（はじめの日は次の日）と比べた向き。 */
function dir(xs: readonly number[], i: number, later: string, earlier: string): string {
  const d = i > 0 ? xs[i]! - xs[i - 1]! : xs[i + 1]! - xs[i]!;
  return d > 0 ? later : earlier;
}

export function DayArcDoor() {
  const s = useMemo(() => arcSeries(), []);
  const [i, setI] = useState(s.solstice);
  const n = s.days.length;
  // 時刻（分）→ 横の位置。端と中心の動きは大きく描く（1 分を K px）。基準は 3 か月の動きの真ん中。
  const K = 1.2;
  const mean = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2;
  const rRef = mean(s.days.map((d) => d.rise));
  const sRef = mean(s.days.map((d) => d.set));
  const xR = (t: number) => 82 + (t - rRef) * K;
  const xS = (t: number) => 244 + (t - sRef) * K;
  const H = 92;
  const yOf = (k: number) => 114 + (112 * k) / (n - 1);
  const d = s.days[i]!;
  const xr = xR(d.rise);
  const xs = xS(d.set);
  const rx = (xs - xr) / 2;
  const ry = rx * 0.5;
  const xm = (xr + xs) / 2;
  const trail = (f: (k: number) => number, to = n - 1) =>
    Array.from({ length: to + 1 }, (_, k) => `${k ? "L" : "M"}${f(k).toFixed(1)} ${yOf(k).toFixed(1)}`).join("");
  const fr = (k: number) => xR(s.days[k]!.rise);
  const fs = (k: number) => xS(s.days[k]!.set);
  const fm = (k: number) => (fr(k) + fs(k)) / 2;
  const months = s.days.flatMap((x, k) => (x.date.endsWith("-01") ? [[k, `${Number(x.date.slice(5, 7))}月`] as const] : []));
  const rises = s.days.map((x) => x.rise);
  const sets = s.days.map((x) => x.set);
  const lens = s.days.map((x) => x.set - x.rise);
  const cells = [
    ["日の出", i === s.riseTurn ? "折り返し" : dir(rises, i, "遅く", "早く")],
    ["日の入り", i === s.setTurn ? "折り返し" : dir(sets, i, "遅く", "早く")],
    ["昼", i === s.solstice ? "いちばん短い" : dir(lens, i, "長く", "短く")],
  ] as const;
  return (
    <div className="rd-play">
      <svg viewBox="0 26 320 206" role="img" aria-label="模式図：11 月から 1 月まで、昼の弧は冬至まで縮み、そのまん中は日ごとに遅い方へずれていく。夕方の端は冬至より前に、朝の端は冬至より後に折り返す">
        <line className="rd-dr-base" x1="14" y1={H} x2="306" y2={H} />
        <path className="rd-dr-main" d={`M${xr.toFixed(1)} ${H}A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 1 ${xs.toFixed(1)} ${H}`} />
        <line className="rd-dr-mid" x1={xm} y1={H - ry} x2={xm} y2={H + 4} />
        <circle className="rd-dr-sun" cx={xm} cy={H - ry} r="5" />
        {/* 端の名前は弧の外に（冬至のころは弧が狭く、内に置くと線に重なった） */}
        <T x={xr - 5} y={H - 4} k="rd-dt-key" a="end">
          日の出
        </T>
        <T x={xs + 5} y={H - 4} k="rd-dt-key" a="start">
          日の入り
        </T>
        <T x={xm + 9} y={H - ry - 4} k="rd-dt-key" a="start">
          まん中
        </T>
        {/* 下：日ごとの端と中心の足あと（上から下へ日が進む）。 */}
        <path className="rd-dr-before" d={trail(fr)} />
        <path className="rd-dr-before" d={trail(fs)} />
        <path className="rd-dr-before" d={trail(fm)} />
        <path className="rd-dr-trail" d={trail(fr, i)} />
        <path className="rd-dr-trail" d={trail(fs, i)} />
        <path className="rd-dr-trail rd-dr-trail-mid" d={trail(fm, i)} />
        <line className="rd-dr-base rd-dr-dash" x1="14" y1={yOf(s.solstice)} x2="306" y2={yOf(s.solstice)} />
        <T x={306} y={yOf(s.solstice) - 4} k="rd-dt-faint" a="end">
          冬至
        </T>
        <T x={14} y={104} k="rd-dt-faint" a="start">
          ↓ 日が進む
        </T>
        {months.map(([k, m]) => (
          <T key={k} x={14} y={yOf(k) + 3} k="rd-dt-faint" a="start">
            {m}
          </T>
        ))}
        <circle className="rd-dr-ring" cx={fs(s.setTurn)} cy={yOf(s.setTurn)} r="3" />
        <T x={fs(s.setTurn) + 7} y={yOf(s.setTurn) + 3} k="rd-dt-faint" a="start">
          夕方の折り返し
        </T>
        <circle className="rd-dr-ring" cx={fr(s.riseTurn)} cy={yOf(s.riseTurn)} r="3" />
        <T x={fr(s.riseTurn) - 7} y={yOf(s.riseTurn) + 3} k="rd-dt-faint" a="end">
          朝の折り返し
        </T>
        <line className="rd-dr-now" x1="14" y1={yOf(i)} x2="306" y2={yOf(i)} />
        <circle className="rd-dr-sun" cx={fr(i)} cy={yOf(i)} r="3" />
        <circle className="rd-dr-sun" cx={fs(i)} cy={yOf(i)} r="3" />
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s.days[k]!.date)} ticks={[s.setTurn, s.solstice, s.riseTurn]} name="昼の弧" />
      <Says date={md(d.date)} cells={cells} />
    </div>
  );
}

// ---- 季節の扉：昼の長さの谷と寒さの谷のずれ（日付を動かすと、昼は長くなり始めても寒さはまだ深まる） ----

/** 月日（"12-22"）を、11 月 1 日からの日数に（模式の横の位置。閏年は問わない）。 */
const DAYS_BEFORE = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
export function fromNov1(mmdd: string): number {
  const [m, d] = mmdd.split("-").map(Number) as [number, number];
  const doy = DAYS_BEFORE[m - 1]! + d - 1;
  return (doy - 304 + 365) % 365;
}

export const T = ({ x, y, k = "", a = "middle", children }: { x: number; y: number; k?: string; a?: "start" | "middle" | "end"; children: ReactNode }) => (
  <text x={x} y={y} textAnchor={a} className={`rd-dt ${k}`}>
    {children}
  </text>
);

/**
 * 季節の扉のつまみが動く日の一覧：その冬の 11 月 1 日から 3 月 31 日まで。
 * 日数を直に書かず、始まりと終わりの日から作る（うるう年の冬は 2 月 29 日が入って 152 日、ほかは 151 日）。
 */
export function seasonDays(year: number = F.solstice.year): string[] {
  const start = `${year}-11-01`;
  const end = `${year + 1}-03-31`;
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** year は、つまみの日付の一覧を作る冬の年（既定は本文の冬至の年）。うるう年の冬を画面で確かめるときに替える。 */
export function SeasonDoor({ year }: { year?: number } = {}) {
  const dates = seasonDays(year);
  const x0 = 20, x1 = 300, span = dates.length - 1; // はじめの日を 0 と数える。つまみの終わりは 3 月 31 日
  const xOf = (d: number) => x0 + ((x1 - x0) * d) / span;
  const at = (mmdd: string) => dates.findIndex((d) => d.slice(5) === mmdd); // 日付の一覧の中の番号（うるう年の冬でもずれない）
  const light = at(F.solstice.date.slice(5));
  const cold = [at(F.normals.bottom.from), at(F.normals.bottom.to)] as const;
  const coldMid = (cold[0] + cold[1]) / 2;
  const [i, setI] = useState(light);
  // y は下ほど大きい。谷（bottom の日）が low に来て、図の端でいちばん高くても rise まで上がる形（cos の谷を図の幅でならす）。
  const curve = (bottom: number, low: number, rise: number) => {
    const up = (d: number) => 1 - Math.cos((2 * Math.PI * (d - bottom)) / 365);
    const most = Math.max(up(0), up(span));
    return (d: number) => low - (rise * up(d)) / most;
  };
  const yL = curve(light, 76, 52);
  const yC = curve(coldMid, 88, 52);
  const path = (f: (d: number) => number) => Array.from({ length: span + 1 }, (_, d) => `${d ? "L" : "M"}${xOf(d).toFixed(1)} ${f(d).toFixed(1)}`).join("");
  const months = ["11月", "12月", "1月", "2月", "3月"];
  const starts = dates.flatMap((d, k) => (d.endsWith("-01") ? [k] : []));
  const dateOf = (d: number) => md(dates[d]!);
  const cells = [
    ["昼の長さ", i === light ? "いちばん短い" : i < light ? "短く" : "長く"],
    ["寒さ（平年）", i >= cold[0] && i <= cold[1] ? "底のころ" : i < cold[0] ? "深まる" : "ゆるむ"],
  ] as const;
  return (
    <div className="rd-play">
      <svg viewBox="0 0 320 120" role="img" aria-label="模式図：昼の長さがいちばん短いのは冬至。平年の気温がいちばん低いのは、それより後の 1 月下旬から 2 月上旬">
        <rect className="rd-dr-zone" x={xOf(cold[0])} y="12" width={xOf(cold[1]) - xOf(cold[0])} height="88" />
        <line className="rd-dr-base" x1={x0} y1="100" x2={x1} y2="100" />
        {starts.map((d, k) => (
          <g key={d}>
            <line className="rd-dr-base" x1={xOf(d)} y1="100" x2={xOf(d)} y2="104" />
            <T x={xOf(d) + 3} y={114} k="rd-dt-faint" a="start">
              {months[k]}
            </T>
          </g>
        ))}
        <path className="rd-dr-main" d={path(yL)} />
        <path className="rd-dr-sub" d={path(yC)} />
        <T x={xOf(light) - 5} y={94} k="rd-dt-key" a="end">
          冬至
        </T>
        <T x={xOf(coldMid)} y={24}>
          寒さの底
        </T>
        <line className="rd-dr-main" x1={x0 + 2} y1="10" x2={x0 + 16} y2="10" />
        <T x={x0 + 20} y={13.5} k="rd-dt-faint" a="start">
          昼の長さ
        </T>
        <line className="rd-dr-sub" x1={x0 + 2} y1="24" x2={x0 + 16} y2="24" />
        <T x={x0 + 20} y={27.5} k="rd-dt-faint" a="start">
          気温（模式）
        </T>
        <line className="rd-dr-now" x1={xOf(i)} y1="8" x2={xOf(i)} y2="100" />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(i)} cy={yC(i)} r="4" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yL(i)} r="4" />
      </svg>
      <Scrub count={span + 1} value={i} set={setI} label={dateOf} ticks={[light, cold[0], cold[1]]} name="季節" />
      <Says date={dateOf(i)} cells={cells} />
    </div>
  );
}
