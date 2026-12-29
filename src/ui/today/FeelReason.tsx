// 体感が変わったわけの札（12/28 渡辺さん「むしろこの固定部分で」「これも欲しい」）：「今日」のページの湿度の札の下、全幅。
// 上から、一言 → 選んだ時間帯の段の図（昨日の高さから、日差し・風・気温・湿度の順に上がり下がりして今日の高さに着く）→ 昨日・今日の実際の値 → 時間帯 × 要素の表（押すと、上がその時間帯に替わる）。
// 比べるのは昨日の同じ時間か、1 つ前の時間（2026-12-29、切り替え。夜明け前の 1 つ前は昨日の夜遅く）。ページの比べる日ではない。計算と「言えるか」はサーバー（/api/feel-today、shared/claims/feelReason.ts）、文は shared/words/feelReason.ts。ここは描くだけ。
import { type CSSProperties, Fragment, type ReactNode, useState } from "react";
import { type Exposure, type Factor, FACTORS, type FeelBand, type FeelBaseDay, type FeelPart, type FeelReason as Reason, type FeelRefusal, type FeelSide, edgesOf, HEAT_TOP, heatOf, isGap, stepsOf } from "../../../shared/claims/feelReason";
import type { CozySun } from "../../../shared/claims/cozySun";
import type { FeelFlow as Flow } from "../../../shared/claims/feelFlow";
import type { Said } from "../../../shared/said";
import * as W from "../../../shared/words/feelReason";
import type { WeatherStore } from "../../data/store";
import { type KeptFrom, useFeelToday } from "../../data/useFeelToday";
import { FIGURE } from "../../design/figure";
import { DATA } from "../../design/tokens";
import { signedDiff } from "../../shownDiff";
import { signedDiffText } from "../DiffText";
import { FactCard } from "../figures/FactCard";
import { Frame } from "../figures/figures";
import { ItemIcon } from "../icons";
import { Button, Segmented } from "../kit";
import { SaidText } from "../SaidText";
import { DryLine } from "./DryLine";
import { FeelFlow, FeelFlowWait } from "./FeelFlow";
import "./feelReason.css";

/** 日ごとの観測所のうち、風の高さと式を確かめた所（高知だけ、12/28 渡辺さん）。 */
export const FEEL_STATION = "47893";
type Basis = "yesterday" | "previous";
const LOOK: Readonly<Record<Factor, { icon: string; color: keyof typeof DATA }>> = {
  sun: { icon: "radiation", color: "radiation" },
  wind: { icon: "wind", color: "wind" },
  temp: { icon: "temp", color: "temp" },
  humidity: { icon: "humidity", color: "humidity" },
};
/** 日本の時刻（8:12）。 */
const clockOf = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(11, 16).replace(/^0/, "");
const signed = (v: number) => signedDiffText(signedDiff(v, 0, 1));
const toneOf = (f: Factor) => ({ "--fwhy-tone": DATA[LOOK[f].color] }) as CSSProperties;

export function FeelReason({ store, station, today }: { store: WeatherStore; station: string; today: string }) {
  const here = station === FEEL_STATION;
  const { answer, waiting, old } = useFeelToday(station, today, here);
  if (!here) return null;
  return <FeelCards answer={answer && { same: answer.yesterday, previous: answer.previous, flow: answer.flow, cozy: answer.cozy }} waiting={waiting} old={old} dry={<DryLine store={store} station={station} today={today} />} />;
}

/** 日なたと日かげの切り替え。 */
const Sides = ({ on, onPick }: { on: Exposure; onPick: (e: Exposure) => void }) => <Segmented label="日なたか日かげか" value={on} onChange={onPick} options={(["sun", "shade"] as const).map((id) => ({ id, label: <SaidText said={W.EXPOSURE_NAME[id]} /> }))} />;
/** 古くなった答えに添える、読み込んだ時刻。 */
const KeptNote = ({ old }: { old: KeptFrom }) => (
  <span className="fwhy-kept" data-kept>
    <SaidText said={W.keptSaid(clockOf(old.at), old.again)} />
  </span>
);

