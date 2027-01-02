// 暦の豆知識「春分の日と秋分の日は、どう決まる？」の 1 枚（下書き）。読みものと同じシートの形で、扉の模式・目次・問いは置かない（短い 1 枚のため）。
import { ModalSheet } from "../ui/ModalSheet";
import { EquinoxYearsFig } from "./equinoxYears";
import { EQUINOX_DAYS as E } from "./equinoxDays";
import { P, Phrases } from "./ReadingSheet";
import type { Sentence } from "./toji";

const SOURCES = new Map<string, { id: string; name: string; url: string | null }>(E.sources.map((s) => [s.id, s]));
const Body = ({ ps }: { ps: readonly (readonly Sentence[])[] }) => ps.map((s) => <P key={s[0]!.id} s={s} sources={SOURCES} />);

export function EquinoxDaysSheet({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet title={E.kicker} label={E.title} onClose={onClose} className="rd-sheet">
      <article className="rd" data-season="spring" aria-labelledby="rd-eq-title">
        <h2 className="rd-title" id="rd-eq-title">
          <Phrases text={E.title} />
        </h2>
        <Body ps={E.intro} />
        <section className="rd-section">
          <div className="rd-sep" aria-hidden />
          <h3>
            <Phrases text={E.how.title} />
          </h3>
          <Body ps={E.how.before} />
          <figure className="rd-door-mini rd-fig">
            <EquinoxYearsFig />
            <figcaption>
              <Phrases text={E.how.caption} />
            </figcaption>
          </figure>
        </section>
        <section className="rd-section">
          <div className="rd-sep" aria-hidden />
          <h3>
            <Phrases text={E.why.title} />
          </h3>
          <Body ps={E.why.body} />
        </section>
        <div className="rd-basis">
          <details className="rd-fold">
            <summary>出典</summary>
            <ol className="rd-sources">
              {E.sources.map((s) => (
                <li key={s.id}>
                  <span className="rd-ref-id">{s.id}</span>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.name}
                  </a>
                </li>
              ))}
            </ol>
          </details>
        </div>
      </article>
    </ModalSheet>
  );
}
