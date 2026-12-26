// 「データについて」の面（設定と、振り返りの記事の末尾から開く）：何を、いつから持っているか。中身は shared/dataHoldings.ts から。
import { firstDay, SHOWN } from "../../../shared/dataHoldings";
import { ModalSheet } from "../ModalSheet";
import { DATA_WORDS as W, KINDS } from "./words";
import "./dataAbout.css";

type Row = (typeof SHOWN)[number];
function Rows({ items }: { items: readonly Row[] }) {
  return (
    <dl className="data-rows">
      {items.map((h) => {
        const from = firstDay(h);
        return (
          <div key={h.id}>
            <dt>
              <span>{h.name}</span>
              <span className="data-from">{from ? W.from(from.slice(0, 4), +from.slice(5, 7)) : W.nothing}</span>
            </dt>
            <dd>{h.show ?? h.what}</dd>
            {from && h.spans.every((s) => s.at === "site") && <dd>{W.site}</dd>}
          </div>
        );
      })}
    </dl>
  );
}

export function DataSheet({ onClose }: { onClose: () => void }) {
  return (
    <ModalSheet title={W.title} label={W.title} onClose={onClose} className="data-sheet">
      <p className="data-lead">{W.lead}</p>
      {KINDS.map(({ kind, title }) => (
        <section key={kind}>
          <h3>{title}</h3>
          <Rows items={SHOWN.filter((h) => h.kind === kind && h.spans.length > 0)} />
        </section>
      ))}
      <section>
        <h3>{W.notHeld}</h3>
        <Rows items={SHOWN.filter((h) => h.spans.length === 0)} />
      </section>
    </ModalSheet>
  );
}