/**
 * 前の日との比べの 2 枚（「今日」と「日ごと」）：一日の流れ（FeelFlow）と、時間帯を選んで見るわけ（FeelCard）。2026-12-29 渡辺さん「札自体を分けて役割を変えますか？」：
 * 1 枚だと、時間帯を押したあと、一日の一言に戻れなかった。日なた・日かげは 2 枚で一緒に替わる。流れを作れないときは、わけの札だけ（わけもそこで言う）。
 */
export function FeelCards({ answer, dry, ...rest }: { answer: { same: Reason | null; previous: Reason | null; flow: Readonly<Record<Exposure, Flow>> | null; cozy: CozySun | null } | null; waiting: boolean; old?: KeptFrom | null; pair?: FeelBaseDay | null; refused?: FeelRefusal | null; dry?: ReactNode; day?: string }) {
  const [exposure, onExposure] = useState<Exposure>("sun");
  const { old, pair = null } = rest;
  return (
    <>
      {answer?.same && answer.flow ? <FeelFlow flow={answer.flow} cozy={answer.cozy} reason={answer.same} exposure={exposure} pair={pair} tag={<Sides on={exposure} onPick={onExposure} />} note={old && <KeptNote old={old} />} dry={dry} /> : !answer && rest.waiting && <FeelFlowWait />}
      <FeelCard {...rest} answer={answer} shared={{ exposure, onExposure }} />
    </>
  );
}

/**
 * わけの札の本体。「今日」のページ（昨日・1 つ前の時間との比べ）と「比べる」「日ごと」のページ（選んだ 2 日・前の日、src/ui/FeelPairCard.tsx）が、同じこれを使う。
 * shared＝上に一日の流れの札があるとき：日なた・日かげを一緒に替え、一言はいつも、開いている時間帯の話だけにする（無ければ「比べる」：はじめの一言に対比も出す）。
 * pair＝選んだ 2 日の比べ方（日の名前だけが替わる）。previous を渡さなければ、比べる元の切り替えは出さない。
 */
