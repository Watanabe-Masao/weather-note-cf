// 体感の一日の流れの札（2026-12-29 渡辺さん「もしくは札自体を分けて役割を変えますか？」）：一日どう変わるか。わけは、すぐ下の札（FeelReason.tsx）が時間帯を選んで見せる。
// 上から、一日の流れの文 → 7 つの時間帯の体感の差の棒（上＝比べる日より高い、下＝低い、網かけ＝見込み）。押す所は、日なた・日かげだけ（下の札と一緒に替わる）。
// 計算と「言えるか」はサーバー（shared/claims/feelFlow.ts）、文は shared/words/feelFlow.ts。ここは描くだけ。
import { type CSSProperties, Fragment, type ReactNode, useId } from "react";
import type { CozySun } from "../../../shared/claims/cozySun";
import type { FeelFlow as Flow } from "../../../shared/claims/feelFlow";
import { type Exposure, type FeelBaseDay, type FeelReason, heatOf, isGap } from "../../../shared/claims/feelReason";
import { cozySaid, cozyWhenSaid } from "../../../shared/words/cozySun";
import * as W from "../../../shared/words/feelFlow";
import { FIGURE } from "../../design/figure";
import { DATA } from "../../design/tokens";
import { signedDiff } from "../../shownDiff";
import { signedDiffText } from "../DiffText";
import { FactCard } from "../figures/FactCard";
import { Frame } from "../figures/figures";
import { ItemIcon } from "../icons";
import { ForecastHatch } from "../kit";
import { SaidText } from "../SaidText";

const SIDES = ["sun", "shade"] as const;

export function FeelFlow({ flow, cozy, reason, exposure, pair, tag, note, dry }: { flow: Readonly<Record<Exposure, Flow>>; cozy: CozySun | null; reason: FeelReason; exposure: Exposure; pair: FeelBaseDay | null; tag: ReactNode; note: ReactNode; dry?: ReactNode }) {
  return (
    <FactCard
      wide
      tone={DATA.hot}
      label={<SaidText said={W.FEEL_FLOW_HEAD} />}
      tag={tag}
      answer={
        <span className="fwhy-answer">
          {/* 日なたと日かげの文を重ね、切り替えても下の図を動かさない */}
          <span className="fwhy-still">
            {SIDES.map((e) => (
              <Say key={e} flow={flow[e]} exposure={e} pair={pair} on={e === exposure} />
            ))}
          </span>
          {cozy && <Cozy cozy={cozy} on={exposure === "sun"} />}
          {dry}
        </span>
      }
      figure={
        <div className="fwhy-reason">
          <p className="fwhy-span">
            <SaidText said={W.flowSpanSaid(pair)} />
            {note}
          </p>
          <Bars reason={reason} exposure={exposure} />
        </div>
      }
    />
  );
}

/** 読み込みのあいだの、同じ高さの場所。 */
export function FeelFlowWait() {
  return <FactCard wide tone={DATA.hot} label={<SaidText said={W.FEEL_FLOW_HEAD} />} answer={null} figure={<span className="tb-flow-wait" />} />;
}

function Say({ flow, exposure, pair, on }: { flow: Flow; exposure: Exposure; pair: FeelBaseDay | null; on: boolean }) {
  const { lines, apart } = W.flowSaid(flow, exposure, pair);
  return (
    <span className={on ? "fwhy-say both" : "fwhy-say both unseen"} aria-hidden={on ? undefined : true}>
      {apart ? (
        lines.map((s, i) => (
          <span key={i}>
            <SaidText said={s} />
          </span>
        ))
      ) : (
        <span>
          {lines.map((s, i) => (
            <Fragment key={i}>
              {i > 0 && <wbr />}
              <SaidText said={s} />
            </Fragment>
          ))}
        </span>
      )}
    </span>
  );
}

