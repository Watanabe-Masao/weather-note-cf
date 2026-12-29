// 体感が変わったわけの札（12/28 渡辺さん「むしろこの固定部分で」「これも欲しい」）：「今日」のページの湿度の札の下、全幅。
// 上から、一言 → 選んだ時間帯の段の図（昨日の高さから、日差し・風・気温・湿度の順に上がり下がりして今日の高さに着く）→ 昨日・今日の実際の値 → 時間帯 × 要素の表（押すと、上がその時間帯に替わる）。
// 比べるのは昨日の同じ時間か、1 つ前の時間（2026-12-29、切り替え。朝の 1 つ前は昨日の夜）。ページの比べる日ではない。計算と「言えるか」は shared/claims/feelReason.ts、文は shared/words/feelReason.ts。ここは描くだけ。
import { type CSSProperties, useEffect, useState } from "react";
import { addDays } from "../../../shared/dates";
import { type Exposure, type Factor, FACTORS, type FeelBand, feelReasonOf, type FeelSide, edgesOf, feelStepsOf, heatOf, isGap, stepsOf } from "../../../shared/claims/feelReason";
import * as W from "../../../shared/words/feelReason";
import type { PartId } from "../../../shared/dayParts";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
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
import "./feelReason.css";

/** 日ごとの観測所のうち、風の高さと式を確かめた所（高知だけ、12/28 渡辺さん）。 */
const STATION = "47893";
type Basis = keyof typeof W.BASIS_NAME;
const OWNER = "feel-reason";
const LOOK: Readonly<Record<Factor, { icon: string; color: keyof typeof DATA }>> = {
  sun: { icon: "radiation", color: "radiation" },
  wind: { icon: "wind", color: "wind" },
  temp: { icon: "temp", color: "temp" },
  humidity: { icon: "humidity", color: "humidity" },
};
const signed = (v: number) => signedDiffText(signedDiff(v, 0, 1));
const toneOf = (f: Factor) => ({ "--fwhy-tone": DATA[LOOK[f].color] }) as CSSProperties;

