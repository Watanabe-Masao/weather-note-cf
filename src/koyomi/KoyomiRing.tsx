// 決まり：docs/koyomi.md（1 章の芯：開きたくなる・今その季節の中にいることが楽しくなる）。
// 一年の輪と今日の太陽（12/21 渡辺さん「一日、一日が過ぎて季節が変わっていく…今その中にいることが楽しくなるように」）。
// 輪は太陽の一年の通り道（視黄経）。下が冬至（太陽がいちばん低い）、左が春分、上が夏至、右が秋分で、時計回りに進む。
// 二十四節気は 15° ごとの目盛り、七十二候は 5° ごとの小さな点。今日の太陽の点は 1 日に約 1° 進む。
// 知る楽しさ（docs/koyomi.md 1 章）：上に今日の問いが 1 つ。押すか輪をなぞると答えが見える（問い → 触る → 気づく）。
// 輪の外の光の帯は、その日の昼の延び縮みの速さ（太いほど速い。金＝延びる、淡い＝縮む）。数は読ませず、形で気づかせる。
// 輪をなぞると季節を行き来でき、離すと今日へ戻る。輪の中は、その日の節気と候（暦の言葉）。
// 候に話（kouNotes.ts）があれば、輪の下に押せる行が出て、読みもののページ（KouStory.tsx）が開く。
import type { CSSProperties, PointerEvent, ReactNode } from "react";
import { useMemo, useRef, useState } from "react";
import { addDays } from "../../shared/dates";
import { dayEdges, clockOf, latLonOf, type Where } from "../../shared/dayParts";
import { koyomiSeasonOf } from "../../shared/koyomiSeason";
import { calendarDays, SOLAR_TERMS } from "../../shared/solarTerms";
import { solarTimes } from "../../shared/sunTimes";
import { Button } from "../ui/kit";
import { SEASON_ARCS, SEASON_VAR } from "./seasonColor";
import { kouOf, sunLongitude } from "./kou";
import { koyomiAskOf, NORTH_SOUTH, sentencesOf, type KoyomiAsk } from "./koyomiAsk";
import { koyomiNow } from "./koyomiNow";
import { KOU_NOTES, kouNoteOf } from "./kouNotes";
import { KouRow, KouStory, storiesOf } from "./KouStory";
import { SEKKI_NOTES } from "./sekkiNotes";
import { SekkiRow } from "./SekkiRow";
import { ORDER } from "./kouOrder";
import type { View } from "./kouTrail";

const R = { size: 320, r: 128, tick: 6, major: 12, label: 152 } as const;
const C = R.size / 2;
// 視黄経 L → 画面の角（度、右が 0、下が 90）：冬至 270° が下、春分 0° が左。
const phi = (L: number) => ((L - 180) * Math.PI) / 180;
const pt = (L: number, r: number) => [C + r * Math.cos(phi(L)), C + r * Math.sin(phi(L))] as const;
function arc(L1: number, L2: number, r: number) {
  const span = (((L2 - L1) % 360) + 360) % 360;
  const [x1, y1] = pt(L1, r);
  const [x2, y2] = pt(L1 + span, r);
  return `M${x1} ${y1} A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}
const MAJOR = SOLAR_TERMS.filter((t) => t.lon % 45 === 0);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const wd = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];
const dayLen = (d: string, w: Where) => {
  const { lat, lon } = latLonOf(w);
  const t = solarTimes(d, lat, lon);
  return t.set - t.rise; // 分（小数）
};

const speedWord = (sec: number) => {
  const a = Math.abs(sec);
  const dir = sec > 0 ? "延びる" : "縮む";
  if (a < 20) return "昼の長さは、ほとんど変わらない";
  if (a < 60) return `昼は、少しずつ${dir}`;
  if (a < 100) return `昼は、どんどん${dir}`;
  return `昼は、いちばん速く${dir}`;
};
// 挿絵は src/koyomi/art/kou-*.webp を名前で引く（KouNote の art.file）。絵を足しても、ここは書き換えない。
const ART_FILES = import.meta.glob<string>("./art/kou-*.webp", { eager: true, import: "default" });
const ART: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ART_FILES).map(([p, url]) => [p.slice("./art/".length, -".webp".length), url]),
);
const stories = storiesOf((name) => {
  const n = kouNoteOf(name, KOU_NOTES);
  return n ? { name, note: n, art: n.art && ART[n.art.file] } : null;
});
const Hm = ({ min }: { min: number }) => (
  <>
    {Math.floor(min / 60)}時間{Math.floor(min % 60)}分
  </>
);
/** 押しても太陽の動かない問い（水と空気・日が沈んだあとの明るさ）。 */
const stays = (ask: KoyomiAsk) => ask.basis === "words" || ask.basis === "dusk";
/** 確かめるボタンの言葉：太陽を答えの日へ動かす問いと、輪の下の数で比べる問い。 */
const goWord = (ask: KoyomiAsk) =>
  stays(ask) ? "答えを見る" : ask.kind === "speed" ? "光の帯で確かめる" : ask.basis === "pair" ? "札幌と那覇の昼を比べる" : ask.basis === "shrink" ? "夏至と秋分の昼と比べる" : "太陽を動かして確かめる";
const secText = (s: number) => (s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`);