/** 風をよけられる日なたの一言。日なたの話なので、日かげの面では見えなくする（場所は残し、図を動かさない）。 */
function Cozy({ cozy, on }: { cozy: CozySun; on: boolean }) {
  const [where, said] = cozySaid(cozy);
  return (
    <span className={on ? "fwhy-air fwhy-cozy" : "fwhy-air fwhy-cozy unseen"} aria-hidden={on ? undefined : true} data-cozy style={{ "--fwhy-tone": DATA.radiation } as CSSProperties}>
      <ItemIcon id="radiation" />
      <b>
        <SaidText said={where} />
        <wbr />
        <SaidText said={said} />
      </b>
      <small>
        <SaidText said={cozyWhenSaid(cozy)} />
      </small>
    </span>
  );
}

/** 時間帯ごとの体感の差。時間帯の幅は時間の長さによらず同じで、時刻は区切りの所に書く。 */
function Bars({ reason, exposure }: { reason: FeelReason; exposure: Exposure }) {
  const hatch = useId();
  const F = FIGURE.feelFlow;
  const { bands } = reason;
  // 縦の尺度は、日なたと日かげで同じ
  const top = Math.max(F.least, ...bands.flatMap((b) => (isGap(b) ? [] : SIDES.map((e) => Math.abs(b[e].total)))));
  const coming = bands.flatMap((b, i) => (!isGap(b) && b.forecast ? [i] : []));
  const zero = F.num + F.half;
  const foot = zero + F.half + F.num;
  return (
    <Frame size="l" kind="feel-flow" height={foot + F.row * (coming.length ? 3 : 2)} left={0} label="時間帯ごとの、比べる日との体感の差">
      {({ w }) => {
        const step = w / bands.length;
        const bar = Math.min(F.barMax, step * F.bar);
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
            </defs>
            {bands.map((b, i) => {
              const x = step * (i + 0.5);
              const total = isGap(b) ? null : b[exposure].total;
              const h = total === null ? 0 : Math.max(F.thin, (Math.abs(total) / top) * F.half);
              const up = total !== null && total > 0;
              return (
                <g key={b.id} data-flow={b.id} data-way={total === null ? undefined : (heatOf(total).way ?? undefined)}>
                  {!isGap(b) && b.forecast && <rect data-hatch="forecast" x={x - step / 2} y={0} width={step} height={foot} fill={`url(#${hatch})`} />}
                  {total === null ? (
                    <line x1={x - bar / 2} x2={x + bar / 2} y1={zero} y2={zero} className="fig-none" strokeDasharray={FIGURE.dash.pending} />
                  ) : (
                    <>
                      <rect x={x - bar / 2} y={up ? zero - h : zero} width={bar} height={h} rx={Math.min(F.radius, h / 2)} className="fwhy-bar" />
                      <text x={x} y={up ? zero - h - F.above : zero + h + F.below} textAnchor="middle" className={step < F.tight ? "fwhy-num tight" : "fwhy-num"}>
                        {signedDiffText(signedDiff(total, 0, 1))}
                      </text>
                    </>
                  )}
                  {/* 左端の「夜明け前」は、狭い幅だと列より長いので、図の左端にそろえ、隣の「朝」を字の分だけ離す */}
                  <text x={i === 0 && step < F.nameWidth ? 0 : i === 1 ? Math.max(x, F.nameWidth + F.name) : x} y={foot + F.name} textAnchor={i === 0 && step < F.nameWidth ? "start" : "middle"} className="fflow-name">
                    <SaidText said={W.flowPart(b.id)} />
                  </text>
                </g>
              );
            })}
            {/* 見込みの字は、網かけの続く所の真ん中に 1 回だけ */}
            {coming.length > 0 && (
              <text x={(step * (coming[0]! + coming[coming.length - 1]! + 1)) / 2} y={foot + F.row * 2 + F.name} textAnchor="middle" className="fflow-hour" data-ahead>
                <SaidText said={W.FLOW_AHEAD} />
              </text>
            )}
            <line x1={0} x2={w} y1={zero} y2={zero} className="fig-track" />
            {[...bands.map((b) => b.from), bands[bands.length - 1]!.to].map((n, i) => (
              <text key={i} x={step * i} y={foot + F.row + F.name} textAnchor={i === 0 ? "start" : i === bands.length ? "end" : "middle"} className="fflow-hour">
                <SaidText said={W.flowHour(n, i === bands.length)} />
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}
