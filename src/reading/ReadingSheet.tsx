// 空の読みもの（読み物）のシート。冬至の札の入口から、押したときだけ読む（lazyScreens の ReadingSheet）。
// 満月の物語（全画面の絵本）とは別のもの：ふだんのシートの上で、ふだんの字の段で読む文章（12/21 7:07 渡辺さん「混ぜない」）。
// 見た目（12/21 渡辺さん「論文や資料っぽくなく、おしゃれに。日本の四季を UI でも」、テーマの案 sky-reading/読みもの_見た目のテーマ_日本の四季_案）：
//   「暦の一枚をめくる」読みもの。季節の差し色（tokens の --season-*）は 1 本だけ、題の下の線・節の印・模式図の帯の 3 か所に。
//   開いた所は扉（低い冬の日の模式）。表・番号は置かず、出典は文の終わりの小さな印（押すと吹き出し）と、最後の折りたたみに。
// 文と数は記事データ（./toji.ts）から。ここでは並べ方だけを決め、文を作らない。
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ARTICLE_FIG, HEADING_ICON, THEME_DOOR, themeIcon } from "./marks";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import { FloatNote } from "../ui/figures/FloatNote";
import { Button } from "../ui/kit";
import { MonosashiGo } from "../ui/lazyScreens";
import { ModalSheet, useSheetClose } from "../ui/ModalSheet";
import { TOJI, refsOf, type Article, type Band, type Block, type Section, type Sentence } from "./toji";
import tojiCulture from "./art/toji-culture.webp";
import "./reading.css";

/** 挿絵の鍵と絵（1080×720、3:2）。 */
const ART: Record<string, string> = { "toji-culture": tojiCulture };

/** 扉の模式の太陽の道：主役の道・くらべる道と、その名前。太陽の点は at（道のどこまで）で止まり、動かさないときは end に置く。 */
export interface DoorArcs {
  label: string;
  main: { d: string; name: string; y: number };
  other: { d: string; name: string; y: number };
  at: number;
  end: { x: number; y: number };
}
/** 1 話ぶんの材料：記事と、その話だけの図・絵・扉。heads は節の頭の図（無い話もある）。 */
export interface Reading {
  a: Article;
  art: Readonly<Record<string, string>>;
  figs: Readonly<Record<string, { fig: ReactNode; caption: string }>>;
  heads?: Readonly<Record<Section["theme"], { fig: ReactNode; caption: string }>>;
  arcs: DoorArcs;
  /** 計算の補足の終わりに置く表（補足の文が表を指す話だけ。本文には表を置かない）。 */
  tables?: ReactNode;
  /** 本文の途中に置く、ほかのページへの 1 行。 */
  links?: Readonly<Record<string, ReactNode>>;
}
// 道は 0–320 × 0–132 の模式の中。地平線 y=112。冬至の道は低く短く、夏至の道は高く長い。
const TOJI_READING: Reading = {
  a: TOJI,
  art: ART,
  figs: ARTICLE_FIG,
  heads: THEME_DOOR,
  arcs: {
    label: "模式図：冬至の太陽は、夏至より低く短い道を通る",
    main: { d: "M70 112 Q160 46 250 112", name: "冬至の日の道", y: 68 },
    other: { d: "M22 112 Q160 -40 298 112", name: "夏至の日の道", y: 22 },
    at: 0.9,
    end: { x: 232, y: 100 },
  },
};

const SEASON_JA: Record<Article["season"], string> = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };

/** 節の漢数字（目次と上の帯）。 */
const NUM = ["一", "二", "三", "四", "五", "六", "七", "八"] as const;

export function ReadingSheet({ onClose, reading = TOJI_READING }: { onClose: () => void; reading?: Reading }) {
  const [at, setAt] = useState<Section | null>(null);
  return (
    <ModalSheet title={<ReadingHead a={reading.a} at={at} />} label="空の読みもの" onClose={onClose} className="rd-sheet">
      <ReadingBody reading={reading} onSection={setAt} />
    </ModalSheet>
  );
}

/**
 * 上の帯（シートの見出し）：いま読んでいる節（テーマと題）。扉と前書きのあいだは記事の題。
 * 下の 6 つの短い線が節（読んだ節は金、いまの節は読んだ分だけ金）。帯の地の空は、読み進むほど夕方の金から夜の色へ移る（--rd-p、ReadingBody が書く）。
 */