export function FeelCard({ answer, waiting, old = null, pair = null, refused = null, day = "", shared }: { answer: { same: Reason | null; previous?: Reason | null } | null; waiting: boolean; old?: KeptFrom | null; pair?: FeelBaseDay | null; refused?: FeelRefusal | null; day?: string; shared?: { exposure: Exposure; onExposure: (e: Exposure) => void } }) {
  const [kept, setKept] = useState<{ exposure?: Exposure; band?: FeelPart; basis?: Basis; day?: string }>({ day });
  // 日を替えたら、押していた時間帯だけ忘れる（その日の一言から）。日なた・日かげと、比べる元は、続けて見比べられるようにそのまま
  const ofDay = (k: typeof kept): typeof kept => (k.day === day ? k : { ...k, band: undefined, day });
  const picked = ofDay(kept);
  const setPicked = (to: (p: typeof kept) => typeof kept) => setKept((k) => to(ofDay(k)));
  const basis = picked.basis ?? "yesterday";
  // 選んだ比べ方で比べられなければ、もう片方の比べに替えずに、比べられないと言う（2026-12-29 外部レビュー ②）
  const r = answer && (basis === "yesterday" ? answer.same : answer.previous);
  const label = <SaidText said={W.FEEL_REASON_HEAD} />;
  const bases = (from?: FeelPart) => answer?.previous !== undefined && (
    <Segmented
      label="どの時間と比べるか"
      value={basis}
      // 開いていた時間帯のまま、比べる元だけを替える
      onChange={(to) => setPicked((p) => ({ ...p, basis: to, band: p.band ?? from }))}
      options={(["yesterday", "previous"] as const).map((id) => ({ id, label: <SaidText said={W.basisName(id, pair)} /> }))}
    />
  );
  // 比べられない答えでも、古ければ時刻を添える（そのあと値がそろったかもしれない）
  const keptNote = old && <KeptNote old={old} />;
  if (!r) {
    const why = (
      <span>
        <SaidText said={answer ? W.REFUSED[(basis === "yesterday" && refused) || "few"] : waiting ? W.waitSaid(pair !== null) : W.FEEL_REASON_LOST} />
        {keptNote}
      </span>
    );
    return <FactCard wide tone={DATA.hot} label={label} answer={null} figure={answer ? bases() : <span className={waiting ? "tb-feel-wait" : "tb-wait"} />} basis={why} />;
  }
  const exposure = shared?.exposure ?? picked.exposure ?? "sun";
  const onExposure = shared?.onExposure ?? ((e: Exposure) => setPicked((p) => ({ ...p, exposure: e })));
  const at = (id: FeelPart | undefined) => r.bands.find((b): b is FeelBand => b.id === id && !isGap(b));
  const head = r.head[exposure];
  const band = at(picked.band) ?? at(head.band)!;
  const side = band[exposure];
  // 時間帯を押したら、その時間帯だけの一言。はじめは、2 つの側の対比があればそれを言う（一日の流れの札があれば、そちらが言う）。
  const contrast = shared || at(picked.band) ? null : head.contrast;
  const [lead, main] = contrast ? W.contrastSaid(contrast, band.id, exposure === "shade", band.over, pair) : bandSaid(band, exposure, pair, !!shared);
  const span = contrast?.kind === "parts" ? W.spansSaid(at("morning")!, at("noon")!, pair) : W.spanSaid(band, pair);
  // 押すたびに文の行の数が変わると、下の切り替えと表が動く（2026-12-29 渡辺さん「個人的には4は気になります」）。出うる文を全部、見えない形で重ねて、いちばん高い物に高さをそろえる。
  const all = everySaid([answer.same, answer.previous].flatMap((x) => x ?? []), pair, !!shared);
  return (
    <FactCard
      wide
      tone={DATA.hot}
      label={label}
      tag={<Sides on={exposure} onPick={onExposure} />}
      answer={
        <span className="fwhy-answer">
          <span className="fwhy-still">
            <Unseen of={all.says} />
            {/* はじめの対比は 1 続きで折る */}
            {all.heads.map((l, i) => (
              <span key={i} className="fwhy-say both unseen" aria-hidden="true">
                <OneRun lines={l} />
              </span>
            ))}
            <span className={contrast ? "fwhy-say both" : "fwhy-say"}>
              {contrast ? (
                <OneRun lines={[lead, main]} />
              ) : (
                <>
                  <span>
                    <SaidText said={lead} />
                  </span>
                  <span>
                    <SaidText said={main} />
                  </span>
                </>
              )}
            </span>
          </span>
        </span>
      }
      figure={
        <div className="fwhy-reason">
          {bases(band.id)}
          <div className="fwhy-still">
            <Unseen of={all.spans} className="fwhy-span" />
            <p className="fwhy-span">
              <SaidText said={span} />
              {keptNote}
            </p>
          </div>
          <Steps band={band} pair={pair} side={side} reach={Math.max(FIGURE.feelSteps.least, r.reach)} />
          <Table r={r} pair={pair} exposure={exposure} on={band.id} band={band} onPick={(id) => setPicked((p) => ({ ...p, exposure, band: id }))} />
        </div>
      }
    >
      {/* 札が iPhone の 1 画面に収まるよう、説明は畳む（2026-12-29 渡辺さん「せめて画面に収まるサイズに」）。枠の意味だけは、開かなくても見える */}
      <details className="fwhy-how">
        <summary>
          <span className="fwhy-key">
            <i data-lead />
            <SaidText said={W.LEAD_KEY} />
          </span>
          <span className="fwhy-open">
            <SaidText said={W.HOW_TO_READ} />
          </span>
        </summary>
        <span className="fwhy-key">
          <i data-way="warmer" />
          <SaidText said={W.RAISE_KEY} />
        </span>
        <span className="fwhy-key">
          <i data-way="colder" />
          <SaidText said={W.LOWER_KEY} />
        </span>
        <p>
          {band.base && <SaidText said={W.previousNote(pair)} />}
          <SaidText said={W.LEAD_NOTE} />
          <SaidText said={W.partsNote(pair !== null)} />
          <SaidText said={W.heatNote(HEAT_TOP)} />
          <SaidText said={W.FEEL_REASON_NOTE} />
          {exposure === "sun" && r.bands.some((b) => !isGap(b) && b.noBeam) && <SaidText said={W.NO_BEAM_NOTE} />}
        </p>
      </details>
    </FactCard>
  );
}

