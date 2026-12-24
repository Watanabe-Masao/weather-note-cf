// 差を描く部品：符号の書き方（表）と矢印の書き方（札）。文字は言葉の層（shared/words/shownDiff.ts）が作った物のまま。
import { Fragment, type ReactNode } from "react";
import { NO_VALUE } from "../../shared/numbers";
import type { Said } from "../../shared/said";
import type { DiffSaid } from "../shownDiff";
import { SaidText } from "./SaidText";

/** 差を書かないときは null（呼ぶ側が「—」などを出せるように、部品でなく関数）。small は「以上・以下」を小さく書く所のクラス。 */
export const signedDiffText = (d: DiffSaid | null, small?: string): ReactNode =>
  d &&
  (small && d.bound ? (
    <>
      <SaidText said={d.head} />
      <small className={small}>
        <SaidText said={d.bound} />
      </small>
    </>
  ) : (
    <SaidText said={d.signed} />
  ));
export const arrowDiffText = (d: DiffSaid | null): ReactNode => d && <SaidText said={d.arrow} />;
/** 言葉になった差（日数つきなど）。出せないときは「—」。 */
export const diffOrNone = (said: Said | null | undefined): ReactNode => (said ? <SaidText said={said} /> : NO_VALUE);
/** 並べる物の間に区切りを入れる。 */
export const joined = (parts: readonly ReactNode[], separator: string): ReactNode =>
  parts.map((x, i) => (
    <Fragment key={i}>
      {i > 0 && separator}
      {x}
    </Fragment>
  ));
