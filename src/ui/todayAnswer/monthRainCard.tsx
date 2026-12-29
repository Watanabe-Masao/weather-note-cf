// 今月の雨の日の札（12/19 渡辺さん S1、見本 第 3 版）。伝えたいことは「今月は、前年より雨の日が少ない（多い）」。
// だから：いちばん上に数の無い一言（言葉の層の monthRainCardSaid の lead・leadWord）→ 雨の日 1 日にしずく 1 つの 2 列（今年＝塗り、前年＝枠だけ、左でそろえて長さで見せる。
// 左に日数）→ 根拠の 1 行と「数えた日を見る」（日ごとの今年・前年、外した日、1 mm の定義）。
// しずくは縮めない（大きさが変わると、別の月と見比べたときに長さの意味が変わる）。1 段 DROPS_PER_ROW で折り返し、2 段目も左端にそろえる。
// 降った量（12/28 渡辺さん 案A「いまの札に量を足す」）：しずくの下に、合計の長さの棒を今年・前年で 2 本（同じ目盛り）。棒の区切りは 1 日ごとの量で、
// 1 日でまとめて降ったのか、何日も降ったのかが見える。量を言えない日（now.amount が null）は、しずくだけの前の形。
// 数は言葉の層を通った組の差（pair.counted）だけ。ここで数え直さない。主文（数の入った文）と読み上げは sr-only に残す。
import { useState } from "react";
import type { SaidCard } from "../../../shared/cardWire";
import type { MonthRainAmount, MonthRainInput, MonthRainSum } from "../../../shared/claims/monthRain";
import type { Said } from "../../../shared/said";
import type { MonthRainCardSaid } from "../../../shared/words/monthRainDays";
import type { WordResult } from "../../../shared/words/rule";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Button, Glyph } from "../kit";
import { SaidText } from "../SaidText";

/** 1 段に置くしずくの数。10 ずつなら、段を数えれば日数が読める（320 幅でも、日数の字と 10 個が収まる列の幅にする）。 */
export const DROPS_PER_ROW = 10;
/** しずく 1 つの幅と高さ（px）。 */
const DROP = 18;

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/** しずくの形（上がとがり、下が丸い）。x は左端。 */
// 18 の升に描く：先は上 1、丸い底は中心 11.5・半径 5.5（底は 17、太い枠の線も切れない）。
const dropPath = (x: number, s: number) => {
  const k = s / 18;
  const X = (v: number) => x + v * k;
  const Y = (v: number) => v * k;
  return `M${X(9)} ${Y(1)} C${X(9)} ${Y(1)} ${X(3.5)} ${Y(7.5)} ${X(3.5)} ${Y(11.5)} A${5.5 * k} ${5.5 * k} 0 0 0 ${X(14.5)} ${Y(11.5)} C${X(14.5)} ${Y(7.5)} ${X(9)} ${Y(1)} ${X(9)} ${Y(1)}Z`;
};

function Drop({ x, filled, s = DROP }: { x: number; filled: boolean; s?: number }) {
  return filled ? <path d={dropPath(x, s)} fill={DATA.rain} /> : <path d={dropPath(x, s)} className="mr-drop-line" />;
}

/** n 個を DROPS_PER_ROW ずつの段に分ける（段ごとの個数）。 */
export function dropRows(n: number): number[] {
  const rows: number[] = [];
  for (let left = n; left > 0; left -= DROPS_PER_ROW) rows.push(left > DROPS_PER_ROW ? DROPS_PER_ROW : left);
  return rows;
}

function DropRow({ name, n, count, filled }: { name: string; n: number; count: Said; filled: boolean }) {
  return (
    <div className="mr-row" data-side={filled ? "a" : "b"}>
      <span className="mr-name">{name}</span>
      <span className="mr-n">
        <SaidText said={count} />
      </span>
      <span className="mr-drops" aria-hidden="true">
        {dropRows(n).map((k, r) => (
          <svg key={r} width={k * DROP} height={DROP}>
            {Array.from({ length: k }, (_, j) => (
              <Drop key={j} x={j * DROP} filled={filled} />
            ))}
          </svg>
        ))}
      </span>
    </div>
  );
}

/** 棒の高さ（px）。 */
const BAR = 12;

