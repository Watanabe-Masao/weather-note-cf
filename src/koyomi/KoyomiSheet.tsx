// 決まり：docs/koyomi.md（1 章の芯：知る楽しさ。情報を主体にしない）。
// 暦のページ（12/21 渡辺さん「ここあたりに暦のカレンダーを」、見出しの下の暦の 1 行から開く）。
// 上：今日の問いと一年の輪（KoyomiRing）。開くたびに少し違い、触ると答えが見える。ここが主役。
// 下：「もっと知る」を開いた奥に、2 つの季節の物差し（YearBand、なぞるとその日の 2 つの季節が下に出る）・二十四節気の並び・七十二候の糸への入口・読みもの。
//   どの段も見出しは「その段が答える問い」。答えを先に、数や表は根拠として小さく。
// 暦の季節を言うときは「暦の上では」か節気の名前を付ける（shared/koyomiSeason.ts）。気温の数は出さない。
import { useMemo, useState } from "react";
import type { Where } from "../../shared/dayParts";
import { KOYOMI_PARTS, KOYOMI_PREFIX, koyomiSeasonOf } from "../../shared/koyomiSeason";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import tojiThumb from "../reading/art/toji-thumb.webp";
import "../reading/readEntry.css";
import { TOJI_MINUTES, TOJI_PUBLISHED, TOJI_TITLE } from "../reading/catalog";
import { ChevronIcon } from "../ui/icons";
import { Button, IconButton } from "../ui/kit";
import { ReadingSheet, ReadingShelf } from "../ui/lazyScreens";
import { ModalSheet } from "../ui/ModalSheet";
import { YearBand } from "./KoyomiFigures";
import { SEASON_VAR } from "./seasonColor";
import { KoyomiBook, KoyomiRing } from "./KoyomiRing";
import { KoyomiPlace } from "./koyomiPlace";
import type { View } from "./kouTrail";
import { CALENDAR_YEARS, type KoyomiDay, koyomiNow, koyomiYear, meteoSeasonEnd, SEASON_START_MEANING, SEASON_START_TERM, termsOfYear } from "./koyomiNow";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const wd = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];
const mdw = (d: string) => `${md(d)}（${wd(d)}）`;

// 二十四節気の 3 つの段（docs/koyomi.md 3 章）：二至二分（太陽が決める節目）・四立（その間の季節の始まり）・残りの 16。
const lonOf = (ja: string) => SOLAR_TERMS.find((t) => t.ja === ja)?.lon ?? 0;
const tierOf = (ja: string) => (lonOf(ja) % 90 === 0 ? "solstice" : lonOf(ja) % 45 === 0 ? "start" : "between");
function Head({ q }: { q: string }) {
  return <h3 className="koyomi-sec">{q}</h3>;
}

export function KoyomiSheet({ today, station, placeName, onClose }: { today: string; station: Where; placeName: string; onClose: () => void }) {
  const now = useMemo(() => koyomiNow(today), [today]);
  const first = CALENDAR_YEARS[0];
  const last = CALENDAR_YEARS[CALENDAR_YEARS.length - 1];
  const [year, setYear] = useState(() => Math.min(Math.max(+today.slice(0, 4), first), last));
  const [reading, setReading] = useState(false);
  const [book, setBook] = useState<Exclude<View, null> | null>(null);
  // もっと知るの図は今年（年の送りは節気の一覧だけ）
  const place = useMemo(() => ({ station, placeName }), [station, placeName]);
  const thisYear = Math.min(Math.max(+today.slice(0, 4), first), last);
  // 帯でなぞった日（はじめは今日）。その日の 2 つの季節は帯のすぐ下にいつも出す（12/22 渡辺さん「A」）。
  const days = useMemo(() => koyomiYear(thisYear)?.flat() ?? [], [thisYear]);
  const [pickedDate, setPickedDate] = useState(today);
  const picked = days.find((d) => d.date === pickedDate) ?? days.find((d) => d.date === today) ?? days[0];
  const terms = useMemo(() => termsOfYear(year), [year]);
  const go = (y: number) => setYear(y);

  return (
    <ModalSheet title="暦" onClose={onClose} className="koyomi-sheet" size="fit">
      {/* 地点は暦の本の扉（節気の問い）でも使う */}
      <KoyomiPlace.Provider value={place}>
      <KoyomiRing today={today} station={station} placeName={placeName} />

      <details className="koyomi-more">
        <summary>もっと知る</summary>
        <Head q="暦の春と、気象の春。始まる日は同じ？" />
        <YearBand year={thisYear} today={today} picked={picked?.date ?? today} onPick={(d) => setPickedDate(d.date)}>
          {picked && (
            <div className="koyomi-band-day" aria-live="polite">
              <p className="koyomi-band-day-head">
                <span>{mdw(picked.date)}</span>
                <span>帯をなぞると、ほかの日が出ます</span>
              </p>
              <DayNote d={picked} />
            </div>
          )}
        </YearBand>

        <Head q="二十四節気は、何を刻む？" />
        <p className="koyomi-answer">太陽の一年の通り道を、24 に分けた節目です</p>
        <p className="koyomi-lead">太い字が冬至・春分・夏至・秋分、その間に季節の始まりの立春・立夏・立秋・立冬があります。押すと、その節気の扉が開きます。</p>
        {/* 年で変わるのは一覧だけなので、年の送りは一覧のそば（見直し 10） */}
        <div className="koyomi-year">
          <IconButton label="前の年" size="sm" onClick={() => go(year - 1)} disabled={year <= first}>
            <ChevronIcon dir="left" />
          </IconButton>
          <b>{year} 年</b>
          <IconButton label="次の年" size="sm" onClick={() => go(year + 1)} disabled={year >= last}>
            <ChevronIcon dir="right" />
          </IconButton>
        </div>

        {terms && (
          <ol className="koyomi-terms" aria-label={`${year} 年の二十四節気`}>
            {terms.map((t) => {
              const isNow = now.kind === "ok" && now.term.date === t.date;
              const cls = ["koyomi-term-btn", `is-${tierOf(t.ja)}`, isNow ? "is-now" : t.date < today ? "is-past" : ""].filter(Boolean).join(" ");
              return (
                <li key={t.date}>
                  <Button kind="quiet" size="sm" className={cls} aria-current={isNow ? "date" : undefined} onClick={() => setBook({ door: t.ja })}>
                    <span>{t.ja}</span>
                    <small>{md(t.date)}</small>
                  </Button>
                </li>
              );
            })}
          </ol>
        )}
        {/* 暦の本への入口（見直し 12）：節気は押すと扉、ここから七十二候の糸へ */}
        <Button kind="quiet" className="koyomi-to-threads" onClick={() => setBook({ index: true })}>
          <span>
            <small>七十二候の糸</small>
            一年の 72 の候を、9 本の糸でたどる
          </span>
          <ChevronIcon dir="right" />
        </Button>
        {/* 開発の画面では、季節の空と共通ページも並べる（下書き）。本番は冬至の 1 行だけ */}
        {ReadingShelf && <ReadingShelf today={today} />}
        {!ReadingShelf && TOJI_PUBLISHED && (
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

      {book && <KoyomiBook view={book} today={today} onClose={() => setBook(null)} />}
      {reading && <ReadingSheet onClose={() => setReading(false)} />}
      </KoyomiPlace.Provider>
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
