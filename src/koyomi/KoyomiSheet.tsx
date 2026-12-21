// 決まり：docs/koyomi.md（役目・立ち振る舞い・中身の選び方）。
// 暦のカレンダー（12/21 渡辺さん「ここあたりに暦のカレンダーを」、見出しの下の暦の 1 行から開く）。
// 画面の組み立て（12/21 渡辺さん「このようなコンセプトで」）：上から 4 段。
//   01 現在地：今日の暦と次の節気（KoyomiNowCard）。今、季節のどこにいるのか。
//   02 全体像：暦と気象、2 つの季節の帯（YearBand）。1 年を通した季節の違いを知る。
//   03 詳しく見る：365 日の季節カレンダー（YearGrid、12/19 の見本の図）。1 日ずつ押して確かめる。
//   04 季節を知る：二十四節気（名前を押すと日と時刻）と、季節の読みもの（空の読みもの）。
// 暦の季節を言うときは「暦の上では」か節気の名前を付ける（shared/koyomiSeason.ts）。気温の数は出さない。
// 押した所の答えは吹き出し（FloatNote、design-system 4.2a）。
import { useMemo, useState } from "react";
import { KOYOMI_PARTS, KOYOMI_PREFIX, koyomiSeasonOf } from "../../shared/koyomiSeason";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import tojiThumb from "../reading/art/toji-thumb.webp";
import { TOJI_MINUTES, TOJI_PUBLISHED, TOJI_TITLE } from "../reading/catalog";
import { FloatNote } from "../ui/figures/FloatNote";
import { ChevronIcon } from "../ui/icons";
import { Button, IconButton } from "../ui/kit";
import { ReadingSheet } from "../ui/lazyScreens";
import { ModalSheet } from "../ui/ModalSheet";
import { SEASON_VAR, YearBand, YearGrid } from "./KoyomiFigures";
import { KoyomiRing } from "./KoyomiRing";
import type { Where } from "../../shared/dayParts";
import { CALENDAR_YEARS, type KoyomiDay, koyomiNow, meteoSeasonEnd, SEASON_START_MEANING, SEASON_START_TERM, termsOfYear } from "./koyomiNow";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const mdj = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
const wd = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];
const hm = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`;
const partOf = (ja: string) => KOYOMI_PARTS.find((p) => SOLAR_TERMS.find((t) => t.id === p.from)?.ja === ja)?.name ?? null;

function Head({ n, kicker, title }: { n: string; kicker: string; title: string }) {
  return (
    <header className="koyomi-sec">
      <span>
        {n}　{kicker}
      </span>
      <h3>{title}</h3>
    </header>
  );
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
    <ModalSheet title="暦のカレンダー" onClose={onClose} className="koyomi-sheet" size="fit">
      <KoyomiRing today={today} station={station} placeName={placeName} />

      <div className="koyomi-year">
        <IconButton label="前の年" size="sm" onClick={() => go(year - 1)} disabled={year <= first}>
          <ChevronIcon dir="left" />
        </IconButton>
        <b>{year} 年</b>
        <IconButton label="次の年" size="sm" onClick={() => go(year + 1)} disabled={year >= last}>
          <ChevronIcon dir="right" />
        </IconButton>
      </div>

      <Head n="02" kicker="全体像" title="暦と気象、2 つの季節の帯" />
      <YearBand year={year} today={today} />

      <Head n="03" kicker="詳しく見る" title="365 日の季節カレンダー" />
      <p className="koyomi-hint">ますを押すか横になぞると、その日の暦の季節と気象の季節が出ます。</p>
      <YearGrid year={year} today={today} picked={picked?.kind === "day" ? picked.d.date : null} onPick={(el, d) => setPicked({ el, kind: "day", d })} />

      <Head n="04" kicker="季節を知る" title="二十四節気と季節の読みもの" />
      {terms && (
        <ol className="koyomi-terms" aria-label={`${year} 年の二十四節気`}>
          {terms.map((t) => {
            const isNow = now.kind === "ok" && now.term.date === t.date;
            return (
              <li key={t.date}>
                <Button
                  kind="quiet"
                  size="sm"
                  className={isNow ? "koyomi-term-btn is-now" : t.date < today ? "koyomi-term-btn is-past" : "koyomi-term-btn"}
                  aria-current={isNow ? "date" : undefined}
                  onClick={(e) => toggle({ el: e.currentTarget, kind: "term", ja: t.ja, date: t.date, at: t.at })}
                >
                  {t.ja}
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
        節気の日と時刻は国立天文台の暦要項（中央標準時）。暦要項の出ている年だけ出します（翌年の分は毎年 2 月ごろ公表）。暦の季節は日の名前で、気温や天気から決めたものではありません。
      </p>

      {picked && (
        <FloatNote anchor={picked.el} open onClose={() => setPicked(null)} title={picked.kind === "day" ? `${mdj(picked.d.date)}（${wd(picked.d.date)}）` : `${picked.ja}　${md(picked.date)} ${hm(picked.at)}`}>
          {picked.kind === "day" ? <DayNote d={picked.d} /> : <p>{partOf(picked.ja) ? `${KOYOMI_PREFIX}${partOf(picked.ja)}の始まり` : "二十四節気の 1 つ"}</p>}
        </FloatNote>
      )}
      {reading && <ReadingSheet onClose={() => setReading(false)} />}
    </ModalSheet>
  );
}

/**
 * 押した日の吹き出し（12/21 渡辺さん「違いを知らせるのではなく、違いの意味を伝える」）：
 * 一言（暦は春を迎え、気象の季節はまだ冬。／暦も気象の季節も冬。）、2 つの季節とその始まり・終わり、
 * 暦の季節が先に来る日は四立の意味（暦の定義だけ。その日の気温や自然は言わない）。節気の日はその時刻。
 */
function DayNote({ d }: { d: KoyomiDay }) {
  const k = koyomiSeasonOf(d.date);
  if (k.kind !== "ok") return <p>気象の季節は{d.meteo}</p>;
  const ahead = k.season !== d.meteo;
  const start = SEASON_START_TERM[k.season];
  return (
    <>
      <p className="koyomi-note-lead">{ahead ? `暦は${k.season}を迎え、気象の季節はまだ${d.meteo}。` : `暦も気象の季節も${d.meteo}。`}</p>
      <dl className="koyomi-note-pair">
        <div>
          <dt>暦の季節</dt>
          <dd>
            <i style={{ background: SEASON_VAR[k.season] }} />
            {k.part}
          </dd>
          <dd className="koyomi-note-when">
            {mdj(k.seasonFrom)} {start.ja}から
          </dd>
        </div>
        <div>
          <dt>気象の季節</dt>
          <dd>
            <i style={{ background: SEASON_VAR[d.meteo] }} />
            {d.meteo}
          </dd>
          <dd className="koyomi-note-when">{mdj(meteoSeasonEnd(d.date))}まで</dd>
        </div>
      </dl>
      {ahead && <p className="koyomi-note-why">{SEASON_START_MEANING[k.season]}</p>}
      {d.term && d.termAt && (
        <p className="koyomi-note-when">
          {d.term}は {hm(d.termAt)}
        </p>
      )}
    </>
  );
}