type Lines = readonly Said[];
/** その時間帯だけの一言（2 行）。 */
const bandSaid = (b: FeelBand, e: Exposure, pair: FeelBaseDay | null, led: boolean): Lines => (led ? W.partLed(b.id, e === "shade", plainSaid(b, e, pair, false)) : plainSaid(b, e, pair, e === "shade"));
/** shade＝「日かげなら、」と言う。 */
const plainSaid = (b: FeelBand, e: Exposure, pair: FeelBaseDay | null, shade: boolean) => (b.base ? W.stepSaid(b[e].say, b.base, shade, b.over, pair) : pair ? W.daysSaid(b[e].say, pair, shade, b.over) : W.feelSaid(b[e].say, shade, b.over));
/** 対比の一言。「日なたは」だけの行を作らないよう、2 つを 1 続きで折る。 */
const OneRun = ({ lines }: { lines: Lines }) => (
  <span>
    {lines.map((s, i) => (
      <Fragment key={i}>
        {/* 2 つの間でも折れるように：折れないと、長い対比が 3 行になる */}
        {i > 0 && <wbr />}
        <SaidText said={s} />
      </Fragment>
    ))}
  </span>
);
/** この答えで出うる一言と、比べた時間の文の全部（どちらの比べ方も、日なたも日かげも）。 */
function everySaid(reasons: readonly Reason[], pair: FeelBaseDay | null, led: boolean): { says: Lines[]; heads: Lines[]; spans: Lines[] } {
  const sides = ["sun", "shade"] as const;
  const each = reasons.flatMap((r) => r.bands.flatMap((b) => (isGap(b) ? [] : sides.map((e) => ({ b, e })))));
  const heads = reasons.flatMap((r) =>
    sides.flatMap((e) => {
      const { contrast: c, band } = r.head[e];
      const at = (id: FeelPart) => r.bands.find((x): x is FeelBand => x.id === id && !isGap(x))!;
      if (!c || led) return [];
      const span = c.kind === "parts" ? [[W.spansSaid(at("morning"), at("noon"), pair)]] : [];
      return [{ said: W.contrastSaid(c, band, e === "shade", at(band).over, pair), span }];
    }),
  );
  return { says: each.map(({ b, e }) => bandSaid(b, e, pair, led)), heads: heads.map((h) => h.said), spans: [...each.map(({ b }) => [W.spanSaid(b, pair)]), ...heads.flatMap((h) => h.span)] };
}
/** 高さだけを取る、見えない写し。読み上げにも出ない。 */
function Unseen({ of, className = "fwhy-say" }: { of: readonly Lines[]; className?: string }) {
  return of.map((lines, n) => (
    <span key={n} className={`${className} unseen`} aria-hidden="true">
      {lines.map((s, i) => (
        <span key={i}>
          <SaidText said={s} />
        </span>
      ))}
    </span>
  ));
}

