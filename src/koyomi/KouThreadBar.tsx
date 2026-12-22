// 候のページと節気の扉の上の部品（12/22 渡辺さん「ここを工夫したほうが」、目盛り・‹ 冬至・糸 の代わり）。
// 横に一本の糸を渡す。糸の左の端は小寒、右の端は冬至で、一年の長さ（目盛りは打たない）。
// - 候のページ：この候が乗る糸の候を玉で置き、この候だけ金。押すと、その糸がほどけた「七十二候の糸」が開く。
// - 節気の扉：24 の節気を玉で置き、この節気だけ金。押すと「七十二候の糸」がその節気の所で開く。
// 玉の横の位置は一年の中の位置（候の番号 / 71）。どの糸も同じ物差しなので、3 つの糸も 16 の糸も同じ形で読める。
import type { ReactNode } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { TERM_SEASON, TERMS, startsSeason } from "./kouBook";
import { kouIndex } from "./kouOrder";
import { threadsOf } from "./kouThreads";
import { seasonStyle } from "./seasonColor";

const W = 300, H = 14, R = 2, NOW = 4;
// 季節の境目（立春・立夏・立秋・立冬の初候）：一年の線だと分かるように、細い縦の印を季節の色で（12/22 アートディレクター役「進み具合の棒に見える」）
const SEASONS = TERMS.flatMap((t, i) => (startsSeason(t.term) ? [{ x: kouIndex(t.kou[0]), season: TERM_SEASON[i] }] : []));
const at = (i: number) => (i / 71) * W;

function Bar({ dots, now, label, name, onOpen }: { dots: number[]; now: number; label: string; name: string; onOpen: () => void }) {
  const lo = Math.min(...dots), hi = Math.max(...dots);
  return (
    <Button kind="quiet" className="koyomi-bar" onClick={onOpen} aria-label={label}>
      <small>
        {name}
        <ChevronIcon dir="right" />
      </small>
      <svg viewBox={`${-NOW - 2} 0 ${W + NOW * 2 + 4} ${H}`} aria-hidden>
        <line className="koyomi-bar-year" x1={0} x2={W} y1={H / 2} y2={H / 2} />
        {SEASONS.map((m) => (
          <line key={m.season} className="koyomi-bar-season" data-season={m.season} style={seasonStyle(m.season)} x1={at(m.x)} x2={at(m.x)} y1={H / 2 - 4} y2={H / 2 + 4} />
        ))}
        <line className="koyomi-bar-span" x1={at(lo)} x2={at(hi)} y1={H / 2} y2={H / 2} />
        {dots.map((i) => (i === now ? null : <circle key={i} cx={at(i)} cy={H / 2} r={R} />))}
        <circle className="koyomi-bar-now" cx={at(now)} cy={H / 2} r={NOW} />
      </svg>
    </Button>
  );
}

/** 候のページの上：この候が乗る（最初の）糸。 */
export function KouThreadBar({ name, onOpen }: { name: string; onOpen: (thread: string) => void }) {
  const t = threadsOf(name)[0];
  if (!t) return null;
  return <Bar dots={t.kou.map(kouIndex)} now={kouIndex(name)} name={`${t.name}の糸`} label={`${t.name}の糸をほどいて見る`} onOpen={() => onOpen(t.id)} />;
}

/** 節気の扉の上：24 の節気（それぞれの初候の位置）。扉の中にあった 24 の点の列はこれに移した。 */
export function TermBar({ term, onOpen }: { term: string; onOpen: () => void }) {
  const i = TERMS.findIndex((t) => t.term === term);
  return <Bar dots={TERMS.map((t) => kouIndex(t.kou[0]))} now={kouIndex(TERMS[i].kou[0])} name="七十二候の糸" label="七十二候の糸をこの節気の所で開く" onOpen={onOpen} />;
}

/** シートの上の帯：戻るときは左に「‹ 戻る先」（kouTrail.ts の backName）、右に糸（children）。 */
export function BackHead({ backTo, onBack, children }: { backTo: string | null; onBack: () => void; children: ReactNode }) {
  return (
    <span className="koyomi-head">
      {backTo && (
        <Button kind="quiet" className="koyomi-back" onClick={onBack} aria-label={`${backTo}へ戻る`}>
          <ChevronIcon dir="left" />
          <span>{backTo}</span>
        </Button>
      )}
      {children}
    </span>
  );
}
