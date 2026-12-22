// 候のページの終わりに置く、節気の話への入口（2026-12-22 渡辺さん「虹の話なんかは二十四節気の方に」＝候から移した話へ戻る道）。
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import type { SekkiPart } from "./sekkiNotes";

/** 候のページから、その候の空の仕組みを受け持つ節気の話へ（候＝見えた一瞬、節気＝仕組み。docs/koyomi.md 3d）。 */
export function SekkiLink({ name, sekki, onTerm }: { name: string; sekki: Readonly<Record<string, readonly SekkiPart[]>>; onTerm: (term: string) => void }) {
  const hit = Object.entries(sekki).flatMap(([term, ps]) => ps.filter((p) => p.from === name).map((p) => ({ term, title: p.title })));
  if (!hit.length) return null;
  return (
    <section className="koyomi-sekki-link" aria-label="節気の話へ">
      {hit.map((h) => (
        <Button key={h.title} kind="quiet" onClick={() => onTerm(h.term)}>
          <small>{h.term}の話</small>
          <b>{h.title}</b>
          <ChevronIcon dir="right" />
        </Button>
      ))}
    </section>
  );
}
