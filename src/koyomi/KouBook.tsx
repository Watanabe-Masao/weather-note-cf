// 暦の本の部品：候のページの終わり（糸の枠・暦の小さな話・資料）、節気の扉（七十二候の糸は KouIndex.tsx。12/22 UI 担当の見本
// koyomi-head/暦の骨組み_見本_目次・節気の扉・候のページ_navy.png、アートディレクター役の「めくり＋糸の一行」）。
// 決まり：docs/koyomi.md 3d。節気＝空と光、候＝紙と生き物。光の一瞬のある節気の扉には挿絵を置く（2026-12-22 渡辺さんの挿絵 8 枚）。
import { useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { BookText } from "./BookText";
import { SekkiAskPart } from "./SekkiAskPart";
import { Colophon } from "./Colophon";
import { Button } from "../ui/kit";
import { kouIndex, kouSpan, ORDER, wrapKou } from "./kouOrder";
import { SEKKI_YOMI, sourcesOf, TERM_SEASON, TERMS, threadFrameOf } from "./kouBook";
import { seasonStyle } from "./seasonColor";
import type { KouNote } from "./kouNotes";
import { SEKKI_LIGHT } from "./sekkiLight";
import { SekkiLightColophon, SekkiLightPart } from "./SekkiLightPart";
import { SEKKI_SHORT, type SekkiPart } from "./sekkiNotes";

type ArtOf = (name: string) => string | undefined;

/** 糸の枠：糸の名前、前の候からの一行、糸の前・この候・次の丸い挿絵。 */
export function ThreadFrame({ name, note, artOf, onOpen }: { name: string; note: KouNote; artOf: ArtOf; onOpen: (name: string) => void }) {
  const f = threadFrameOf(name);
  if (!f) return null;
  const cell = (n: string | null, now = false) =>
    n && now ? (
      <span className="koyomi-thread-cell" data-now>
        {artOf(n) ? <img src={artOf(n)} alt="" width={48} height={48} loading="lazy" decoding="async" /> : <i />}
        <b>{n}</b>
        <small>{ORDER[kouIndex(n)].term}</small>
      </span>
    ) : n ? (
      <Button kind="quiet" className="koyomi-thread-cell" onClick={() => onOpen(n)} aria-label={`${n}の話へ`}>
        {artOf(n) ? <img src={artOf(n)} alt="" width={48} height={48} loading="lazy" decoding="async" /> : <i />}
        <b>{n}</b>
        <small>{ORDER[kouIndex(n)].term}</small>
      </Button>
    ) : (
      <span className="koyomi-thread-cell" data-end>
        <i />
        <small>糸はここまで</small>
      </span>
    );
  return (
    <section className="koyomi-thread" aria-label={`糸：${f.thread.name}`}>
      <small className="koyomi-thread-chip">{f.thread.name}の糸</small>
      {note.turn && <p><BookText>{note.turn}</BookText></p>}
      <div className="koyomi-thread-row">
        {cell(f.prev)}
        {cell(name, true)}
        {cell(f.next)}
      </div>
    </section>
  );
}

/** 暦の小さな話：文化と歴史の読みもの。本文に近い重さで置く（裏付けの資料・注記とは分ける、12/22）。 */
export function OriginTale({ name, note }: { name: string; note: KouNote }) {
  // 栞（12/22 渡辺さん決定「栞 1」）：線から、その候の暦の季節の色の紐が下がる。地の色は変えない
  const season = TERM_SEASON[TERMS.findIndex((t) => t.term === ORDER[kouIndex(name)].term)];
  return (
    <section className="koyomi-origin" style={season ? seasonStyle(season) : undefined}>
      <span className="koyomi-origin-ribbon" aria-hidden />
      <h3>暦の小さな話</h3>
      {note.origin.text.split("\n").map((t) => (
        <p key={t}><BookText>{t}</BookText></p>
      ))}
    </section>
  );
}

/** ページの終わりの裏付け：資料（番号つき）と注記。たたんで置く。 */
export function StoryColophon({ note }: { note: KouNote }) {
  // 描写の文（情景の 2 行目から）は資料の写しではない。資料にあるように見せない（2026-12-22 出典の照合 ③）。
  return <Colophon sources={sourcesOf(note)} notes={["はじめの景色は、候の名前の意味をもとに描いたものです。"]} credit={note.art?.credit} />;
}

/** 節気の扉：一年の 24 の点、題と読み、節気の話（候から移した空と季節の話）、その中の 3 つの候への入口。 */
export function SekkiDoor({ term, all, parts, notes, artOf, onOpen, today }: { term: string; all: boolean; parts: readonly SekkiPart[]; notes: Readonly<Record<string, KouNote>>; artOf: ArtOf; onOpen: (name: string) => void; today: string }) {
  const i = TERMS.findIndex((t) => t.term === term);
  // 光の一瞬のある扉は、余韻のあとに仕組みの話をすぐ続けず「続きを読む」に置く。候の入口から話を選んで来たとき（all）は初めから出す。
  const [more, setMore] = useState(all);
  const light = SEKKI_LIGHT[term];
  const shown = more ? parts : parts.slice(0, light ? 0 : 1);
  return (
    <article className="koyomi-door">
      <header className="koyomi-door-head">
        <small>二十四節気　{i + 1} 番目</small>
        <h2>{term}</h2>
        <span>{SEKKI_YOMI[term]}</span>
      </header>
      {SEKKI_SHORT[term] && <p className="koyomi-door-short"><BookText>{SEKKI_SHORT[term]}</BookText></p>}
      {light && <SekkiLightPart key={term} term={term} light={light} />}
      {shown.map((p) => (
        <section key={p.title} className="koyomi-door-part">
          <h3>{p.title}</h3>
          {p.text.split("\n").map((t) => (
            <p key={t}><BookText>{t}</BookText></p>
          ))}
          <Button kind="quiet" className="koyomi-door-from" onClick={() => onOpen(p.from)} disabled={!notes[p.from]}>
            <small>{ORDER[kouIndex(p.from)].term}の候</small> {p.from} <ChevronIcon dir="right" />
          </Button>
        </section>
      ))}
      {parts.length > shown.length && (
        <Button kind="quiet" className="koyomi-door-more" onClick={() => setMore(true)}>
          続きを読む <ChevronIcon dir="right" />
        </Button>
      )}
      <SekkiAskPart term={term} today={today} />
      <h3 className="koyomi-door-kou">{term}の 3 つの候</h3>
      {TERMS[i].kou.map((n) => (
        <Button key={n} kind="quiet" className="koyomi-door-row" onClick={() => onOpen(n)} disabled={!notes[n]}>
          {artOf(n) ? <img src={artOf(n)} alt="" width={48} height={48} loading="lazy" decoding="async" /> : <i />}
          <span>
            <small>{ORDER[kouIndex(n)].part}</small>
            <b>{n}</b>
            {notes[n] && <small>{notes[n].head}</small>}
          </span>
          <ChevronIcon dir="right" />
        </Button>
      ))}
      {light && <SekkiLightColophon light={light} />}
    </article>
  );
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** ページの下の次の話の札（KouStory.tsx から分けた）。隣の候なら「次の候」、話の無い候を飛ばすなら「次の話」。 */
export function NextStory({ next, from, today, onGo }: { next: { name: string; art?: string }; from: string; today: string; onGo: () => void }) {
  return (
    <Button kind="quiet" className="koyomi-story-next" onClick={onGo}>
      {next.art && <img src={next.art} alt="" width={40} height={40} />}
      <span>
        <small>
          {wrapKou(kouIndex(next.name) - kouIndex(from)) === 1 ? "次の候" : "次の話"}　{md(kouSpan(next.name, today)[0] ?? today)}から
        </small>
        <b>{next.name}</b>
        {/* 「麋角解（冬至）」だと読みに見えるので、節気の中の位置と読みを分けて書く（見直し 16） */}
        <small>
          {ORDER[kouIndex(next.name)].term} {ORDER[kouIndex(next.name)].part}　{ORDER[kouIndex(next.name)].yomi}
        </small>
      </span>
      <ChevronIcon dir="right" />
    </Button>
  );
}
