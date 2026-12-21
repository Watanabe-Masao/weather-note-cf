// 空の読みもの（読み物）のシート。冬至の札の入口から、押したときだけ読む（lazyScreens の ReadingSheet）。
// 満月の物語（全画面の絵本）とは別のもの：ふだんのシートの上で、ふだんの字の段で読む文章（12/21 7:07 渡辺さん「混ぜない」）。
// 見た目（12/21 渡辺さん「論文や資料っぽくなく、おしゃれに。日本の四季を UI でも」、テーマの案 sky-reading/読みもの_見た目のテーマ_日本の四季_案）：
//   「暦の一枚をめくる」読みもの。季節の差し色（tokens の --season-*）は 1 本だけ、題の下の線・節の印・模式図の帯の 3 か所に。
//   開いた所は扉（低い冬の日の模式）。表・番号は置かず、出典は文の終わりの小さな印（押すと吹き出し）と、最後の折りたたみに。
// 文と数は記事データ（./toji.ts）から。ここでは並べ方だけを決め、文を作らない。
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import { FloatNote } from "../ui/figures/FloatNote";
import { Button } from "../ui/kit";
import { ModalSheet, useSheetClose } from "../ui/ModalSheet";
import { TOJI, refsOf, type Article, type Band, type Block, type Sentence } from "./toji";
import tojiCulture from "./art/toji-culture.webp";
import "./reading.css";

/** 挿絵の鍵と絵（1080×720、3:2）。 */
const ART: Record<Extract<Block, { k: "art" }>["art"], string> = { "toji-culture": tojiCulture };

const SEASON_JA: Record<Article["season"], string> = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };

export function ReadingSheet({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet title="空の読みもの" onClose={onClose} className="rd-sheet">
      <ReadingBody a={TOJI} />
    </ModalSheet>
  );
}

