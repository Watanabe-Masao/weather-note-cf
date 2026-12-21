// 空の読みもの（読み物）のシート。冬至の札の入口から、押したときだけ読む（lazyScreens の ReadingSheet）。
// 満月の物語（全画面の絵本）とは別のもの：ふだんのシートの上で、ふだんの字の大きさのまま読む文章（12/21 7:07 渡辺さん「混ぜない」）。
// 文と数は記事データ（./toji.ts）から。ここでは並べ方だけを決め、文を作らない。
import { useRef, type ReactNode } from "react";
import { Button } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { TOJI, type Band, type Block } from "./toji";
import "./reading.css";

export function ReadingSheet({ onClose }: { onClose: () => void }) {
  const a = TOJI;
  const body = useRef<HTMLDivElement>(null);
  const jump = (id: string) => {
    const el = body.current?.querySelector<HTMLElement>(`[data-section="${id}"]`);
    el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  };
  return (
    <ModalSheet title={`空の読みもの　${a.term}`} onClose={onClose} className="rd-sheet">
      <article className="rd" ref={body} aria-labelledby="rd-title">
        <p className="rd-series">{a.series}</p>
        <h2 className="rd-title" id="rd-title">
          {a.title}
        </h2>
        <p className="rd-meta">
          {a.themes}　約 {a.minutes} 分
        </p>
        {a.intro.map((p) => (
          <P key={p.text} text={p.text} refs={p.refs} />
        ))}
        <nav className="rd-toc" aria-label="目次">
          <p className="rd-toc-head">目次</p>
          <ol>
            {a.sections.map((s) => (
              <li key={s.id}>
                <Button kind="quiet" className="rd-toc-item" onClick={() => jump(s.id)}>
                  <span className="rd-theme">{s.theme}</span>
                  <span>{s.title}</span>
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
              <BlockOf key={i} b={b} />
            ))}
          </section>
        ))}
        <section className="rd-section rd-after" aria-labelledby="rd-q">
          <h3 id="rd-q">読み終えたら</h3>
          {a.questions.map((q) => (
            <details key={q.q} className="rd-q">
              <summary>{q.q}</summary>
              <p>{q.a}</p>
            </details>
          ))}
        </section>
        <details className="rd-fold">
          <summary>計算の補足</summary>
          <ul>
            {a.notes.map((n) => (
              <li key={n.text}>
                {n.text}
                <Refs refs={n.refs} />
              </li>
            ))}
          </ul>
        </details>
        <details className="rd-fold">
          <summary>出典</summary>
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
      </article>
    </ModalSheet>
  );
}

function BlockOf({ b }: { b: Block }): ReactNode {
  switch (b.k) {
    case "p":
      return <P text={b.text} refs={b.refs} />;
    case "lead":
      return <p className="rd-lead">{b.text}</p>;
    case "h3":
      return <h4>{b.text}</h4>;
    case "note":
      return (
        <p className="rd-note">
          {b.text}
          <Refs refs={b.refs} />
        </p>
      );
    case "table":
      return <SunTable caption={b.caption} />;
    case "delta":
      return <Delta />;
    case "band":
      return <BandFigure label={b.label} band={b.band} speech={b.speech} />;
  }
}

function P({ text, refs }: { text: string; refs?: readonly string[] }) {
  return (
    <p>
      {text}
      <Refs refs={refs} />
    </p>
  );
}

/** 出典の印（小さく、文の終わりに）。読み上げでは「出典 N1、N3」。 */
function Refs({ refs }: { refs?: readonly string[] }) {
  if (!refs?.length) return null;
  return (
    <sup className="rd-ref" aria-label={`出典 ${refs.join("、")}`}>
      {refs.join("・")}
    </sup>
  );
}

const dayOf = (d: string) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日`;

function SunTable({ caption }: { caption: string }) {
  const [a, b] = TOJI.table.rows;
  const rows = [
    ["日の出", a.rise, b.rise],
    ["日の入り", a.set, b.set],
    ["昼の長さ", a.daylight, b.daylight],
  ] as const;
  return (
    <table className="rd-table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <td />
          <th scope="col">{dayOf(a.date)}</th>
          <th scope="col">{dayOf(b.date)}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, x, y]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{x}</td>
            <td>{y}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 表の下の分け：朝・夕方・昼の 3 つ。向きの言葉（遅く・短く）は数のすぐあと。 */
function Delta() {
  const s = TOJI.table.split;
  const parts = [
    ["日の出", `${s.morning} 分遅く`],
    ["日の入り", `${s.evening} 分遅く`],
    ["昼の長さ", `${s.day} 分短く`],
  ] as const;
  return (
    <ul className="rd-delta">
      {parts.map(([name, v]) => (
        <li key={name}>
          <span>{name}</span>
          <b>{v}</b>
        </li>
      ))}
    </ul>
  );
}

/**
 * 帯の模式図：共通の相対時刻軸 0–100（左ほど早い時刻）に、前と後の 2 本の帯。中心（中点）に短い縦線。
 * 説明用の形で、時刻の目盛りは置かない（実際の時刻と読まれないため）。読み上げは speech の文（図は 1 つの絵として読む）。
 */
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
          <span>早い時刻</span>
          <span>遅い時刻</span>
        </div>
      </div>
    </figure>
  );
}