export function FeelReason({ store, station, today }: { store: WeatherStore; station: string; today: string }) {
  const yesterday = addDays(today, -1);
  const here = station === STATION;
  useEffect(() => {
    if (!here) return;
    store.wantHours(station, [yesterday, today], Priority.Behind, OWNER);
    return () => store.wantHours(station, [], Priority.Behind, OWNER);
  }, [store, station, yesterday, today, here]);
  const [picked, setPicked] = useState<{ exposure?: Exposure; band?: PartId; basis?: Basis }>({});
  if (!here) return null;
  const [before, after] = [store.getHours(station, yesterday), store.getHours(station, today)];
  const loading = before.state === "empty" || after.state === "empty";
  const basis = picked.basis ?? "yesterday";
  const rows = before.state === "ready" && after.state === "ready" ? ([station, today, before.rows, after.rows] as const) : null;
  // 選んだ比べ方で比べられなければ、もう片方の比べに替えずに、比べられないと言う（2026-12-29 外部レビュー ②）
  const r = rows && (basis === "previous" ? feelStepsOf : feelReasonOf)(...rows);
  const label = <SaidText said={W.FEEL_REASON_HEAD} />;
  const bases = (from?: PartId) => (
    <Segmented
      label="どの時間と比べるか"
      value={basis}
      // 開いていた時間帯のまま、比べる元だけを替える
      onChange={(to) => setPicked((p) => ({ ...p, basis: to, band: p.band ?? from }))}
      options={(["yesterday", "previous"] as const).map((id) => ({ id, label: <SaidText said={W.BASIS_NAME[id]} /> }))}
    />
  );
  if (!r) return <FactCard wide tone={DATA.hot} label={label} answer={null} figure={rows ? bases() : <span className={loading ? "tb-feel-wait" : "tb-wait"} />} basis={<SaidText said={loading ? W.FEEL_REASON_WAIT : W.FEEL_REASON_NONE} />} />;
  const exposure = picked.exposure ?? "sun";
  const at = (id: PartId | undefined) => r.bands.find((b): b is FeelBand => b.id === id && !isGap(b));
  const head = r.head[exposure];
  const band = at(picked.band) ?? at(head.band)!;
  const side = band[exposure];
  // 時間帯を押したら、その時間帯だけの一言。はじめは、2 つの側の対比があればそれを言う。
  const contrast = at(picked.band) ? null : head.contrast;
  const [lead, main] = contrast ? W.contrastSaid(contrast, band.id, exposure === "shade") : band.base ? W.stepSaid(side.say, band.base, exposure === "shade") : W.feelSaid(side.say, exposure === "shade");
  const span = contrast?.kind === "parts" ? W.spansSaid(at("morning")!, at("noon")!) : W.spanSaid(band, exposure);
  return (
    <FactCard
      wide
      tone={DATA.hot}
      label={label}
      tag={<Segmented label="日なたか日かげか" value={exposure} onChange={(e) => setPicked({ ...picked, exposure: e })} options={(["sun", "shade"] as const).map((id) => ({ id, label: <SaidText said={W.EXPOSURE_NAME[id]} /> }))} />}
      answer={
        <span className="fwhy-say">
          {contrast ? (
            // 「日なたは」だけの行を作らないよう、対比は 1 続きで折る
            <span>
              <SaidText said={lead} />
              <SaidText said={main} />
            </span>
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
          {/* 今日一日の話なので、時間帯を押している間は出さない */}
          {!at(picked.band) && basis === "yesterday" && <DryLine store={store} station={station} today={today} />}
        </span>
      }
      figure={
        <div className="fwhy-reason">
          {bases(band.id)}
          <p className="fwhy-span">
            <SaidText said={span} />
          </p>
          <Steps band={band} side={side} reach={Math.max(FIGURE.feelSteps.least, r.reach)} />
          <Table r={r} exposure={exposure} on={band.id} band={band} onPick={(id) => setPicked({ ...picked, exposure, band: id })} />
        </div>
      }
      basis={
        <span className="fwhy-keys">
          <span>
            <i data-way="warmer" />
            <SaidText said={W.RAISE_KEY} />
          </span>
          <span>
            <i data-way="colder" />
            <SaidText said={W.LOWER_KEY} />
          </span>
          <span>
            <i data-lead />
            <SaidText said={W.LEAD_KEY} />
          </span>
          <span className="fwhy-note">
            {band.base && <SaidText said={W.PREVIOUS_NOTE} />}
            <SaidText said={W.FEEL_REASON_NOTE} />
          </span>
        </span>
      }
    />
  );
}

/** 段の図。左の輪が比べる元（昨日か 1 つ前の時間）、右の点が今日。 */
function Steps({ band, side, reach }: { band: FeelBand; side: FeelSide; reach: number }) {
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
    <Frame size="l" kind="feel-steps" height={F.room.start + F.plot + F.room.end} left={0} label="比べる元から今日への体感の変わり方">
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
              const [cx, cy] = [x(i), top + h / 2];
              const tip = rise ? -F.arrow / 2 : F.arrow / 2;
              return (
                <g key={s.factor} data-step={s.factor} style={toneOf(s.factor)}>
                  <rect x={cx - bar / 2} y={top} width={bar} height={h} rx={Math.min(F.radius, h / 2)} className="fwhy-bar" />
                  {h > F.arrowFrom && <path d={`M${cx - F.arrow} ${cy - tip}L${cx} ${cy + tip}L${cx + F.arrow} ${cy - tip}`} className="fwhy-arrow" />}
                  <text x={cx} y={rise ? top - F.num.above : top + h + (main ? F.num.lead : F.num.below)} textAnchor="middle" className={tight ? "fwhy-num tight" : main ? "fwhy-num lead" : "fwhy-num"}>
                    {signed(side.parts[s.factor])}
                  </text>
                </g>
              );
            })}
            <circle cx={x0} cy={y(0)} r={F.before} className="fwhy-before" />
            <text x={band.base?.yesterday ? 0 : x0} y={y(0) + (up ? F.day.far : -F.day.near)} textAnchor={band.base?.yesterday ? "start" : "middle"} className="fwhy-day">
              <SaidText said={band.base ? W.baseSaid(band.base) : W.BEFORE} />
            </text>
            <line x1={x1} x2={x1} y1={y(0)} y2={end} className="fwhy-after-line" />
            <circle cx={x1} cy={end} r={F.after} className="fwhy-after" />
            <text x={x1} y={end + (up ? -F.day.near - F.day.value : F.day.far)} textAnchor="middle" className="fwhy-day">
              <SaidText said={band.base ? W.PART_NAME[band.id] : W.AFTER} />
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
function Values({ band }: { band: FeelBand }) {
  const said = FACTORS.map((f) => ({ f, v: W.valueSaid(f, band.values[f], band.base !== null) }));
  return (
    <>
      {(["before", "after"] as const).map((at) => (
        <div key={at} className="fwhy-row fwhy-value" role="row" style={COLUMNS} data-value={at}>
          <span role="rowheader">
            <SaidText said={at === "before" ? (band.base ? W.baseSaid(band.base) : W.BEFORE) : band.base ? W.PART_NAME[band.id] : W.AFTER} />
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

function Table({ r, exposure, on, band, onPick }: { r: NonNullable<ReturnType<typeof feelReasonOf>>; exposure: Exposure; on: PartId; band: FeelBand; onPick: (id: PartId) => void }) {
  return (
    <div className="fwhy-table" role="table" aria-label="時間帯ごとの、体感の差の分け方">
      <div className="fwhy-row" role="row" style={COLUMNS}>
        <span role="columnheader" className="fwhy-col" />
        {FACTORS.map((f) => (
          <span key={f} role="columnheader" className="fwhy-col" style={toneOf(f)}>
            <ItemIcon id={LOOK[f].icon} />
            <b>
              <SaidText said={W.FACTOR_NAME[f]} />
            </b>
            <SaidText said={W.valueSaid(f, band.values[f], band.base !== null).unit} />
          </span>
        ))}
      </div>
      <Values band={band} />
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
        // 予報が入るか・一部の時刻だけか・日が差さないかは、別の話なので、当たる物を全部出す（2026-12-29 外部レビュー ③）
        const marks = [b.forecast ? W.FORECAST_MARK : [], b.only === null ? [] : W.onlySaid(b.only), exposure === "sun" && b.noBeam ? W.NO_BEAM_MARK : []].flat();
        return (
          <div key={b.id} className="fwhy-row" role="row" style={COLUMNS} data-band={b.id}>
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