function ReadingBody({ a }: { a: Article }) {
  const body = useRef<HTMLDivElement>(null);
  const close = useSheetClose();
  const jump = (id: string) => {
    const el = body.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  };
  const sources = new Map(a.sources.map((s) => [s.id, s]));
  return (
    <article className="rd" ref={body} aria-labelledby="rd-title" data-season={a.season}>
      <Door a={a} />
      {a.intro.map((p) => (
        <P key={p[0]!.id} s={p} sources={sources} />
      ))}
      <nav className="rd-toc" aria-label="目次">
        <ol>
          {a.sections.map((s) => (
            <li key={s.id}>
              <Button kind="quiet" className="rd-toc-item" onClick={() => jump(s.id)}>
                <span className="rd-theme">{s.theme}</span>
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
      {a.sections.map((s) => (
        <section key={s.id} className="rd-section" data-section={s.id} tabIndex={-1} aria-labelledby={`rd-${s.id}`}>
          <h3 id={`rd-${s.id}`}>
            <span className="rd-theme">{s.theme}</span>
            {s.title}
          </h3>
          {s.blocks.map((b, i) => (
            <BlockOf key={i} b={b} sources={sources} />
          ))}
        </section>
      ))}
      <section className="rd-section rd-after" aria-labelledby="rd-q">
        <h3 id="rd-q">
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
function Door({ a }: { a: Article }) {
  const i = SOLAR_TERMS.findIndex((t) => t.id === a.termId);
  const prev = SOLAR_TERMS[(i + SOLAR_TERMS.length - 1) % SOLAR_TERMS.length]!.ja;
  const next = SOLAR_TERMS[(i + 1) % SOLAR_TERMS.length]!.ja;
  const [still, setStill] = useState(true);
  useEffect(() => setStill(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  // 道は 0–320 × 0–132 の模式の中。地平線 y=112。冬至の道は低く短く、夏至の道は高く長い。
  const low = "M70 112 Q160 46 250 112";
  const high = "M22 112 Q160 -40 298 112";
  const lowEnd = { x: 232, y: 100 };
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
        <svg viewBox="0 0 320 132" role="img" aria-label="模式図：冬至の太陽は、夏至より低く短い道を通る">
          <defs>
            <linearGradient id="rd-door-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0" />
              <stop offset="1" stopColor="currentColor" stopOpacity="1" />
            </linearGradient>
          </defs>
          <rect className="rd-door-glow" x="0" y="72" width="320" height="40" fill="url(#rd-door-glow)" />
          <path className="rd-door-high" d={high} fill="none" />
          <path className="rd-door-low" d={low} fill="none" />
          <line className="rd-door-horizon" x1="0" x2="320" y1="112" y2="112" />
          <circle className="rd-door-sun" r="6" cx={still ? lowEnd.x : undefined} cy={still ? lowEnd.y : undefined}>
            {!still && <animateMotion dur="2.6s" fill="freeze" keyPoints="0;0.9" keyTimes="0;1" calcMode="spline" keySplines="0.25 0.1 0.25 1" path={low} />}
          </circle>
          <text className="rd-door-label" x="160" y="22" textAnchor="middle">
            夏至の日の道
          </text>
          <text className="rd-door-label rd-door-label-low" x="160" y="68" textAnchor="middle">
            冬至の日の道
          </text>
        </svg>
        <figcaption>模式図</figcaption>
      </figure>
      <h2 className="rd-title" id="rd-title">
        {a.title}
      </h2>
      <p className="rd-meta">
        {a.themes}　約 {a.minutes} 分
      </p>
    </header>
  );
}

type Sources = ReadonlyMap<string, Article["sources"][number]>;

function BlockOf({ b, sources }: { b: Block; sources: Sources }): ReactNode {
  switch (b.k) {
    case "p":
      return <P s={b.s} sources={sources} />;
    case "lead":
      return (
        <p className="rd-lead">
          <S s={b.s} sources={sources} />
        </p>
      );
    case "h3":
      return <h4>{b.text}</h4>;
    case "caption":
      return <p className="rd-note">{b.text}</p>;
    case "band":
      return <BandFigure label={b.label} band={b.band} speech={b.speech} />;
    case "art":
      return (
        <figure className="rd-art">
          <img src={ART[b.art]} alt={b.alt} width={1080} height={720} loading="lazy" decoding="async" />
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

function P({ s, sources }: { s: readonly Sentence[]; sources: Sources }) {
  const refs = refsInParagraph(s);
  return (
    <p>
      {s.map((x) => (
        <S key={x.id} s={x} refs={refs.get(x.id) ?? []} sources={sources} />
      ))}
    </p>
  );
}

/** 文：印は文の最後の字と組にして、印だけが行頭に落ちないようにする（U04）。 */
function S({ s, refs = refsOf(s), sources }: { s: Sentence; refs?: readonly string[]; sources: Sources }) {
  if (!refs.length) return <span data-s={s.id}>{s.text}</span>;
  const head = s.text.slice(0, -1);
  const tail = s.text.slice(-1);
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

function BandFigure({ label, band, speech }: { label: string; band: Band; speech: string }) {
  const row = (r: readonly [number, number], name: string, kind: "before" | "after") => (
    <div className="rd-band-row" data-band={kind}>
      <span className="rd-band-name">{name}</span>
      <span className="rd-band-track">
        <span className="rd-band-bar" style={{ left: `${r[0]}%`, width: `${r[1] - r[0]}%` }} />
        <span className="rd-band-mid" style={{ left: `${(r[0] + r[1]) / 2}%` }} />
      </span>
    </div>
  );
  return (
    <figure className="rd-band">
      <figcaption>{label}</figcaption>
      <div role="img" aria-label={speech}>
        {row(band.before, "変化の前", "before")}
        {row(band.after, "変化の後", "after")}
        <div className="rd-band-axis" aria-hidden>
          <span>← 早い時刻</span>
          <span>遅い時刻 →</span>
        </div>
      </div>
      <p className="rd-band-ends" aria-hidden>
        {ends(band).map(([k, v]) => (
          <span key={k}>
            {k}
            <b>{v}</b>
          </span>
        ))}
      </p>
      <p className="rd-band-key" aria-hidden>
        <span className="rd-band-key-mark" />
        帯の中心（日の出と日の入りのまん中）
      </p>
    </figure>
  );
}