function ReadingHead({ a, at }: { a: Article; at: Section | null }) {
  return (
    <span className="rd-head">
      <small>
        {a.series}　{a.term}
      </small>
      <b aria-live="off">
        {at && <i>{at.theme}</i>}
        {at ? at.title : a.title}
      </b>
      <span className="rd-six" aria-hidden>
        {a.sections.map((s) => (
          <i key={s.id} />
        ))}
      </span>
    </span>
  );
}

/** シートの地の空の止まる所（reading.css の .msheet.rd-sheet）：節の ID → CSS の変数。 */
const SKY_AT: Record<string, string> = { science: "--rd-at-science", season: "--rd-at-season", culture: "--rd-at-culture", life: "--rd-at-life" };

/** 読み進んだ量（0–1）と、いまの節を、シートのスクロールから読む。動きを減らす設定でも数は書く（色が移るだけで、動かない）。 */
function useReadingPosition(body: RefObject<HTMLElement | null>, sections: readonly Section[], onSection: (s: Section | null) => void) {
  useEffect(() => {
    const root = body.current?.closest<HTMLElement>(".msheet");
    const article = body.current;
    if (!root || !article) return;
    const handle = root.querySelector<HTMLElement>(".sheet-handle");
    if (handle) root.style.setProperty("--rd-handle", `${handle.offsetHeight}px`);
    let frame = 0;
    let last: string | null | undefined;
    const secs = () => [...article.querySelectorAll<HTMLElement>("[data-section]")];
    // シートの地の空（節の位置で、夕方の金 → 冬の夜 → 明けの気配）：節の頭がシートの高さのどこにあるか（%）を変数に書く。大きさが変わったら測り直す。
    const measure = () => {
      const h = Math.max(1, root.scrollHeight);
      const top0 = root.getBoundingClientRect().top - root.scrollTop;
      for (const el of secs()) {
        const name = SKY_AT[el.dataset.section ?? ""];
        if (name) root.style.setProperty(name, `${(((el.getBoundingClientRect().top - top0) / h) * 100).toFixed(1)}%`);
      }
    };
    const paint = () => {
      frame = 0;
      const p = Math.max(0, Math.min(1, root.scrollTop / Math.max(1, root.scrollHeight - root.clientHeight)));
      root.style.setProperty("--rd-p", p.toFixed(3));
      const line = root.getBoundingClientRect().top + root.clientHeight * 0.25;
      const list = secs();
      let k = -1;
      list.forEach((el, i) => {
        if (el.getBoundingClientRect().top < line) k = i;
      });
      // 上の帯の 6 つの線：読んだ節・いまの節（読んだ分の割合）・まだの節。
      root.querySelectorAll<HTMLElement>(".rd-six i").forEach((e, i) => {
        e.dataset.state = i < k ? "done" : i === k ? "now" : "";
        if (i === k) {
          const r = list[k]!.getBoundingClientRect();
          e.style.setProperty("--rd-f", `${(Math.max(0, Math.min(1, (line - r.top) / Math.max(1, r.height))) * 100).toFixed(0)}%`);
        }
      });
      const cur = k >= 0 ? (list[k]!.dataset.section ?? null) : null;
      if (cur !== last) {
        last = cur;
        onSection(sections.find((s) => s.id === cur) ?? null);
      }
    };
    const on = () => (frame ||= requestAnimationFrame(paint));
    measure();
    paint();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => measure());
    ro?.observe(article);
    root.addEventListener("scroll", on, { passive: true });
    return () => {
      root.removeEventListener("scroll", on);
      ro?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [body, sections, onSection]);
}

function ReadingBody({ reading, onSection }: { reading: Reading; onSection: (s: Section | null) => void }) {
  const { a, heads } = reading;
  const body = useRef<HTMLElement>(null);
  useReadingPosition(body, a.sections, onSection);
  const close = useSheetClose();
  const jump = (id: string) => {
    const el = body.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  };
  const sources = new Map(a.sources.map((s) => [s.id, s]));
  // 読み上げの名を指す id は、開いたシートごとに分ける：話を重ねて開くと節の id（science など）まで同じで、上の話が下の話の題で読まれる（1/3）。
  const uid = useId();
  return (
    <article className="rd" ref={body} aria-labelledby={`${uid}-title`} data-season={a.season}>
      <Door a={a} arcs={reading.arcs} titleId={`${uid}-title`} />
      {a.intro.map((p, i) => (
        <P key={p[0]!.id} s={p} sources={sources} className={i === a.intro.length - 1 ? "rd-ask" : undefined} />
      ))}
      <nav className="rd-toc" aria-labelledby={`${uid}-toc`}>
        <p className="rd-toc-head" id={`${uid}-toc`}>
          目次
        </p>
        <ol>
          {a.sections.map((s, i) => (
            <li key={s.id}>
              <Button kind="quiet" className="rd-toc-item" onClick={() => jump(s.id)}>
                <span className="rd-ic">{themeIcon(s.theme, a.season)}</span>
                <span className="rd-theme">
                  <span className="rd-num">{NUM[i]}</span>
                  {s.theme}
                </span>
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
      {a.sections.map((s, n) => (
        <section key={s.id} className="rd-section" data-section={s.id} tabIndex={-1} aria-labelledby={`${uid}-${s.id}`}>
          <div className="rd-sep" aria-hidden />
          {/* 節の頭は暦の一枚：左に縦の短冊（漢数字・テーマ・印）、右に題。読み上げは「テーマ 題」のまま。 */}
          <h3 id={`${uid}-${s.id}`}>
            <span className="rd-tz" aria-hidden>
              <b>{NUM[n]}</b>
              <span className="rd-tz-v">
                {[...s.theme].map((c, j) => (
                  <span key={j}>{c}</span>
                ))}
              </span>
              <span className="rd-ic">{themeIcon(s.theme, a.season)}</span>
            </span>
            <span className="sr-only">{s.theme}　</span>
            <SectionTitle title={s.title} />
          </h3>
          {heads && (
            <figure className="rd-door-mini">
              {heads[s.theme].fig}
              <figcaption>
                <Phrases text={heads[s.theme].caption} />
              </figcaption>
            </figure>
          )}
          {s.blocks.map((b, i) => (
            <BlockOf key={i} b={b} reading={reading} sources={sources} className={i === 0 && b.k === "p" ? "rd-ask" : undefined} />
          ))}
        </section>
      ))}
      <section className="rd-section rd-after" aria-labelledby={`${uid}-q`}>
        <h3 id={`${uid}-q`}>
          <span className="rd-theme">読み終えたら</span>
          ひとこと、ふり返り
        </h3>
        {a.questions.map((q) => (
          <details key={q.id} className="rd-q">
            <summary>{q.q}</summary>
            <p>{q.a}</p>
          </details>
        ))}
      </section>
      {/* 8 話をつなぐ共通ページへ（下書き：開発の画面だけ） */}
      {MonosashiGo && <MonosashiGo />}
      <div className="rd-back">
        <Button kind="secondary" block onClick={close}>
          今日の空に戻る
        </Button>
      </div>
      <div className="rd-basis">
        <details className="rd-fold">
          <summary>計算の補足</summary>
          <ul>
            {a.notes.map((n) => (
              <li key={n.id}>
                <S s={n} sources={sources} />
              </li>
            ))}
          </ul>
          {reading.tables}
        </details>
        <details className="rd-fold">
          <summary>出典</summary>
          <p className="rd-note">文の終わりの小さな点を押すと、その文の出典が開きます。</p>
          <ol className="rd-sources">
            {a.sources.map((s) => (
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
  );
}

/**
 * 扉：シリーズの行・節気の名と読み・前後の節気・低い冬の日の模式・題。
 * 模式：地平線の上に、冬至の低い日の道（差し色の金）と、くらべの夏至の高い道（細い点線）。開いたとき、小さな日が低い道を
 * 朝の端から夕方の端の手前までゆっくり動いて止まる（記事の主題＝夕方の端）。動きを減らす設定では、止まった姿だけ。
 */
function Door({ a, arcs, titleId }: { a: Article; arcs: DoorArcs; titleId: string }) {
  const i = SOLAR_TERMS.findIndex((t) => t.id === a.termId);
  const prev = SOLAR_TERMS[(i + SOLAR_TERMS.length - 1) % SOLAR_TERMS.length]!.ja;
  const next = SOLAR_TERMS[(i + 1) % SOLAR_TERMS.length]!.ja;
  const [still, setStill] = useState(true);
  useEffect(() => setStill(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return (
    <header className="rd-door">
      <p className="rd-series">{a.series}</p>
      <div className="rd-door-name">
        <p className="rd-term" lang="ja">
          <ruby>
            {a.term}
            <rt>{a.kana}</rt>
          </ruby>
        </p>
        <p className="rd-flow" aria-label={`${SEASON_JA[a.season]}の節気。${prev}のあと、${next}の前`}>
          <span className="rd-season-name">{SEASON_JA[a.season]}の節気</span>
          <span>{prev}</span>
          <span className="rd-flow-line" aria-hidden />
          <b>{a.term}</b>
          <span className="rd-flow-line" aria-hidden />
          <span>{next}</span>
        </p>
      </div>
      <figure className="rd-door-fig">
        <svg viewBox="0 0 320 132" role="img" aria-label={arcs.label}>
          <defs>
            <linearGradient id="rd-door-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0" />
              <stop offset="1" stopColor="currentColor" stopOpacity="1" />
            </linearGradient>
          </defs>
          <rect className="rd-door-glow" x="0" y="72" width="320" height="40" fill="url(#rd-door-glow)" />
          <path className="rd-door-high" d={arcs.other.d} fill="none" />
          <path className="rd-door-low" d={arcs.main.d} fill="none" />
          <line className="rd-door-horizon" x1="0" x2="320" y1="112" y2="112" />
          <circle className="rd-door-sun" r="6" cx={still ? arcs.end.x : undefined} cy={still ? arcs.end.y : undefined}>
            {!still && <animateMotion dur="2.6s" fill="freeze" keyPoints={`0;${arcs.at}`} keyTimes="0;1" calcMode="spline" keySplines="0.25 0.1 0.25 1" path={arcs.main.d} />}
          </circle>
          <text className="rd-door-label" x="160" y={arcs.other.y} textAnchor="middle">
            {arcs.other.name}
          </text>
          <text className="rd-door-label rd-door-label-low" x="160" y={arcs.main.y} textAnchor="middle">
            {arcs.main.name}
          </text>
        </svg>
        <figcaption>模式図</figcaption>
      </figure>
      <h2 className="rd-title" id={titleId}>
        <Phrases text={a.title} lines />
      </h2>
      <p className="rd-meta">
        {a.themes}　<span className="rd-tail">約 {a.minutes} 分</span>
      </p>
    </header>
  );
}

/**
 * 句読点のあとで折り返す文（扉の題・ひと息の一文・図の説明など、中央にそろえる短い文）。句読点までを 1 つの塊（inline-block）にし、塊の途中では折り返さない。
 * 語の途中（「遅/く」）で切れないように（12/21 渡辺さんの実機の録画）。文節の切れ目の印（src/ui/phrase）は、塊が行より長いときに効く。
 * 読点・句点が行末に来た塊だけ半字詰める（行末の空きで中央が右へずれて見える）。行の途中の読点は詰めない（「,」のように見える）。
 * 行末かどうかは画面で測る（次の塊が下の行にあるか）。lines では文の中の句点・？のあとで改行する（ひと息の一文・題）。
 */
export function Phrases({ text, id, lines }: { text: string; id?: string; lines?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return;
    const mark = () => {
      const kids = [...el.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.tagName === "SPAN");
      for (const k of kids) delete k.dataset.end;
      kids.forEach((k, i) => {
        const next = kids[i + 1];
        if (!/[、。]$/.test(k.textContent ?? "") || (next && next.offsetTop <= k.offsetTop)) return;
        k.dataset.end = "";
      });
      // 詰めた半字ぶんで折れ方が変わり、行の途中になった塊は戻す（戻すとまた変わることがあるので、落ち着くまで）
      for (let changed = true; changed; ) {
        changed = false;
        kids.forEach((k, i) => {
          const next = kids[i + 1];
          if (k.dataset.end == null || !next || next.offsetTop > k.offsetTop) return;
          delete k.dataset.end;
          changed = true;
        });
      }
    };
    mark();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mark);
    ro.observe(host);
    return () => ro.disconnect();
  }, [text]);
  return (
    <span ref={ref} data-s={id} className="rd-phrases">
      {text.split(/(?<=[、。？])/).map((part, i, all) => (
        <Fragment key={i}>
          <span>{part}</span>
          {lines && /[。？]$/.test(part) && i < all.length - 1 ? <br /> : null}
        </Fragment>
      ))}
    </span>
  );
}

type Sources = ReadonlyMap<string, Article["sources"][number]>;

function BlockOf({ b, reading, sources, className }: { b: Block; reading: Reading; sources: Sources; className?: string }): ReactNode {
  switch (b.k) {
    case "p":
      return <P s={b.s} sources={sources} className={className} />;
    case "fig":
      return (
        <figure className="rd-door-mini rd-fig">
          {reading.figs[b.fig]!.fig}
          <figcaption>
            <Phrases text={reading.figs[b.fig]!.caption} />
          </figcaption>
        </figure>
      );
    case "lead":
      return (
        <p className="rd-lead">{refsOf(b.s).length ? <S s={b.s} sources={sources} /> : <Phrases text={b.s.text} id={b.s.id} lines />}</p>
      );
    case "verse":
      return (
        <p className="rd-verse">
          <S s={b.s} sources={sources} />
        </p>
      );
    case "h3":
      return (
        <h4>
          {HEADING_ICON[b.text] && <span className="rd-ic">{HEADING_ICON[b.text]}</span>}
          <span>{b.text}</span>
        </h4>
      );
    case "link":
      return reading.links?.[b.link];
    case "caption":
      return <p className="rd-note">{b.text}</p>;
    case "band":
      return <BandFigure label={b.label} band={b.band} speech={b.speech} />;
    case "art":
      return (
        <figure className="rd-art">
          <img src={reading.art[b.art]} alt={b.alt} width={1080} height={720} loading="lazy" decoding="async" />
          <figcaption>挿絵：{b.credit}</figcaption>
        </figure>
      );
  }
}

/**
 * 段落：文を並べ、出典の印は文ごとに、その文の終わりに付ける（S07）。ただし、
 * - すぐ次の文が同じ印を持つ文は、印を続きの最後の文にだけ付ける（V05：同じ資料が続く所の印を減らす）。
 * - 印を持つ文がどれも計算（N5）だけの段落は、印を持つ文のうち最後の文に 1 つだけ付ける（U04・V12）。
 * どちらも、印を持たない文（説明・受け取り・仕様）には印を移さない。
 */
export function refsInParagraph(s: readonly Sentence[]): Map<string, string[]> {
  const each = s.map((x) => refsOf(x));
  const key = (r: readonly string[]) => r.join("、");
  const marked = each.flatMap((r, i) => (r.length ? [i] : []));
  if (marked.length > 1 && marked.every((i) => key(each[i]!) === "N5")) {
    const last = marked[marked.length - 1]!;
    return new Map(s.map((x, i) => [x.id, i === last ? ["N5"] : []]));
  }
  return new Map(s.map((x, i) => [x.id, each[i]!.length && i + 1 < s.length && key(each[i + 1]!) === key(each[i]!) ? [] : each[i]!]));
}

/** 段落。文がどれも情景の段落は、左に細い線を引いて一段淡く（情景と事実の文を見分ける）。節の頭の問いは rd-ask。 */
export function P({ s, sources, className }: { s: readonly Sentence[]; sources: Sources; className?: string }) {
  const refs = refsInParagraph(s);
  const scene = s.every((x) => x.kind === "情景");
  const cls = [className, scene ? "rd-scene" : undefined].filter(Boolean).join(" ");
  return (
    <p className={cls || undefined}>
      {s.map((x) => (
        <S key={x.id} s={x} refs={refs.get(x.id) ?? []} sources={sources} />
      ))}
    </p>
  );
}

/** 文：印は文の最後の字と組にして、印だけが行頭に落ちないようにする（U04）。 */
export function S({ s, refs = refsOf(s), sources }: { s: Sentence; refs?: readonly string[]; sources: Sources }) {
  if (!refs.length) return <span data-s={s.id}>{s.text}</span>;
  // 終わりの句点（と閉じかっこ）だけが次の行の頭に落ちないよう、その前の 1 字から印までを 1 つに保つ
  const at = s.text.search(/[^、。？」』）\u200b][、。？」』）\u200b]*$/);
  const head = s.text.slice(0, at);
  const tail = s.text.slice(at);
  return (
    <span data-s={s.id}>
      {head}
      <span className="rd-tail">
        {tail}
        <Refs refs={refs} sources={sources} />
      </span>
    </span>
  );
}

/** 出典の印：文の終わりの、差し色の小さな点（番号は読む面に出さない。図の帯の中心の縦の線と別の形、V05）。押せる範囲は 44px。押すと資料の名前の吹き出し（FloatNote）。読み上げでは「出典 N1、N5」。 */
function Refs({ refs, sources }: { refs: readonly string[]; sources: Sources }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  if (!refs.length) return null;
  return (
    <>
      <Button kind="quiet" className="rd-ref" aria-label={`出典 ${refs.join("、")}`} aria-expanded={anchor != null} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        <span className="rd-ref-mark" aria-hidden />
      </Button>
      <FloatNote anchor={anchor} open={anchor != null} onClose={() => setAnchor(null)} title="出典" placement="bottom">
        <ul className="rd-ref-list">
          {refs.map((id) => (
            <li key={id}>{sources.get(id)?.name ?? id}</li>
          ))}
        </ul>
      </FloatNote>
    </>
  );
}

/**
 * 帯の模式図：共通の相対時刻軸 0–100（左ほど早い時刻）に、前と後の 2 本の帯。中心に短い縦線。
 * 説明用の形で、時刻の目盛りは置かない（実際の時刻と読まれないため）。読み上げは speech の文（図は 1 つの絵として読む）。
 */
/** 図の帯から、端と長さがどちらへ動いたか（模式図の読み方、WR-01）。左の端＝日の出、右の端＝日の入り。 */
export function ends(band: Band): [string, string][] {
  const way = (d: number, more: string, less: string) => (d > 0 ? more : d < 0 ? less : "同じ");
  const len = (r: readonly [number, number]) => r[1] - r[0];
  return [
    ["日の出", way(band.after[0] - band.before[0], "遅く", "早く")],
    ["日の入り", way(band.after[1] - band.before[1], "遅く", "早く")],
    ["昼", way(len(band.after) - len(band.before), "長く", "短く")],
  ];
}

/**
 * 図が画面に入ってきたら、後の帯を前の帯の位置から後の位置へ動かす（1 回だけ。読む手を止めずに「どう変わったか」が見える）。
 * 動きを減らす設定と、IntersectionObserver の無い環境では、はじめから後の位置。
 */
function useShownOnce<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < innerHeight * 0.7) return;
    setShown(false);
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -30% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, shown] as const;
}

/**
 * 節の題：読点のあとで 2 行に分け、後ろの言葉（その節の答えの側）を強調する（12/21 渡辺さん「二行に分けて、もう少し先にエフェクトで強調」）。
 * 題が画面に入ったとき、後ろの行が少し浮かび、下に季節の金の線が引かれる（1 回だけ）。動きを減らす設定では、はじめから引かれた姿。読点の無い題は 1 行で、全体を強調する。
 */
function SectionTitle({ title }: { title: string }) {
  const [ref, shown] = useShownOnce<HTMLSpanElement>();
  const parts = title.split(/(?<=、)/);
  const em = parts.length > 1 ? parts.slice(1).join("") : title;
  return (
    <span className="rd-tz-title" ref={ref} data-shown={shown || undefined}>
      {parts.length > 1 && (
        <span className="rd-tz-lead">
          {parts[0]!.slice(0, -1)}
          {/* 行末の読点は字の右半分が空き。半字ぶん詰め、行の見た目の幅を字の幅にそろえる（中央や下げの位置がずれて見えないように）。 */}
          <span className="rd-tz-comma">{parts[0]!.slice(-1)}</span>
        </span>
      )}
      <span className="rd-tz-em">{em}</span>
    </span>
  );
}

function BandFigure({ label, band, speech }: { label: string; band: Band; speech: string }) {
  const [ref, shown] = useShownOnce<HTMLElement>();
  const row = (r0: readonly [number, number], name: string, kind: "before" | "after") => {
    const r = kind === "after" && !shown ? band.before : r0;
    return (
    <div className="rd-band-row" data-band={kind}>
      <span className="rd-band-name">{name}</span>
      <span className="rd-band-track">
        <span className="rd-band-bar" style={{ left: `${r[0]}%`, width: `${r[1] - r[0]}%` }} />
        <span className="rd-band-mid" style={{ left: `${(r[0] + r[1]) / 2}%` }} />
      </span>
    </div>
    );
  };
  return (
    <figure className="rd-band" ref={ref} data-shown={shown || undefined}>
      <figcaption>{label}</figcaption>
      <p className="rd-band-key" aria-hidden>
        <span className="rd-band-key-mark" />
        帯の中心（日の出と日の入りのまん中）
      </p>
      <div role="img" aria-label={speech}>
        {row(band.before, "もとの帯", "before")}
        {row(band.after, "変わった帯", "after")}
        <div className="rd-band-axis" aria-hidden>
          <span>← 早い時刻</span>
          <span>遅い時刻 →</span>
        </div>
      </div>
      <p className="rd-band-ends" aria-hidden>
        {ends(band).map(([k, v]) => (
          <span key={k}>
            <span>{k}</span>
            <b>{v}</b>
          </span>
        ))}
      </p>
    </figure>
  );
}
