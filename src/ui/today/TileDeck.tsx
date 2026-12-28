// 今日の 6 つの値（最高・最低・降水・日照・風・湿度）を 1 枚にまとめた全幅の札（12/28 渡辺さん「画面が長くなるので、これを横長い札に変えてタブかチップで切り替える」）。
// 値と差はチップの中にいつも出し、押さずに 6 つとも読める（段3「今日の答えまで押さずに 0 回」）。図と根拠は、選んだ 1 つの分だけ。
// ここは並べて選ぶだけ。値・図・言葉は呼ぶ側（TodayBoard・todayAnswer/PairCards）が作った物のまま。
import { type CSSProperties, type ReactNode, useState } from "react";
import { FactCard } from "../figures/FactCard";
import { Button } from "../kit";

export interface DeckTile {
  id: string;
  tone: string;
  label: ReactNode;
  answer: ReactNode;
  unit?: ReactNode;
  none?: boolean;
  delta?: ReactNode;
  figure: ReactNode;
  basis?: ReactNode;
  note?: ReactNode;
  /** 同じことを 1 文で言う読み上げの文（図の名前にもなる）。 */
  say?: { id: string; text: ReactNode };
}

export function TileDeck({ label, tiles, tag, answer }: { label: ReactNode; tiles: readonly DeckTile[]; tag?: ReactNode; answer?: ReactNode }) {
  const [picked, setPicked] = useState<string | null>(null);
  const on = tiles.find((t) => t.id === picked) ?? tiles[0];
  if (!on) return null;
  return (
    <FactCard
      wide
      label={label}
      tag={tag}
      answer={answer}
      figure={
        <>
          <div className="deck" role="group" aria-label="見る値を選ぶ">
            {tiles.map((t) => (
              <Button key={t.id} kind="quiet" className="deck-chip" data-tile={t.id} aria-pressed={t === on} style={{ "--tile-tone": t.tone } as CSSProperties} onClick={() => setPicked(t.id)}>
                <span className="deck-top">
                  <b>{t.label}</b>
                  {t.delta != null && <span className="deck-delta">{t.delta}</span>}
                </span>
                <span className={`deck-v${t.none ? " none" : ""}`}>
                  {t.answer}
                  {t.unit && !t.none && <small>{t.unit}</small>}
                </span>
              </Button>
            ))}
          </div>
          {tiles.map((t) => t.say && (
            <span key={t.id} className="sr-only ta-say" id={t.say.id}>
              {t.say.text}
            </span>
          ))}
          {on.figure}
        </>
      }
      basis={on.basis}
      note={on.note}
    />
  );
}
