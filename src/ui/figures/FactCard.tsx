// 札の骨組み（docs/design-system.md 4.13c、2026-12-19 渡辺さん）：どの札も同じ 4 段にそろえる。
//   ① 何の話か（項目＝色、右に出どころの札）② 答え（数か一言、すぐ右に差）③ 図（図の辞書から 1 つ）④ 根拠（比べた相手・条件・値の無いわけ）
// 値が無いときも段は同じ：答えに「—」（NO_VALUE）、図は点線、根拠にわけ。言葉と数は呼ぶ側が正本から渡す（ここでは作らない）。
import type { CSSProperties, ReactNode } from "react";
import { Button } from "../kit";
import "./figures.css";

export function FactCard({
  tone,
  label,
  tag,
  answer,
  unit,
  none = false,
  delta,
  figure,
  basis,
  note,
  wide = false,
  on = false,
  onPick,
  children,
}: {
  /** 項目の色（DATA.*）。見出しの字に使う。 */
  tone?: string;
  label: ReactNode;
  /** 出どころの札（Badge など）。 */
  tag?: ReactNode;
  /** 答え：数か一言。null なら答えの段を置かない（図が答えのカード：1 日の流れ）。 */
  answer: ReactNode;
  unit?: ReactNode;
  /** 値が無い（答えは欠測の字の色に）。 */
  none?: boolean;
  /** 差（↑↓ と数）。 */
  delta?: ReactNode;
  figure?: ReactNode;
  /** 根拠の左（比べた相手）と右（条件）。 */
  basis?: ReactNode;
  note?: ReactNode;
  /** 全幅のカード（文の答え）。 */
  wide?: boolean;
  /** 押せる札（日ごとの概要：押すと下のグラフがその項目に）。on＝選んでいる。 */
  on?: boolean;
  onPick?: () => void;
  /** 根拠の下に足すもの（畳んだ詳しい結果など）。 */
  children?: ReactNode;
}) {
  const body = (
    <>
      <div className="fact-head">
        <span>{label}</span>
        {tag}
      </div>
      {answer != null && (
        <div className="fact-answer">
          <span className={`fact-v${none ? " none" : ""}`}>
            {answer}
            {unit && !none && <small>{unit}</small>}
          </span>
          {delta != null && <span className="fact-delta">{delta}</span>}
        </div>
      )}
      {figure}
      {(basis != null || note != null) && (
        <div className="fact-basis">
          <span>{basis}</span>
          {note != null && <span>{note}</span>}
        </div>
      )}
      {children}
    </>
  );
  const style = tone ? ({ "--fact-tone": tone, "--tile-tone": tone } as CSSProperties) : undefined;
  if (!onPick) return <div className={`dg-tile fact${wide ? " wide" : ""}`} style={style}>{body}</div>;
  return (
    <div className={`dg-tile fact press${wide ? " wide" : ""}${on ? " on" : ""}`} style={style}>
      <Button kind="quiet" className="dg-tile-btn" onClick={onPick} aria-pressed={on}>
        {body}
      </Button>
    </div>
  );
}