function AmountRow({ name, sum, said, filled }: { name: string; sum: MonthRainSum; said: Said; filled: boolean }) {
  return (
    <div className="mr-amount" data-side={filled ? "a" : "b"}>
      <span className="mr-name">{name}</span>
      <span className="mr-n">
        <SaidText said={said} />
      </span>
      {sum.total > 0 && (
        <svg className="mr-bar" height={BAR} aria-hidden="true">
          <rect x={filled ? 0 : 1} y={filled ? 0 : 1} height={filled ? BAR : BAR - 2} style={{ rx: "var(--radius-tick)", width: `max(2px, calc(${sum.bar.width}% - ${filled ? 0 : 2}px))` }} {...(filled ? { fill: DATA.rain } : { className: "mr-drop-line" })} />
          {sum.bar.cuts.map((x) => (
            <line key={x} x1={`${x}%`} x2={`${x}%`} y1={0} y2={BAR} className={filled ? "mr-cut" : "mr-drop-line"} />
          ))}
        </svg>
      )}
    </div>
  );
}

function Amount({ of, said }: { of: MonthRainAmount; said: NonNullable<MonthRainCardSaid["amount"]> }) {
  return (
    <>
      <span className="mr-head">
        <SaidText said={said.head} />
      </span>
      <AmountRow name="今年" sum={of.a} said={said.a} filled />
      <AmountRow name="前年" sum={of.b} said={said.b} filled={false} />
    </>
  );
}

/** 数えた日：今年の日ごとに、今年（塗り）と前年の同じ曜日の日（枠）の雨。組にできなかった日は「外す」。 */
function CountedDays({ days, amount }: Pick<MonthRainCardSaid, "days" | "amount">) {
  const [open, setOpen] = useState(false);
  return (
    <div className="nw-check">
      <Button size="sm" kind="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Glyph name={open ? "up" : "down"} size="12px" />
        {open ? "数えた日を閉じる" : "数えた日を見る"}
      </Button>
      {open && (
        <>
          <ol className="nw-days" aria-label="数えた日">
            {days.map(({ day: { date, partner, seen }, label, left }) => {
              return (
                <li key={date} className="nw-day" data-role={seen ? "counted" : "unknown"}>
                  <span className="nw-date">{md(date)}</span>
                  <span className="nw-mm">
                    {seen ? (
                      <svg width={30} height={12} role="img" aria-label={label ?? undefined}>
                        {seen.a ? <g transform="scale(0.66)"><Drop x={0} filled /></g> : <circle cx={6} cy={7} r={1.5} className="mr-dot" />}
                        {seen.b ? <g transform="translate(16,0) scale(0.66)"><Drop x={0} filled={false} /></g> : <circle cx={22} cy={7} r={1.5} className="mr-dot" />}
                      </svg>
                    ) : (
                      left && <SaidText said={left} />
                    )}
                  </span>
                  <span className="nw-tag">{md(partner)}</span>
                </li>
              );
            })}
          </ol>
          <p className="nw-legend">日の降水量 1 mm 以上を「雨の日」として数えます（気象庁の観測）。左のしずく＝今年、右の枠のしずく＝前年（下の日付が前年の同じ曜日の日）。前年の相手の記録が無い日は両方から外します。</p>
          {amount && (
            <p className="nw-legend">
              <SaidText said={amount.more} />
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function MonthRainTile({ input, result, words, rank }: { input: MonthRainInput; result: Extract<WordResult, { kind: "accepted" }>; words: MonthRainCardSaid; /** 雨の日の数の、1978 年からの順位の 1 行（Worker が決める。言える日だけ）。 */ rank?: SaidCard }) {
  const { amount } = input.now;
  return (
    <div className="nw-tile" data-key="rainMonth">
      <FactCard
        wide
        tone={DATA.rain}
        label="今月の雨"
        tag={<span className="nw-src">観測</span>}
        answer={
          <span className="mr-lead">
            <SaidText said={words.lead} />
            <b>
              <SaidText said={words.leadWord} />
            </b>
            <span className="sr-only">。{result.text}</span>
          </span>
        }
        figure={
          <span className="mr-rows">
            {words.amount && (
              <span className="mr-head">
                <SaidText said={words.amount.daysHead} />
              </span>
            )}
            <DropRow name="今年" n={input.pair.a} count={words.counts.a} filled />
            <DropRow name="前年" n={input.pair.b} count={words.counts.b} filled={false} />
            {amount && words.amount && <Amount of={amount} said={words.amount} />}
            <span className="sr-only">
              <SaidText said={words.speech} />
            </span>
          </span>
        }
        basis={
          <span className="nw-lines">
            {rank && (
              <span className="mr-rank">
                <SaidText said={rank.main} />
              </span>
            )}
            {rank?.more.map((s, i) => (
              <span key={i}>
                <SaidText said={s} />
              </span>
            ))}
            <span>
              <SaidText said={words.scope} />
            </span>
            {words.amount && (
              <span>
                <SaidText said={words.amount.legend} />
              </span>
            )}
          </span>
        }
      >
        <CountedDays days={words.days} amount={words.amount} />
      </FactCard>
    </div>
  );
}
