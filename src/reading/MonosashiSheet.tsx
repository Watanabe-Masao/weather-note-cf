// 空の読みもの「季節の、ものさし」（8 話と季節の空をつなぐ共通ページ、下書き）のシート。節気の話ではないので、節気の扉・テーマの印・地の空の色の移りは置かない（季節の空と同じ）。
// 章ごとに、本文・図・要の一文・「この見方で読む話」。話への行き先は、その画面で開ける話だけを出す（下書きの話は、本番では出ない）。
import { useEffect, useRef, useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { GeshiSheet, ReadingSheet, RikkaSheet, RisshuSheet, RisshunSheet, RittouSheet, ShubunSheet, ShunbunSheet, SoraSheet } from "../ui/lazyScreens";
import { ModalSheet } from "../ui/ModalSheet";
import pole from "./art/monosashi-hashira.webp";
import { GESHI_TITLE, MONOSASHI_MINUTES, RIKKA_TITLE, RISSHU_TITLE, RISSHUN_TITLE, RITTOU_TITLE, SHUBUN_TITLE, SHUNBUN_TITLE, SORA_TITLE, TOJI_TITLE } from "./catalog";
import { MONO_FIGS } from "./monoFigs";
import { MONOSASHI, type MonoBlock, type StoryId } from "./monosashi";
import { P, Phrases, S } from "./ReadingSheet";
import "./mono.css";

const NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"] as const;
const SOURCES = new Map(MONOSASHI.sources.map((s) => [s.id, s]));

/** 行き先の話：節気の名・題・シート（開けない話は null）。 */
const STORIES = {
  toji: { ja: "冬至", title: TOJI_TITLE, Sheet: ReadingSheet },
  risshun: { ja: "立春", title: RISSHUN_TITLE, Sheet: RisshunSheet },
  shunbun: { ja: "春分", title: SHUNBUN_TITLE, Sheet: ShunbunSheet },
  rikka: { ja: "立夏", title: RIKKA_TITLE, Sheet: RikkaSheet },
  geshi: { ja: "夏至", title: GESHI_TITLE, Sheet: GeshiSheet },
  risshu: { ja: "立秋", title: RISSHU_TITLE, Sheet: RisshuSheet },
  shubun: { ja: "秋分", title: SHUBUN_TITLE, Sheet: ShubunSheet },
  rittou: { ja: "立冬", title: RITTOU_TITLE, Sheet: RittouSheet },
  sora: { ja: "季節の空", title: SORA_TITLE, Sheet: SoraSheet },
} as const satisfies Record<StoryId, unknown>;

function Go({ head, to }: { head: string; to: readonly StoryId[] }) {
  const [open, setOpen] = useState<StoryId | null>(null);
  const ready = to.filter((id) => STORIES[id].Sheet);
  if (!ready.length) return null;
  const Sheet = open && STORIES[open].Sheet;
  return (
    <>
      <p className="rd-mono-go-head">{head}</p>
      <div className="rd-go">
        {ready.map((id) => (
          <Button key={id} kind="quiet" aria-haspopup="dialog" onClick={() => setOpen(id)}>
            <small>{STORIES[id].ja}</small>
            <b>
              <Phrases text={STORIES[id].title} />
            </b>
            <ChevronIcon dir="right" />
          </Button>
        ))}
      </div>
      {Sheet && <Sheet onClose={() => setOpen(null)} />}
    </>
  );
}

function BlockOf({ b }: { b: MonoBlock }) {
  switch (b.k) {
    case "p":
      return <P s={b.s} sources={SOURCES} className="rd-mono-p" />;
    case "lead":
      return <P s={[b.s]} sources={SOURCES} className="rd-lead" />;
    case "fig":
      return (
        <figure className="rd-door-mini rd-fig">
          {MONO_FIGS[b.fig].fig}
          <figcaption>
            <Phrases text={MONO_FIGS[b.fig].caption} />
          </figcaption>
        </figure>
      );
    case "art":
      return (
        <figure className="rd-art">
          <img src={pole} alt="公園に立つ時計の柱。地面に、影が一本のびている" width={1080} height={720} decoding="async" />
          <figcaption>挿絵：ChatGPT（AI 生成）</figcaption>
        </figure>
      );
    case "go":
      return <Go head={b.head} to={b.to} />;
  }
}
const Blocks = ({ of }: { of: readonly MonoBlock[] }) => of.map((b, i) => <BlockOf key={i} b={b} />);

/** start：ほかの話からの行き先で、はじめに開く章の id。無ければ頭から。 */
export function MonosashiSheet({ onClose, start }: { onClose: () => void; start?: string }) {
  const body = useRef<HTMLElement>(null);
  const jump = (id: string, quick = false) => {
    const el = body.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    el?.scrollIntoView({ block: "start", behavior: quick || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (start) jump(start, true);
  }, [start]);
  return (
    <ModalSheet title={MONOSASHI.kicker} label={MONOSASHI.title} onClose={onClose} className="rd-sheet">
      <article className="rd rd-mono" data-season="spring" ref={body} aria-labelledby="rd-mono-title">
        <h2 className="rd-title rd-mono-title" id="rd-mono-title">
          <Phrases text={MONOSASHI.title} />
        </h2>
        <p className="rd-meta">
          八つの話をつなぐ<span className="rd-tail">　約 {MONOSASHI_MINUTES} 分</span>
        </p>
        <Blocks of={MONOSASHI.intro} />
        <nav className="rd-toc" aria-labelledby="rd-mono-toc">
          <p className="rd-toc-head" id="rd-mono-toc">
            目次
          </p>
          <ol>
            {MONOSASHI.sections.map((s, n) => (
              <li key={s.id}>
                <Button kind="quiet" className="rd-toc-item" onClick={() => jump(s.id)}>
                  <span className="rd-num">{NUM[n]}</span>
                  <span className="rd-toc-title">
                    {s.title.split(/(?<=、)/).map((part) => (
                      <span key={part}>{part}</span>
                    ))}
                  </span>
                </Button>
              </li>
            ))}
          </ol>
        </nav>
        {MONOSASHI.sections.map((s, n) => (
          <section key={s.id} className="rd-section" data-section={s.id} tabIndex={-1} aria-labelledby={`rd-mono-${s.id}`}>
            <div className="rd-sep" aria-hidden />
            <h3 id={`rd-mono-${s.id}`}>
              <span className="rd-tz" aria-hidden>
                <b>{NUM[n]}</b>
              </span>
              <span className="rd-tz-title">
                <Phrases text={s.title} />
              </span>
            </h3>
            <Blocks of={s.blocks} />
          </section>
        ))}
        <section className="rd-section rd-mono-close" aria-label="結び">
          <div className="rd-sep" aria-hidden />
          <Blocks of={MONOSASHI.closing} />
        </section>
        <section className="rd-section rd-after rd-mono-after" aria-labelledby="rd-mono-q">
          <h3 id="rd-mono-q">
            <span className="rd-theme">読み終えたら</span>
            ひとこと、ふり返り
          </h3>
          {MONOSASHI.questions.map((q) => (
            <details key={q.id} className="rd-q">
              <summary>{q.q}</summary>
              <p>{q.a}</p>
            </details>
          ))}
        </section>
        {/* 補足は長いので、まとまりごとに開く */}
        <div className="rd-basis">
          {MONOSASHI.notes.map((g) => (
            <details key={g.head} className="rd-fold">
              <summary>{`補足：${g.head}`}</summary>
              <ul>
                {g.items.map((t) => (
                  <li key={t.id} className="rd-mono-note">
                    <S s={t} sources={SOURCES} />
                  </li>
                ))}
              </ul>
            </details>
          ))}
          <details className="rd-fold">
            <summary>出典</summary>
            <p className="rd-note">文の終わりの小さな点を押すと、その文の出典が開きます。</p>
            <ol className="rd-sources">
              {MONOSASHI.sources.map((s) => (
                <li key={s.id}>
                  <span className="rd-ref-id">{s.id}</span>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.name}
                    </a>
                  ) : (
                    <span>{s.name}</span>
                  )}
                </li>
              ))}
            </ol>
          </details>
        </div>
      </article>
    </ModalSheet>
  );
}
