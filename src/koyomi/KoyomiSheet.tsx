// 決まり：docs/koyomi.md（1 章の芯：知る楽しさ。情報を主体にしない）。
// 暦のページ（12/21 渡辺さん「ここあたりに暦のカレンダーを」、見出しの下の暦の 1 行から開く）。
// 上：今日の問いと一年の輪（KoyomiRing）。開くたびに少し違い、触ると答えが見える。ここが主役。
// 下：「もっと知る」を開いた奥に、2 つの季節の物差し（YearBand）・1 日ずつのます（YearGrid）・二十四節気の並び・読みもの。
//   どの段も見出しは「その段が答える問い」。答えを先に、数や表は根拠として小さく。
// 暦の季節を言うときは「暦の上では」か節気の名前を付ける（shared/koyomiSeason.ts）。気温の数は出さない。
// 押した所の答えは吹き出し（FloatNote、design-system 4.2a）。
import { useMemo, useState } from "react";
import type { Where } from "../../shared/dayParts";
import { KOYOMI_PARTS, KOYOMI_PREFIX, koyomiSeasonOf } from "../../shared/koyomiSeason";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import tojiThumb from "../reading/art/toji-thumb.webp";
import { TOJI_MINUTES, TOJI_PUBLISHED, TOJI_TITLE } from "../reading/catalog";
import { FloatNote } from "../ui/figures/FloatNote";
import { ChevronIcon } from "../ui/icons";
import { Button, IconButton } from "../ui/kit";
import { ReadingSheet } from "../ui/lazyScreens";
import { ModalSheet } from "../ui/ModalSheet";
import { YearBand, YearGrid } from "./KoyomiFigures";
import { SEASON_VAR } from "./seasonColor";
import { KoyomiRing } from "./KoyomiRing";
import { CALENDAR_YEARS, type KoyomiDay, koyomiNow, meteoSeasonEnd, SEASON_START_MEANING, SEASON_START_TERM, termsOfYear } from "./koyomiNow";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const wd = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];
const mdw = (d: string) => `${md(d)}（${wd(d)}）`;
const hm = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`;
const partOf = (ja: string) => KOYOMI_PARTS.find((p) => SOLAR_TERMS.find((t) => t.id === p.from)?.ja === ja) ?? null;

// 二十四節気の 3 つの段（docs/koyomi.md 3 章）：二至二分（太陽が決める節目）・四立（その間の季節の始まり）・残りの 16。
const lonOf = (ja: string) => SOLAR_TERMS.find((t) => t.ja === ja)?.lon ?? 0;
const tierOf = (ja: string) => (lonOf(ja) % 90 === 0 ? "solstice" : lonOf(ja) % 45 === 0 ? "start" : "between");
const SOLSTICE_WORDS: Record<string, string> = {
  冬至: "太陽がいちばん南に寄り、昼が一年でいちばん短くなる日。",
  夏至: "太陽がいちばん北に寄り、昼が一年でいちばん長くなる日。",
  春分: "太陽が赤道の真上を通り、昼と夜の長さがほぼ同じになる日。",
  秋分: "太陽が赤道の真上を通り、昼と夜の長さがほぼ同じになる日。",
};
/** 前後の大きな節目（二至二分・四立）の名前：「立冬と冬至の間」。 */
function between(ja: string): string {
  const L = lonOf(ja);
  const lo = SOLAR_TERMS.find((t) => t.lon === Math.floor(L / 45) * 45)?.ja;
  const hi = SOLAR_TERMS.find((t) => t.lon === (Math.floor(L / 45) * 45 + 45) % 360)?.ja;
  return `${lo}と${hi}の間を刻む節目。`;
}
function termWords(ja: string): string {
  const tier = tierOf(ja);
  if (tier === "solstice") return SOLSTICE_WORDS[ja];
  if (tier === "start") {
    const s = (Object.keys(SEASON_START_TERM) as (keyof typeof SEASON_START_TERM)[]).find((k) => SEASON_START_TERM[k].ja === ja);
    return s ? SEASON_START_MEANING[s] : "";
  }
  const p = partOf(ja);
  return `${between(ja)}${p ? `${KOYOMI_PREFIX}${p.name}の始まり。` : ""}`;
}

function Head({ q }: { q: string }) {
  return <h3 className="koyomi-sec">{q}</h3>;
}

type Picked = { el: Element; kind: "day"; d: KoyomiDay } | { el: Element; kind: "term"; ja: string; date: string; at: string };

export function KoyomiSheet({ today, station, placeName, onClose }: { today: string; station: Where; placeName: string; onClose: () => void }) {
  const now = useMemo(() => koyomiNow(today), [today]);
  const first = CALENDAR_YEARS[0];
  const last = CALENDAR_YEARS[CALENDAR_YEARS.length - 1];
  const [year, setYear] = useState(() => Math.min(Math.max(+today.slice(0, 4), first), last));
  const [picked, setPicked] = useState<Picked | null>(null);
  const [reading, setReading] = useState(false);
  const terms = useMemo(() => termsOfYear(year), [year]);
  const go = (y: number) => {
    setPicked(null);
    setYear(y);
  };
  const toggle = (p: Picked) => setPicked((cur) => (cur && cur.el === p.el ? null : p));

  return (
    <ModalSheet title="暦" onClose={onClose} className="koyomi-sheet" size="fit">
      <KoyomiRing today={today} station={station} placeName={placeName} />

      <details className="koyomi-more">
        <summary>もっと知る</summary>
        <div className="koyomi-year">
          <IconButton label="前の年" size="sm" onClick={() => go(year - 1)} disabled={year <= first}>
            <ChevronIcon dir="left" />
          </IconButton>
          <b>{year} 年</b>
          <IconButton label="次の年" size="sm" onClick={() => go(year + 1)} disabled={year >= last}>
            <ChevronIcon dir="right" />
          </IconButton>
        </div>

        <Head q="暦の春と、気象の春。始まる日は同じ？" />
        <YearBand year={year} today={today} />

        <Head q="この日は、暦と気象で何の季節？" />
        <p className="koyomi-hint">ますの上半分が暦、下半分が気象の季節。押すか横になぞると、その日が出ます。</p>
        <YearGrid year={year} today={today} picked={picked?.kind === "day" ? picked.d.date : null} onPick={(el, d) => setPicked({ el, kind: "day", d })} />

        <Head q="二十四節気は、何を刻む？" />
        <p className="koyomi-lead">太陽の一年の通り道を、24 に分けた節目です。太い字が冬至・春分・夏至・秋分、その間に季節の始まりの立春・立夏・立秋・立冬があります。</p>
        {terms && (
          <ol className="koyomi-terms" aria-label={`${year} 年の二十四節気`}>
            {terms.map((t) => {
              const isNow = now.kind === "ok" && now.term.date === t.date;
              const cls = ["koyomi-term-btn", `is-${tierOf(t.ja)}`, isNow ? "is-now" : t.date < today ? "is-past" : ""].filter(Boolean).join(" ");
              return (
                <li key={t.date}>
                  <Button kind="quiet" size="sm" className={cls} aria-current={isNow ? "date" : undefined} onClick={(e) => toggle({ el: e.currentTarget, kind: "term", ja: t.ja, date: t.date, at: t.at })}>
                    <span>{t.ja}</span>
                    <small>{md(t.date)}</small>
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
        {TOJI_PUBLISHED && (
          <Button kind="quiet" className="nw-read koyomi-read" aria-haspopup="dialog" onClick={() => setReading(true)}>
            <img className="nw-read-thumb" src={tojiThumb} alt="" width={64} height={64} loading="lazy" decoding="async" />
            <span className="nw-read-text">
              <span className="nw-read-kicker">空の読みもの　冬至</span>
              <span className="nw-read-title">{TOJI_TITLE}</span>
              <span className="nw-read-meta">約 {TOJI_MINUTES} 分の読みもの</span>
            </span>
            <span className="nw-read-go" aria-hidden>
              ›
            </span>
          </Button>
        )}
        <p className="ds-note koyomi-source">
          節気の日と時刻は国立天文台の暦要項（中央標準時）。暦要項の出ている年だけ出します（翌年の分は毎年 2 月ごろ公表）。七十二候の名前は国立天文台 暦Wiki の表（宝暦暦以降）から、区切りは太陽が 5° 進むごと。暦の季節は太陽の位置で決めた区切りで、気温や天気から決めたものではありません。
        </p>
      </details>

      {picked && (
        <FloatNote anchor={picked.el} open onClose={() => setPicked(null)} title={picked.kind === "day" ? mdw(picked.d.date) : `${picked.ja}　${mdw(picked.date)}`}>
          {picked.kind === "day" ? (
            <DayNote d={picked.d} />
          ) : (
            <>
              <p>{termWords(picked.ja)}</p>
              <p className="koyomi-note-when">{hm(picked.at)}　太陽がこの位置に来る瞬間（暦要項）</p>
            </>
          )}
        </FloatNote>
      )}
      {reading && <ReadingSheet onClose={() => setReading(false)} />}
    </ModalSheet>
  );
}

/**
 * 押した日の吹き出し（12/21 渡辺さん「違いを知らせるのではなく、違いの意味を伝える」）：
 * 一言（暦は春を迎え、気象の季節はまだ冬。／暦も気象の季節も冬。）、2 つの季節（同じ粒：四季と四季。細かい呼び名は添える）、
 * 暦の季節が先に来る日は四立の意味（暦の定義だけ。その日の気温や自然は言わない）。読み違えやすい呼び名は正本の注意を添える。
 */
function DayNote({ d }: { d: KoyomiDay }) {
  const k = koyomiSeasonOf(d.date);
  if (k.kind !== "ok") return <p>気象の季節は{d.meteo}</p>;
  const ahead = k.season !== d.meteo;
  const start = SEASON_START_TERM[k.season];
  const part = KOYOMI_PARTS.find((p) => p.name === k.part);
  const end = meteoSeasonEnd(d.date);
  return (
    <>
      <p className="koyomi-note-lead">{ahead ? `暦は${k.season}を迎え、気象の季節はまだ${d.meteo}。` : `暦も気象の季節も${d.meteo}。`}</p>
      <dl className="koyomi-note-pair">
        <div>
          <dt>暦の季節</dt>
          <dd>
            <i style={{ background: SEASON_VAR[k.season] }} />
            {k.season}
          </dd>
          <dd className="koyomi-note-when">
            {KOYOMI_PREFIX}
            {k.part}
          </dd>
          <dd className="koyomi-note-when">
            {md(k.seasonFrom)} {start.ja}から
          </dd>
        </div>
        <div>
          <dt>気象の季節</dt>
          <dd>
            <i style={{ background: SEASON_VAR[d.meteo] }} />
            {d.meteo}
          </dd>
          <dd className="koyomi-note-when">{md(end)}まで</dd>
        </div>
      </dl>
      {ahead && <p className="koyomi-note-why">{SEASON_START_MEANING[k.season]}</p>}
      {part?.name === "初春" && <p className="koyomi-note-when">ここでの初春（しょしゅん）は、新年の「はつはる」とは別の意味です。</p>}
    </>
  );
}