/** 段の図。左の輪が比べる元（昨日か 1 つ前の時間）、右の点が今日。 */
function Steps({ band, pair, side, reach }: { band: FeelBand; pair: FeelBaseDay | null; side: FeelSide; reach: number }) {
  const F = FIGURE.feelSteps;
  const steps = stepsOf(side);
  const { hi, lo } = edgesOf(side);
  // 縦の尺度は、同じ比べ方の中では、時間帯や日なた・日かげを替えても同じ（2026-12-29 外部レビュー ④）
  const scale = F.plot / reach;
  const up = side.total > 0;
  // 今日の字（2 行）が来る側に広い余白を取る：上がれば上、下がれば下。
  const above = up ? F.room.end : F.room.start;
  const y = (v: number) => above + F.plot / 2 - (v - (hi + lo) / 2) * scale;
  return (
    <Frame size="l" kind="feel-steps" height={F.room.start + F.plot + F.room.end} left={0} label="比べる元からの、体感の変わり方">
      {({ w }) => {
        const { name, total, gap } = F.cols;
        const col = (w - name - total - gap * (steps.length + 1)) / steps.length;
        const x = (i: number) => name + gap + (col + gap) * i + col / 2;
        // 狭い画面では、隣の数と重ならないよう、棒の数をどれも小さくそろえる
        const tight = col < F.tight;
        const bar = Math.min(F.barMax, col * F.bar);
        const [x0, x1] = [name / 2, w - total / 2];
        const end = y(side.total);
        return (
          <>
            <line x1={0} x2={w} y1={y(0)} y2={y(0)} className="fwhy-zero" />
            {steps.map((s, i) => (
              <line key={s.factor} x1={i ? x(i - 1) + bar / 2 : x0 + F.before} x2={x(i) - bar / 2} y1={y(s.from)} y2={y(s.from)} className="fwhy-link" />
            ))}
            <line x1={x(steps.length - 1) + bar / 2} x2={x1} y1={end} y2={end} className="fwhy-link" />
            {steps.map((s, i) => {
              const rise = s.to > s.from;
              const [top, h] = [Math.min(y(s.from), y(s.to)), Math.max(2, Math.abs(y(s.to) - y(s.from)))];
              const main = side.lead === s.factor;
              // 「前日の夜遅く」は長く、最初の棒の下（上）まで届くので、最初の数は反対の側に置く
              const overBar = i === 0 && band.base?.yesterday ? up : rise;
              const [cx, cy] = [x(i), top + h / 2];
              const tip = rise ? -F.arrow / 2 : F.arrow / 2;
              return (
                <g key={s.factor} data-step={s.factor} data-way={heatOf(side.parts[s.factor]).way ?? undefined}>
                  <rect x={cx - bar / 2} y={top} width={bar} height={h} rx={Math.min(F.radius, h / 2)} className="fwhy-bar" />
                  {h > F.arrowFrom && <path d={`M${cx - F.arrow} ${cy - tip}L${cx} ${cy + tip}L${cx + F.arrow} ${cy - tip}`} className="fwhy-arrow" />}
                  <text x={cx} y={overBar ? top - F.num.above : top + h + (main ? F.num.lead : F.num.below)} textAnchor="middle" className={tight ? "fwhy-num tight" : main ? "fwhy-num lead" : "fwhy-num"}>
                    {signed(side.parts[s.factor])}
                  </text>
                </g>
              );
            })}
            <circle cx={x0} cy={y(0)} r={F.before} className="fwhy-before" />
            <text x={band.base?.yesterday ? 0 : x0} y={y(0) + (up ? F.day.far : -F.day.near)} textAnchor={band.base?.yesterday ? "start" : "middle"} className="fwhy-day">
              <SaidText said={band.base ? W.baseSaid(band.base, pair) : W.beforeName(pair)} />
            </text>
            <line x1={x1} x2={x1} y1={y(0)} y2={end} className="fwhy-after-line" />
            <circle cx={x1} cy={end} r={F.after} className="fwhy-after" />
            {/* 「夜明け前」は 4 字で右端から出るので、端にそろえる */}
            <text x={band.base?.yesterday ? w : x1} y={end + (up ? -F.day.near - F.day.value : F.day.far)} textAnchor={band.base?.yesterday ? "end" : "middle"} className="fwhy-day">
              <SaidText said={band.base ? W.PART_NAME[band.id] : W.afterName(pair)} />
            </text>
            <text x={x1} y={end + (up ? -F.day.near : F.day.far + F.day.value)} textAnchor="middle" className="fwhy-num lead">
              {signed(side.total)}
            </text>
          </>
        );
      }}
    </Frame>
  );
}

/** 図と表に共通の列：時間帯・4 つの要素・体感の差。図の棒と同じ所に来る。 */
const COLUMNS: CSSProperties = { gridTemplateColumns: `${FIGURE.feelSteps.cols.name}px repeat(${FACTORS.length}, minmax(0, 1fr)) ${FIGURE.feelSteps.cols.total}px`, columnGap: FIGURE.feelSteps.cols.gap };