/** 暦の本（候のページ・節気の扉・七十二候の糸）を、扉か糸から開く（もっと知るの節気・糸の入口、見直し 12）。 */
export function KoyomiBook({ view, today, onClose }: { view: Exclude<View, null>; today: string; onClose: () => void }) {
  const first = "door" in view ? ORDER.find((k) => k.term === view.door)?.name : kouOf(today).name;
  return <KouStory stories={stories} sekki={SEKKI_NOTES} start={first ?? kouOf(today).name} startView={view} today={today} onClose={onClose} />;
}

export function KoyomiRing({ today, station, placeName }: { today: string; station: Where; placeName: string }) {
  const [view, setView] = useState<string | null>(null);
  const drag = useRef(false);
  const day = view ?? today;
  const L0 = useMemo(() => sunLongitude(today), [today]);
  const L = useMemo(() => sunLongitude(day), [day]);
  const kou = useMemo(() => kouOf(day), [day]);
  const now = useMemo(() => koyomiNow(day), [day]);
  const season = koyomiSeasonOf(day);
  const termStart = SOLAR_TERMS.find((t) => t.ja === kou.term)?.lon ?? L;
  const len = dayLen(day, station);
  const diffSec = Math.round((len - dayLen(addDays(day, -1), station)) * 60);
  const shift = calendarDays(today, day);
  const ask = useMemo(() => koyomiAskOf(today, station, placeName), [today, station, placeName]);
  const [open, setOpen] = useState(false);
  const note = kouNoteOf(kou.name, KOU_NOTES);
  // 話は輪の下の押せる行から、読みもののページとして開く（KouStory.tsx）。
  const [story, setStory] = useState(false);
  // 節気の扉：輪の下の節気の行から開く（開いているあいだの節気の名）。
  const [door, setDoor] = useState<string | null>(null);
  // 光の帯：今日から 1 年の毎日の昼の延び縮み（秒/日）を、その日の太陽の位置に置く。
  const band = useMemo(() => {
    const out: { L: number; sec: number }[] = [];
    let prev = dayLen(addDays(today, -1), station);
    for (let i = 0; i < 366; i++) {
      const d = addDays(today, i);
      const v = dayLen(d, station);
      out.push({ L: sunLongitude(d), sec: (v - prev) * 60 });
      prev = v;
    }
    return out;
  }, [today, station]);
  const maxSec = Math.max(...band.map((b) => Math.abs(b.sec)));

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * R.size - C;
    const y = ((e.clientY - box.top) / box.height) * R.size - C;
    const Lp = (Math.atan2(y, x) * 180) / Math.PI + 180;
    const off = ((((Lp - L0 + 540) % 360) + 360) % 360) - 180; // 今日から −180〜+180°
    setView(addDays(today, Math.round(off / 0.9856)));
  };
  const end = () => {
    drag.current = false;
    setView(null);
    if (ask.kind === "speed") setOpen(true);
  };
  const reveal = () => {
    setOpen(true);
    if (ask.date) setView(ask.date);
  };
  const back = () => {
    setOpen(false);
    setView(null);
  };
  // 問いの根拠を数で（見直し 3）。差は分の引き算だとずれるので、時刻や長さを 2 つ並べる。
  // 答えを言ってしまう数（北と南・縮んだ分・90 日）は、確かめるを押してから出す。
  const edge = ask.basis === "set" ? "set" : "rise";
  const edgeName = edge === "rise" ? "日の出" : "日の入り";
  const edgeAt = (d: string, e: "rise" | "set" = edge) => clockOf(Math.round(solarTimes(d, latLonOf(station).lat, latLonOf(station).lon)[e]));
  const evidence: ReactNode[] = stays(ask)
    ? open && ask.basis === "dusk"
      ? [`日の入り ${edgeAt(day, "set")}　明るさが残るのは ${clockOf(Math.round(dayEdges(day, station).dusk))} ごろまで`] // 輪の真ん中の日の時刻
      : []
    : ask.basis === "both" && ask.ref
      ? (["rise", "set"] as const).map((e) => `${e === "rise" ? "日の出" : "日の入り"} ${edgeAt(day, e)}（${ask.ref!.name}の日は ${edgeAt(ask.ref!.date, e)}）`)
    : ask.basis === "len" && ask.ref
      ? [<>{ask.ref.name}の日の昼 <Hm min={dayLen(ask.ref.date, station)} /></>]
      : ask.basis === "pair"
        ? open
          ? NORTH_SOUTH.map((p) => <>{p.name} <Hm min={dayLen(day, p.id)} /></>)
          : []
        : ask.basis === "shrink"
          ? open && ask.shrink
            ? [<>夏至から {Math.round(ask.shrink.done)} 分縮んだ（秋分までに {Math.round(ask.shrink.all)} 分）</>]
            : []
          : ask.basis === "span"
            ? open && ask.span
              ? [<>昼の長い 90 日　{md(ask.span[0])}〜{md(ask.span[1])}</>]
              : []
            : ask.ref
              ? [`${edgeName} ${edgeAt(day)}（${ask.ref.name}の日は ${edgeAt(ask.ref.date)}）`]
              : [view ? `${edgeName} ${edgeAt(day)}（今日は ${edgeAt(today)}）` : `${edgeName} ${edgeAt(today)}`];
  const tone = season.kind === "ok" ? SEASON_VAR[season.season] : "var(--ink-secondary)";
  const next = now.kind === "ok" ? now.next : null;
  const untilNext = next?.date ? calendarDays(day, next.date) : null;

  return (
    <section className="koyomi-ring" aria-label="一年の輪と今日の太陽" style={{ "--koyomi-tone": tone } as CSSProperties} data-moving={view ? "" : undefined}>
      {/* 問いは読む文。押す所は下の丸いボタン 1 つ（12/22 暦のページ UI の見直し 1・2、渡辺さん「おすすめ通り」）。
          押したあと、答えはボタンのあった所に同じ高さで出し、横に「今日へ戻す」。 */}
      <div className="koyomi-ask">
        <p className="koyomi-ask-kind">今日の問い</p>
        <h3 className="koyomi-ask-q">
          {ask.q.split("、").map((part, i, all) => (
            <span key={i}>{i < all.length - 1 ? `${part}、` : part}</span>
          ))}
        </h3>
        {open ? (
          <p className="koyomi-ask-a">
            {sentencesOf(ask.a).map((t) => (
              <span key={t}>{t}</span>
            ))}
            <Button kind="quiet" className="koyomi-ask-back" onClick={back}>
              {stays(ask) ? "答えを閉じる" : "今日へ戻す"}
            </Button>
          </p>
        ) : (
          <Button kind="secondary" className="koyomi-ask-go" aria-expanded={false} onClick={reveal}>
            <span className="koyomi-ask-dot" aria-hidden />
            {goWord(ask)}
          </Button>
        )}
      </div>
      <div className="koyomi-ring-stage">
        <svg
          viewBox={`0 0 ${R.size} ${R.size}`}
          role="img"
          aria-label={`太陽の一年の通り道。今日の太陽は${kou.term}の${kou.part}。輪をなぞると、ほかの日へ動かせる`}
          onPointerDown={(e) => {
            drag.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={(e) => drag.current && move(e)}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <defs>
            <radialGradient id="koyomi-sun-glow">
              <stop offset="0" stopColor="var(--season-light)" stopOpacity="0.9" />
              <stop offset="1" stopColor="var(--season-light)" stopOpacity="0" />
            </radialGradient>
          </defs>
          {band.map((b, i) => {
            const w = (Math.abs(b.sec) / maxSec) * R.major * 1.1;
            const [x1, y1] = pt(b.L, R.r - R.major - 2);
            const [x2, y2] = pt(b.L, R.r - R.major - 2 - Math.max(w, 0.5));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={b.sec > 0 ? "koyomi-ring-grow" : "koyomi-ring-shrink"} />;
          })}
          {SEASON_ARCS.map((a) => (
            <path key={a.s} d={arc(a.from, a.to, R.r)} className="koyomi-ring-season" stroke={SEASON_VAR[a.s]} />
          ))}
          {/* 節気の瞬間が午後にある日（2027/1/5 の小寒 17:23 など）は、太陽がまだ節気の目盛りの手前。弧を描くと輪を一周してしまうので描かない */}
          {(L - termStart + 360) % 360 < 180 && <path d={arc(termStart, L, R.r)} className="koyomi-ring-now" />}
          {/* 立夏：昼の長い 90 日を、輪の外側に細い金の弧で（確かめるを押してから） */}
          {open && ask.span && <path d={arc(sunLongitude(ask.span[0]), sunLongitude(ask.span[1]), R.r + 9)} className="koyomi-ring-span" />}
          {Array.from({ length: 72 }, (_, i) => {
            const Lk = i * 5;
            const big = Lk % 45 === 0;
            const term = Lk % 15 === 0;
            const [x1, y1] = pt(Lk, R.r - (big ? R.major : term ? R.tick : 1));
            const [x2, y2] = pt(Lk, R.r + (big ? R.major : term ? R.tick : 1));
            return <line key={Lk} x1={x1} y1={y1} x2={x2} y2={y2} className={big ? "koyomi-ring-major" : term ? "koyomi-ring-term" : "koyomi-ring-kou"} />;
          })}
          {MAJOR.map((t) => {
            const [x, y] = pt(t.lon, R.label);
            return (
              <text key={t.id} x={x} y={y} className={t.ja === kou.term || t.ja === next?.ja ? "koyomi-ring-label is-near" : "koyomi-ring-label"} textAnchor="middle" dominantBaseline="middle">
                {t.ja}
              </text>
            );
          })}
          {/* 動かしたあとも今日の位置に白い輪を残す（見直し 5）：動かした日との離れ具合が見える */}
          {view && <circle cx={pt(L0, R.r)[0]} cy={pt(L0, R.r)[1]} r={5} className="koyomi-ring-today" />}
          <g className="koyomi-ring-sun" style={{ transform: `rotate(${L - L0}deg)` }}>
            <circle cx={pt(L0, R.r)[0]} cy={pt(L0, R.r)[1]} r={22} fill="url(#koyomi-sun-glow)" />
            <circle cx={pt(L0, R.r)[0]} cy={pt(L0, R.r)[1]} r={8} className="koyomi-ring-sun-disc" />
          </g>
        </svg>
        {/* 光の帯の名前（見直し 4）。冬至から夏至へ（左回り）が延びる側、夏至から冬至が縮む側 */}
        {/* 縦書き（writing-mode）は字体によって字が重なるので、1 字ずつ縦に積む */}
        {(["昼が延びる", "昼が縮む"] as const).map((w, i) => (
          <span key={w} className={i === 0 ? "koyomi-ring-side is-grow" : "koyomi-ring-side"} aria-hidden>
            {[...w].map((c, j) => (
              <i key={j}>{c}</i>
            ))}
          </span>
        ))}
        <div className="koyomi-ring-center" aria-live="polite">
          <p className="koyomi-ring-date">
            {md(day)}（{wd(day)}）{shift !== 0 && <span>{shift > 0 ? `${shift} 日後` : `${-shift} 日前`}</span>}
          </p>
          <p className="koyomi-ring-kind">二十四節気</p>
          <p className="koyomi-ring-term">{kou.term}</p>
          <p className="koyomi-ring-kou">
            <span>{kou.part}</span>
            {kou.name}
          </p>
          <p className="koyomi-ring-yomi">{kou.yomi}</p>
          {next && untilNext != null && <p className="koyomi-ring-next">{untilNext === 1 ? `明日は${next.ja}` : now.kind === "ok" && now.onDay ? `今日から${kou.term}` : `あと ${untilNext} 日で${next.ja}`}</p>}
        </div>
      </div>
      <p className="koyomi-ring-light">
        <span>{speedWord(diffSec)}</span>
        <small>
          {placeName}　<Hm min={len} />（前の日より{diffSec === 0 ? "ほぼ同じ" : ` ${secText(Math.abs(diffSec))}${diffSec > 0 ? "長い" : "短い"}`}）
        </small>
        {evidence.map((t, i) => (
          <small key={i} className="koyomi-ring-edge">
            {t}
          </small>
        ))}
      </p>
      <SekkiRow term={kou.term} onOpen={() => setDoor(kou.term)} />
      {note && <KouRow day={day} art={note.art && ART[note.art.file]} onOpen={() => setStory(true)} />}
      {door && <KoyomiBook view={{ door }} today={today} onClose={() => setDoor(null)} />}
      {story && note && <KouStory stories={stories} sekki={SEKKI_NOTES} start={kou.name} today={today} onClose={() => setStory(false)} />}
    </section>
  );
}
