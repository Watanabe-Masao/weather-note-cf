// 暦の本の部品：候のページの終わり（糸の枠・暦の小さな話・資料）、節気の扉、七十二候の目次（12/22 UI 担当の見本
// koyomi-head/暦の骨組み_見本_目次・節気の扉・候のページ_navy.png、アートディレクター役の「めくり＋糸の一行」）。
// 決まり：docs/koyomi.md 3d。節気＝空と光、候＝紙と生き物。光の一瞬のある節気の扉には挿絵を置く（2026-12-22 渡辺さんの挿絵 8 枚）。
import { useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { kouIndex, ORDER } from "./kouOrder";
import { onThread, SEKKI_YOMI, sourcesOf, TERMS, threadFrameOf } from "./kouBook";
import type { KouNote } from "./kouNotes";
import { KOU_THREADS, threadsOf } from "./kouThreads";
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
        <small>この候</small>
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
      <small className="koyomi-thread-chip">糸　{f.thread.name}</small>
      {note.turn && <p>{note.turn}</p>}
      <div className="koyomi-thread-row">
        {cell(f.prev)}
        {cell(name, true)}
        {cell(f.next)}
      </div>
    </section>
  );
}

/** ページの終わりの奥付：暦の小さな話・資料（番号つき）・注記。 */
export function StoryColophon({ note }: { note: KouNote }) {
  return (
    <footer className="koyomi-colophon">
      <section>
        <h3>暦の小さな話</h3>
        {note.origin.text.split("\n").map((t) => (
          <p key={t}>{t}</p>
        ))}
      </section>
      <section>
        <h3>資料</h3>
        <ol>
          {sourcesOf(note).map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
      <section>
        <h3>注記</h3>
        {/* 描写の文（情景の 2 行目から）は資料の写しではない。資料にあるように見せない（2026-12-22 出典の照合 ③）。 */}
        <p>はじめの景色は、候の名前の意味をもとに描いたものです。</p>
        {note.art && <p>挿絵：{note.art.credit}</p>}
      </section>
    </footer>
  );
}

/** 節気の扉：一年の 24 の点、題と読み、節気の話（候から移した空と季節の話）、その中の 3 つの候への入口。 */
export function SekkiDoor({ term, all, parts, notes, artOf, onOpen }: { term: string; all: boolean; parts: readonly SekkiPart[]; notes: Readonly<Record<string, KouNote>>; artOf: ArtOf; onOpen: (name: string) => void }) {
  const i = TERMS.findIndex((t) => t.term === term);
  // 光の一瞬のある扉は、余韻のあとに仕組みの話をすぐ続けず「続きを読む」に置く。候の入口から話を選んで来たとき（all）は初めから出す。
  const [more, setMore] = useState(all);
  const light = SEKKI_LIGHT[term];
  const shown = more ? parts : parts.slice(0, light ? 0 : 1);
  return (
    <article className="koyomi-door">
      <svg className="koyomi-door-year" viewBox="0 0 240 8" aria-hidden>
        {TERMS.map((t, j) => (
          <circle key={t.term} cx={5 + j * (230 / 23)} cy={4} r={j === i ? 3 : 1.5} data-now={j === i || undefined} />
        ))}
      </svg>
      <header className="koyomi-door-head">
        <small>二十四節気　{i + 1} 番目</small>
        <h2>{term}</h2>
        <span>{SEKKI_YOMI[term]}</span>
      </header>
      {SEKKI_SHORT[term] && <p className="koyomi-door-short">{SEKKI_SHORT[term]}</p>}
      {light && <SekkiLightPart key={term} term={term} light={light} />}
      {shown.map((p) => (
        <section key={p.title} className="koyomi-door-part">
          <h3>{p.title}</h3>
          {p.text.split("\n").map((t) => (
            <p key={t}>{t}</p>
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

/** 七十二候の目次：節気ごとに縦に。左の細い線が糸。糸を選ぶと、その糸の候だけが明るく残る。 */
export function KouIndex({ current, notes, artOf, onOpen, onTerm }: { current: string; notes: Readonly<Record<string, KouNote>>; artOf: ArtOf; onOpen: (name: string) => void; onTerm: (term: string) => void }) {
  const [thread, setThread] = useState<string | null>(null);
  return (
    <article className="koyomi-index" data-thread={thread ?? undefined}>
      <p className="koyomi-index-lead">糸を選ぶと、一年を通して何が移っていくかが見えます。</p>
      <div className="koyomi-index-chips" role="group" aria-label="糸">
        {[{ id: null, name: "すべて" }, ...KOU_THREADS].map((t) => (
          <Button key={t.name} kind="quiet" className="koyomi-index-chip" aria-pressed={thread === t.id} onClick={() => setThread(t.id)}>
            {t.name}
          </Button>
        ))}
      </div>
      <div className="koyomi-index-body">
        {/* 9 本の糸：目次の高さを通る連続した線。候の行では、乗る糸の上にだけ点。 */}
        <div className="koyomi-index-lines" aria-hidden>
          {KOU_THREADS.map((th) => (
            <i key={th.id} data-sel={th.id === thread || undefined} />
          ))}
        </div>
        <div className="koyomi-index-marks" aria-hidden>
          {KOU_THREADS.map((th) => (
            <span key={th.id} data-sel={th.id === thread || undefined}>
              {th.mark}
            </span>
          ))}
        </div>
        {TERMS.map((t) => (
          <section key={t.term} className="koyomi-index-term">
            <Button kind="quiet" className="koyomi-index-termrow" onClick={() => onTerm(t.term)}>
              <b>{t.term}</b>
              <small>{SEKKI_YOMI[t.term]}</small>
              <ChevronIcon dir="right" />
            </Button>
            {t.kou.map((n) => (
              <Button key={n} kind="quiet" className="koyomi-index-kou" data-dim={!onThread(thread, n) || undefined} data-now={n === current || undefined} onClick={() => onOpen(n)} disabled={!notes[n]}>
                <span className="koyomi-index-threads" aria-hidden>
                  {KOU_THREADS.map((th) => (
                    <i key={th.id} data-on={threadsOf(n).includes(th) || undefined} data-sel={th.id === thread || undefined} />
                  ))}
                </span>
                {artOf(n) ? <img src={artOf(n)} alt="" width={32} height={32} loading="lazy" decoding="async" /> : <i className="koyomi-index-noart" />}
                <span>
                  <small>{ORDER[kouIndex(n)].part}</small>
                  <b>{n}</b>
                </span>
                {n === current && <small className="koyomi-index-nowchip">いま</small>}
              </Button>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