/** 図の下の実際の値（比べる元・今日の 2 行）。 */
function Values({ band, pair }: { band: FeelBand; pair: FeelBaseDay | null }) {
  const said = FACTORS.map((f) => ({ f, v: W.valueSaid(f, band.values[f], band.base !== null) }));
  return (
    <>
      {(["before", "after"] as const).map((at) => (
        <div key={at} className="fwhy-row fwhy-value" role="row" style={COLUMNS} data-value={at}>
          <span role="rowheader">
            <SaidText said={at === "before" ? (band.base ? W.baseSaid(band.base, pair) : W.beforeName(pair)) : band.base ? W.PART_NAME[band.id] : W.afterName(pair)} />
          </span>
          {said.map(({ f, v }) => (
            <span key={f} role="cell">
              <SaidText said={v[at]} />
            </span>
          ))}
        </div>
      ))}
    </>
  );
}

function Table({ r, pair, exposure, on, band, onPick }: { r: Reason; pair: FeelBaseDay | null; exposure: Exposure; on: FeelPart; band: FeelBand; onPick: (id: FeelPart) => void }) {
  return (
    <div className="fwhy-table" role="table" aria-label="時間帯ごとの、体感の差の分け方">
      <div className="fwhy-row" role="row" style={COLUMNS}>
        <span role="columnheader" className="fwhy-col" />
        {FACTORS.map((f) => (
          <span key={f} role="columnheader" className="fwhy-col" style={toneOf(f)}>
            <b>
              <ItemIcon id={LOOK[f].icon} />
              <SaidText said={W.FACTOR_NAME[f]} />
            </b>
            <SaidText said={W.valueSaid(f, band.values[f], band.base !== null).unit} />
          </span>
        ))}
      </div>
      <Values band={band} pair={pair} />
      {/* ここから下は実際の値でなく、体感温度の上げ下げ（2026-12-29 外部レビュー ①） */}
      <div className="fwhy-row fwhy-parts" role="row" style={COLUMNS}>
        <span role="columnheader">
          <SaidText said={W.PARTS_HEAD} />
        </span>
        <span role="columnheader">
          <SaidText said={W.TOTAL_HEAD} />
        </span>
      </div>
      {r.bands.map((b) => {
        const name = (
          <>
            <SaidText said={W.PART_NAME[b.id]} />
            <small>
              <SaidText said={W.hoursSaid(b)} />
            </small>
          </>
        );
        if (isGap(b))
          return (
            <div key={b.id} className="fwhy-row" role="row" style={COLUMNS} data-band={b.id}>
              <span role="rowheader" className="fwhy-part none">
                {name}
              </span>
              <span role="cell" className="fwhy-gap">
                <SaidText said={W.GAP_ROW} />
              </span>
            </div>
          );
        const side = b[exposure];
        // 予報が入るか・一部の時刻だけか・日が差さないか（日差しのます）は、別の話なので、当たる物を全部出す（2026-12-29 外部レビュー ③）
        const marks = [b.forecast ? W.FORECAST_MARK : [], b.only === null ? [] : W.onlySaid(b.only)].flat();
        return (
          <div key={b.id} className="fwhy-row" role="row" style={COLUMNS} data-band={b.id} data-on={b.id === on || undefined}>
            <span role="rowheader">
              <Button kind="quiet" size="sm" className="fwhy-part" aria-pressed={b.id === on} onClick={() => onPick(b.id)}>
                {name}
              </Button>
            </span>
            {FACTORS.map((f) => {
              const heat = heatOf(side.parts[f]);
              return (
                <span key={f} role="cell" className="fwhy-cell" data-way={heat.way ?? undefined} data-lead={side.lead === f || undefined} style={{ "--heat": heat.share } as CSSProperties}>
                  {signed(side.parts[f])}
                  {/* 日差しの話なので、日差しのますに。体感の差の下に積むと、印の重なる日に行が高くなり、札が 1 画面に収まらない */}
                  {f === "sun" && exposure === "sun" && b.noBeam && (
                    <small>
                      <SaidText said={W.NO_BEAM_MARK} />
                    </small>
                  )}
                </span>
              );
            })}
            <b role="cell" className="fwhy-total">
              {signed(side.total)}
              {marks.map((m, i) => (
                <small key={i}>
                  <SaidText said={m} />
                </small>
              ))}
            </b>
          </div>
        );
      })}
    </div>
  );
}
