// β: 計算の根拠. A research feature shows how each number was obtained: the formula, the inputs it
// used (with their sources) and the arithmetic, for the target and the comparison day. Nothing here
// is computed differently from the summary; it reads the same functions and lays them open.

import { PreferenceDay } from "./PreferenceDay";
import { hasLent } from "./lent";
import { useContext, useMemo, useState } from "react";
import { clockOf, dayParts } from "../../shared/dayParts";
import { hoursOf } from "../../shared/timeBands";
import { sunshineRadiation } from "../../shared/mrt";
import { DAYTIME_BANDS, daytimeFeel, feelOf, type FeelSettings, FORECAST_WIND_HEIGHT, PERSON_HEIGHT, radiationOf, windAtPerson } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";
import { formatNumber, roundJma } from "../../shared/numbers";
import type { WeatherStore } from "../data/store";
import { dateLabel, monthDay, showAs } from "../design/format";
import { RADIUS } from "../design/tokens";
import { FeelContext } from "../ui/FeelBar";
import { Segmented } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { halfLifeDays, HISTORY_DAYS, historyDays, MIN_COVERAGE, updateRate } from "./adaptation";
import { beyondComfort, comfortRange, centreUnknown, LEARNING_RULES, TIME_BANDS, confoundedPairs, weightsAt, DRIVERS, type DriverKey, ensembleState, interval, type ModelSpec, paramNames, stateOf } from "./comfort";
import { useCentreVisible, useReports } from "./useReports";
import { answerHabits, CHECKED, checksOf, MIN_FOR_GROUP, MIN_FOR_SLOPE, PERIOD, priorSensitivity, stackingWeights, weakSpots } from "./engine/checks";
import { momentUnder } from "./AfterAnswer";
import { ensembleFromReports, probabilities as probsOf } from "./comfort";
import { observationsOf } from "./engine/observations";
import { PRIOR } from "./engine/model";
import { feelOn } from "../feelSeason";
import { levelOf as levelOfFeel, type Level } from "../../shared/feel";
import { levelName as stepName } from "../ui/FeelBar";
import { COMMON_MIN_COVERAGE, compareStored, type LearnState } from "./engine/compareAll";

const LEARN_SHORT: Record<LearnState, string> = { learned: "学習済み", few: "少ない", priorOnly: "事前のまま", unknown: "記録なし" };
import { BetaContext } from "./settings";

/**
 * 係数の表示（12/7 渡辺さん：モデルの係数も、画面に出すときは正本の関数で整える。桁は量ごとに今のまま）。
 * 符号は、符号つきの値を先に丸めてから付ける（絶対値を先に丸めると、−0.35 が −0.3 でなく −0.4 になる）。推定・計算・保存には元の値を使う。
 */
const coefSigned = (v: number, digits: number): string => {
  const r = roundJma(v, digits);
  return `${r >= 0 ? "+" : ""}${formatNumber(r, digits)}`;
};

/** 学習のモデルの評価の値（無ければ「—」）。桁は量と用途の名前（src/design/format.ts の SHOW_DIGITS）。 */
const opt = (what: Parameters<typeof showAs>[0], v: number | null | undefined) => (v == null ? "—" : showAs(what, v));
/** 正なら「+」を付ける。丸めた表示の値で決める（0.04 を「+0.0」にしない）。 */
const plusIf = (shown: string) => (Number(shown) > 0 ? `+${shown}` : shown);
import { baselineStateOf, driversOfDay } from "./useBaseline";

interface Props {
  store: WeatherStore | null;
  station: string;
  target: string;
  other: string | null;
  onClose: () => void;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const f1 = (v: number | null | undefined) => (v == null ? "—" : formatNumber(v, 1));
/** 表示の差（小数1桁）。有限でない数は null（「—」）にする（roundJma は投げるので）。 */
const r1 = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : roundJma(v, 1));
const signed = (v: number | null) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : "±"}${formatNumber(Math.abs(v), 1)}`);
const mean = (vs: (number | null)[]) => {
  const xs = vs.filter((v): v is number => v != null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
};

/** How each past day entered the baseline. */
function BaselineBasis({ store, station, date, alpha }: { store: WeatherStore | null; station: string; date: string; alpha: number }) {
  const st = baselineStateOf(store, station, date, alpha);
  const days = historyDays(date).map((d, k) => {
    const day = store?.getDay(station, d);
    const row = day?.row ?? null;
    const w = (1 - alpha) * alpha ** k;
    return { d, k: k + 1, mean: num(row?.temp), w, source: !row ? (day?.state === "empty" ? "取得中" : "欠け") : row.type === "forecast" ? "予報" : day?.kind === "fixed" ? "確定" : "暫定" };
  });
  const total = days.reduce((s, x) => s + x.w, 0);
  const have = days.filter((x) => x.mean != null).reduce((s, x) => s + x.w, 0);
  const shown = days.slice(0, 14);
  const rest = days.slice(14);
  const restWeight = rest.reduce((s, x) => s + x.w, 0) / total;
  const restMean = mean(rest.map((x) => x.mean));
  const maxW = days[0].w / total;
  return (
    <section className="basis-sec" aria-labelledby="basis-base">
      <h4 id="basis-base">
        最近の基準 <b>{st.state === "ready" ? `${f1(st.baseline.value)}℃` : st.state === "loading" ? "読み込み中" : "履歴不足"}</b>
      </h4>
      <p className="basis-formula">
        A = Σ w<sub>k</sub>·T<sub>k</sub> ÷ Σ w<sub>k</sub>　w<sub>k</sub> = (1−α)·α<sup>k−1</sup>
      </p>
      <p className="basis-note">
        T<sub>k</sub> は k 日前の日平均気温。α = {showAs("学習のα", alpha)}（半減期 {halfLifeDays(alpha)}日・前日の重み {updateRate(alpha)}）。過去{HISTORY_DAYS}日を見て、データのある日の重みで割り直します（欠けた日を推測で埋めない）。前日があり、重みの{Math.round(MIN_COVERAGE * 100)}%以上がそろったときだけ計算します。根拠：EN 16798-1 の屋外気温の移動平均（θrm）。
      </p>
      <p className="basis-note">
        そろっている重み：<b>{Math.round((have / total) * 100)}%</b>
        {st.state === "ready" && st.baseline.forecastMixed && <span className="beta-fc inline">予報を含む</span>}
      </p>
      <div className="basis-scroll">
<table className="basis-table">
        <thead>
          <tr>
            <th>日</th>
            <th>日平均</th>
            <th>重み</th>
            <th>出どころ</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((x) => (
            <tr key={x.d} className={x.mean == null ? "missing" : undefined}>
              <td>
                {monthDay(x.d)} <small>{x.k}日前</small>
              </td>
              <td className="num">{f1(x.mean)}</td>
              <td className="num">
                <span className="basis-bar" style={{ width: `${((x.w / total) / maxW) * 100}%` }} />
                {((x.w / total) * 100).toFixed(1)}%
              </td>
              <td>{x.source}</td>
            </tr>
          ))}
          <tr className="rest">
            <td>
              15〜{HISTORY_DAYS}日前 <small>{rest.filter((x) => x.mean != null).length}/{rest.length}日</small>
            </td>
            <td className="num">{f1(restMean)}</td>
            <td className="num">{(restWeight * 100).toFixed(1)}%</td>
            <td>平均</td>
          </tr>
        </tbody>
      </table>
</div>
    </section>
  );
}

/** One daytime band: inputs, and the 肌感（日なた／日かげ） they give. */
function bandBasis(rows: WeatherRow[], hours: readonly number[], feel: FeelSettings, station: string) {
  const hs = rows.filter((r) => hours.includes(r.n));
  const forecast = hs.some((r) => r.type === "forecast");
  const values = (k: string) => hs.map((r) => num(r[k]));
  const height = forecast ? FORECAST_WIND_HEIGHT : feel.stationHeight;
  const wind = mean(values("wind"));
  return {
    temp: mean(values("temp")),
    humidity: mean(values("humidity")),
    wind,
    windPerson: wind == null ? null : windAtPerson(wind, height, feel.alpha),
    height,
    solar: mean(hs.map((r) => radiationOf(r))),
    // 観測の時間に予報から借りた日射が入っている（DS-01：借りた値だと分かる印を出す。帯の地図の「実績＊」と同じ）。
    solarLent: hasLent(hs, "solar"),
    shade: mean(hs.map((r) => feelOf(r.temp, r.humidity, r.wind, r.type === "forecast", { ...feel, sun: false }, sunshineRadiation(r, station)))),
    sun: mean(hs.map((r) => feelOf(r.temp, r.humidity, r.wind, r.type === "forecast", { ...feel, sun: true }, sunshineRadiation(r, station)))),
    forecast,
  };
}

function DayBasis({ store, station, date, alpha, feel }: { store: WeatherStore | null; station: string; date: string; alpha: number; feel: FeelSettings }) {
  const st = baselineStateOf(store, station, date, alpha);
  const base = st.state === "ready" ? st.baseline.value : null;
  const day = store?.getDay(station, date);
  const row = day?.row ?? null;
  const rows = store?.getHours(station, date).rows ?? [];
  // The parts by the sun (shared/dayParts.ts): which hours each holds depends on the day.
  const parts = dayParts(date, station);
  const bands = DAYTIME_BANDS.map((id) => {
    const w = parts.find((x) => x.id === id)!;
    return { label: w.label, window: w, ...bandBasis(rows, hoursOf(w), feel, station) };
  });
  const span = `${clockOf(bands[0].window.from)}〜${clockOf(bands.at(-1)!.window.to)}`;
  // The totals come from the very functions the summary uses, so the two always agree.
  const sunMean = daytimeFeel(rows, { ...feel, sun: true }, station);
  const shadeMean = daytimeFeel(rows, { ...feel, sun: false }, station);
  const minus = (v: number | null) => (v == null || base == null ? null : r1(v - base));
  const dayMean = num(row?.temp);
  return (
    <>
      <BaselineBasis store={store} station={station} date={date} alpha={alpha} />

      <section className="basis-sec" aria-labelledby="basis-air">
        <h4 id="basis-air">
          気温の差 <b>{signed(minus(dayMean))}℃</b>
        </h4>
        <p className="basis-formula">
          その日の平均気温 {f1(dayMean)} − 最近の基準 {f1(base)} = {signed(minus(dayMean))}
        </p>
        <p className="basis-note">
          平均気温の出どころ：{!row ? "なし" : row.type === "forecast" ? "予報（Open-Meteo）" : day?.kind === "fixed" ? "気象庁（確定）" : "気象庁（暫定）"}
        </p>
      </section>

      <section className="basis-sec" aria-labelledby="basis-feel">
        <h4 id="basis-feel">
          日なた・日かげの差 <b>{signed(minus(sunMean))} ／ {signed(minus(shadeMean))}</b>
        </h4>
        <p className="basis-note">
          日中（昼前・昼過ぎ・夕方。この日は {span}。太陽の高さで区切ります）の肌感（日なた・日かげ）の平均から基準を引きます。3つの時間帯がそろわないときは出しません。
        </p>
        <div className="basis-scroll">
<table className="basis-table">
          <thead>
            <tr>
              <th>時間帯</th>
              <th>気温</th>
              <th>湿度</th>
              <th>風→人</th>
              <th>日射</th>
              <th>日なた</th>
              <th>日かげ</th>
            </tr>
          </thead>
          <tbody>
            {bands.map((b) => (
              <tr key={b.label}>
                <td>
                  {b.label} <small>{clockOf(b.window.from)}–{clockOf(b.window.to)}{b.forecast ? "・予報" : ""}</small>
                </td>
                <td className="num">{f1(b.temp)}</td>
                <td className="num">{b.humidity == null ? "—" : formatNumber(b.humidity, 0)}</td>
                <td className="num">
                  {f1(b.wind)}→{f1(b.windPerson)}
                </td>
                <td className="num">{b.solar == null ? "—" : `${formatNumber(b.solar, 0)}${b.solarLent ? "＊" : ""}`}</td>
                <td className="num">{f1(b.sun)}</td>
                <td className="num">{f1(b.shade)}</td>
              </tr>
            ))}
            <tr className="rest">
              <td>平均</td>
              <td colSpan={4} />
              <td className="num">{f1(sunMean)}</td>
              <td className="num">{f1(shadeMean)}</td>
            </tr>
            <tr className="rest">
              <td>平均 − 基準</td>
              <td colSpan={4} />
              <td className="num">{signed(minus(sunMean))}</td>
              <td className="num">{signed(minus(shadeMean))}</td>
            </tr>
          </tbody>
        </table>
        {bands.some((b) => b.solarLent && b.solar != null) && <p className="muted">＊日射は予報の値で補った値。</p>}
</div>
        <ul className="basis-list">
          <li>
            <b>肌感（日なた）</b>：肌感（日かげ） ＋ 0.7 × {feel.absorb} × 日射(W/m²) ÷ (10m の風 + 10)（オーストラリア気象局の体感温度の日射項。{feel.absorb} は設定の「日差しの強さ」）
          </li>
          <li>
            <b>肌感（日かげ）</b>：改良 Missenard 式 37 − (37 − T) ÷ (0.68 − 0.0014H + 1/A) − 0.29T(1 − H/100)、A = 1.76 + 1.4v<sup>0.75</sup>（T 気温℃、H 湿度%、v 人の高さの風 m/s）
          </li>
          <li>
            <b>人の高さの風</b>：v = 観測の風 × ({PERSON_HEIGHT} ÷ 観測の高さ)<sup>{feel.alpha}</sup>（観測の高さ：実測は設定の {feel.stationHeight}m、予報は10m。指数は設定の「周りの様子」）
          </li>
        </ul>
      </section>
    </>
  );
}

/** One parameter, for people: what it is, and how to show its value (levels on their own scale). */
function describeParam(name: string): { what: string; show: (v: number) => string; effect: boolean } {
  const [kind, key] = name.includes(":") ? name.split(":") : [name, ""];
  const d = key ? DRIVERS[key as DriverKey] : null;
  switch (kind) {
    case "m0":
      return { what: "中心（どの要因の効きも0のとき）", show: (v) => formatNumber(v, 1), effect: false };
    case "l0":
      return { what: "範囲の半分の幅（要因の効きが0のとき）", show: (v) => formatNumber(Math.exp(v), 1), effect: false };
    case "q0":
      return { what: "範囲の外の1段階の幅", show: (v) => formatNumber(Math.exp(v), 1), effect: false };
    case "r0":
      return { what: "境目のぼやけ", show: (v) => formatNumber(Math.exp(v), 2), effect: false };
    case "wS":
      return { what: "風が強いときのその場の肌感のずれ", show: (v) => formatNumber(v, 1), effect: true };
    case "wN":
      return { what: "風がないときのその場の肌感のずれ", show: (v) => formatNumber(v, 1), effect: true };
    case "中心":
      return { what: `${d!.label}（${d!.unit}ごとの中心の動き）`, show: (v) => coefSigned(v, 2), effect: true };
    case "範囲":
      return { what: `${d!.label}（${d!.unit}ごとの範囲の幅の倍率）`, show: (v) => `×${formatNumber(Math.exp(v), 2)}`, effect: true };
    default:
      return { what: `${d!.label}（${d!.unit}ごとのその場の肌感の上がり）`, show: (v) => coefSigned(v, 1), effect: true };
  }
}

const driversText = (m: ModelSpec) =>
  [
    m.mu.length ? `中心：${m.mu.map((k) => DRIVERS[k].label).join("・")}` : "",
    m.h.length ? `範囲：${m.h.map((k) => DRIVERS[k].label).join("・")}` : "",
    m.e?.length ? `その場：${m.e.map((k) => DRIVERS[k].label).join("・")}` : "",
  ]
    .filter(Boolean)
    .join("／") || "動かない（比較の基準）";

/** The models side by side, then one model's parameters (prior → now, 95% interval). */
function ComfortBasis() {
  const beta = useContext(BetaContext);
  const { ens, record: r, records } = beta;
  const best = ens.weights.indexOf(Math.max(...ens.weights));
  const [chosen, setChosen] = useState<number>(best);
  const fit = ens.fits[chosen] ?? ens.fits[best];
  const names = paramNames(fit.model);
  return (
    <>
      <section className="basis-sec" aria-labelledby="basis-models">
        <h4 id="basis-models">
          モデルの比較 <b>記録 {ens.n}件{beta.fitting ? "・計算中" : ""}</b>
        </h4>
        <p className="basis-formula">
          中心 μ = m0 + Σ 係数 × 中心の要因
          <br />
          範囲の半分 h = e^(l0 + Σ 係数 × 範囲の要因)
          <br />
          境目 = μ ± h, μ ± (h + g), μ ± (h + 2g)
          <br />
          P(答え ≤ k) = σ((境目 − (E′ − μ)) ÷ s)
          <br />
          E′ = E + Σ 係数 × その場の要因 + 風のずれ
        </p>
        <p className="basis-note">
          要因の組み合わせが違うモデルを並べて当てはめ、比べます。重みは「証拠の強さ」（周辺尤度のラプラス近似）から出し、要因が多いほど不利になるので、当てはめすぎたモデルは得をしません。画面の予測は重みで混ぜたものです。成績は、送信のたびに各モデルが出していた予測と答えの比較です。
        </p>
        <div className="basis-scroll">
          <table className="basis-table">
            <thead>
              <tr>
                <th>モデル</th>
                <th>重み</th>
                <th>学習</th>
                <th>成績</th>
              </tr>
            </thead>
            <tbody>
              {ens.fits.map((f, i) => {
                const rec = records[f.model.id];
                return (
                  <tr key={f.model.id} className={i === best ? "best" : undefined} onClick={() => setChosen(i)} style={{ cursor: "pointer" }}>
                    <td className="wrap">
                      {f.model.id} {f.model.name}
                      <small>
                        <br />
                        {driversText(f.model)}
                      </small>
                    </td>
                    <td className="num">{Math.round(ens.weights[i] * 100)}%</td>
                    {/* Records the model could learn from: a model missing an input in every record stays at its prior (#117). */}
                    <td className={`num${f.n === 0 && ens.n > 0 ? " warn" : ""}`}>{f.n === 0 && ens.n > 0 ? "0件（事前のまま）" : `${f.n}件`}</td>
                    <td className="num">{rec && rec.n ? `RPS ${opt("RPS", rec.rps)}・損失 ${opt("対数損失", rec.logLoss)}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="basis-note">
          M6（暦の季節）は確認用です。気温の履歴のモデル（M4 など）より強い証拠を得たら、春と秋の違いは気温の履歴だけでは説明しきれない（服装や日の長さなど）ことになります。
          {ens.n < beta.minForAlpha ? ` α は記録が${beta.minForAlpha}件たまってから選びます（今は標準の0.8）。` : ` α（${showAs("学習のα", ens.alpha)}・半減期 ${halfLifeDays(ens.alpha)}日）は記録の当てはまりで選んでいます。`}
        </p>
        <p className="basis-note">
          混ぜた予測の成績（送信した時点の予測だけ。後から学習し直した値ではありません）：
          {r.n === 0
            ? "まだ記録がありません。"
            : `${r.n}件、RPS ${opt("RPS", r.rps)}（基準＝それまでの答えの割合 ${opt("RPS", r.refRps)}、改善 ${r.skill != null ? Math.round(r.skill * 100) : "—"}%）、対数損失 ${opt("対数損失", r.logLoss)}（当てずっぽうは 1.95）、当たり ${Math.round((r.hit ?? 0) * 100)}%、偏り ${plusIf(opt("段階のずれ", r.bias))}、平均のずれ ${opt("段階のずれ", r.mae)}段階（直近10件 ${opt("段階のずれ", r.recentMae)}）。`}
          {r.drifting ? ` 直近10件の平均のずれが ${opt("段階のずれ", r.recentBias)}段で、感じ方が変わった可能性があります。` : ""}
        </p>
        {r.n > 0 && (
          <>
            <h5>較正（寒い側・暑くも寒くもない・暑い側）</h5>
            <p className="basis-note">予測した確率ごとに、実際にそうなった割合。2つが近いほど、確率が正直です（70%と言ったことが約70%起きる）。</p>
            <div className="basis-scroll">
              <table className="basis-table">
                <thead>
                  <tr>
                    <th>予測の確率</th>
                    <th>数</th>
                    <th>予測の平均</th>
                    <th>実際の割合</th>
                  </tr>
                </thead>
                <tbody>
                  {r.calibration.map((b) => (
                    <tr key={b.lo}>
                      <td>
                        {Math.round(b.lo * 100)}〜{Math.round(b.hi * 100)}%
                      </td>
                      <td className="num">{b.n}</td>
                      <td className="num">{b.predicted == null ? "—" : `${Math.round(b.predicted * 100)}%`}</td>
                      <td className="num">{b.observed == null ? "—" : `${Math.round(b.observed * 100)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h5>時系列（10件ごと）</h5>
            <p className="basis-note">学習が進むにつれて RPS が下がり、基準との差が開いていけば、学習が予測を良くしています。</p>
            <div className="basis-scroll">
              <table className="basis-table">
                <thead>
                  <tr>
                    <th>期間</th>
                    <th>件数</th>
                    <th>RPS</th>
                    <th>基準</th>
                  </tr>
                </thead>
                <tbody>
                  {r.series.map((x) => (
                    <tr key={x.from}>
                      <td>
                        {x.from.slice(5, 10).replace("-", "/")}〜{x.to.slice(5, 10).replace("-", "/")}
                      </td>
                      <td className="num">{x.n}</td>
                      <td className="num">{showAs("RPS", x.rps)}</td>
                      <td className="num">{showAs("RPS", x.refRps)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="basis-sec" aria-labelledby="basis-params">
        <h4 id="basis-params">
          {fit.model.id} {fit.model.name}の中身 <b>重み {Math.round(ens.weights[ens.fits.indexOf(fit)] * 100)}%</b>
        </h4>
        <p className="basis-note">上の表の行を押すと、そのモデルの中身に切り替わります。初めの値は β の出発点（事前分布、従来版の段の設定とは無関係）、今の値は記録からの推定です。「記録 %」はその値を記録がどれだけ決めたか（1 −（今の幅 ÷ 初めの幅）²。分けられない組では、組としての決まり方は個々より良い）。</p>
        {(() => {
          // Effects the reports cannot tell apart (MATH-07): their estimates move together.
          const pairs = confoundedPairs(fit);
          if (!pairs.length) return null;
          const word = (p: string) => describeParam(p).what;
          return (
            <p className="basis-note warn">
              分けられない組（記録では一緒に動くため、片方ずつの効き方は分かりません）：
              {pairs.map(([a, b, r]) => `${word(a)} と ${word(b)}（相関 ${r}）`).join("、")}。合わせた効き方は分かっています。
            </p>
          );
        })()}
        <div className="basis-scroll">
          <table className="basis-table">
            <thead>
              <tr>
                <th>要素</th>
                <th>初め</th>
                <th>今</th>
                <th>95%区間</th>
              </tr>
            </thead>
            <tbody>
              {names.map((name, i) => {
                const d = describeParam(name);
                const [lo, hi] = interval(fit, (t) => t[i]);
                const spans = d.effect && lo < 0 && hi > 0;
                return (
                  <tr key={name} className={d.effect && !spans ? "best" : undefined}>
                    <td className="wrap">
                      {d.what}
                      {d.effect && <small>{spans ? "　まだ分からない" : "　効いている"}</small>}
                    </td>
                    <td className="num">{d.show(fit.prior.mean[i])}</td>
                    <td className="num">
                      {d.show(fit.theta[i])}
                      {(() => {
                        // How much of the value the records decided: 1 − (posterior sd / prior sd)².
                        const sd0 = fit.prior.sd[i];
                        if (!(sd0 > 0) || !fit.cov) return null;
                        const share = Math.max(0, 1 - ((hi - lo) / 3.92 / sd0) ** 2);
                        return (
                          <small>
                            <br />
                            記録 {Math.round(share * 100)}%
                          </small>
                        );
                      })()}
                    </td>
                    <td className="num">
                      {d.show(lo)}〜{d.show(hi)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** How the person's reports cover the day (#62 B): a centre learned in one band only mixes in
 *  that band's clothes and activity. */
function BandCoverage() {
  const beta = useContext(BetaContext);
  const b = beta.learning.bands;
  if (!b) return null;
  return (
    <p className="basis-note">
      記録の時間帯：{TIME_BANDS.map((t) => `${t.label} ${b[t.id]}件分`).join("・")}（学習に使う記録。{LEARNING_RULES.minPerBand}件分以上の時間帯が{LEARNING_RULES.minBands}つ以上で、検証の段階に進みます）
    </p>
  );
}

/** The day's centre and range (weighted over the models), and where 日なた／日かげ sit. */
function ComfortDay({ store, station, date, feel }: { store: WeatherStore | null; station: string; date: string; feel: FeelSettings }) {
  const beta = useContext(BetaContext);
  const visible = useCentreVisible()(date);
  const rows = store?.getHours(station, date).rows ?? [];
  const row = store?.getDay(station, date).row;
  const hNow = num(row?.humidity);
  const sun = daytimeFeel(rows, { ...feel, sun: true }, station);
  const shade = daytimeFeel(rows, { ...feel, sun: false }, station);
  const x = driversOfDay(store, station, date, beta.alpha, sun ?? shade, hNow, { at: Date.parse(`${date}T12:00:00+09:00`) });
  if (!visible || centreUnknown(beta.learning.state)) {
    return (
      <section className="basis-sec">
        <h4>この日の肌感の中心とちょうどよい範囲</h4>
        <p className="set-help">
          {!visible
            ? "今日の暑くも寒くもない肌感は、今日の感じ方を記録した後に表示します（先に見ると、答えがその数字に引っ張られるため）。"
            : `暑くも寒くもない肌感は、記録からまだ特定できません（${beta.learning.missing.join("、")}）。`}
        </p>
        {visible ? <BandCoverage /> : null}
      </section>
    );
  }
  if (!x) {
    return (
      <section className="basis-sec">
        <h4>この日の肌感の中心とちょうどよい範囲</h4>
        <p className="basis-note">最近の基準が出せないか、日中の時間別データがないため、出せません。</p>
      </section>
    );
  }
  const st = ensembleState(beta.ens, x);
  const wx = weightsAt(beta.ens, x); // models with an input missing on this day take no part
  const best = beta.ens.fits[wx.indexOf(Math.max(...wx))];
  const [muLo, muHi] = interval(best, (t) => stateOf(best.model, t, x).mu);
  const [hLo, hHi] = interval(best, (t) => Math.log(stateOf(best.model, t, x).h)).map(Math.exp);
  const place = (e: number | null) =>
    e == null ? "—" : `${signed(r1(e - st.mu))}（${beyondComfort(st, e) === 0 ? "ちょうどよい範囲の中" : `ちょうどよい範囲の外 ${signed(r1(beyondComfort(st, e)))}`}）`;
  return (
    <section className="basis-sec" aria-labelledby="basis-cday">
      <h4 id="basis-cday">
        この日の肌感の中心とちょうどよい範囲 <b>{f1(st.mu)}（{f1(comfortRange(st)[0])}〜{f1(comfortRange(st)[1])}）</b>
      </h4>
      <ul className="basis-list">
        <li>
          入力：最近の基準 {f1(x.a)}℃、前日の変化 {signed(r1(x.dT1))}℃、季節の向き {signed(r1(x.trend))}℃/週、1週間の湿度 {x.h7 == null ? "—" : formatNumber(x.h7, 0)}%、前日の湿度 {x.h1 == null ? "—" : formatNumber(x.h1, 0)}%、1週間の気温の振れ {f1(x.v7)}℃、前日の日照 {f1(x.sun1)}時間、前日の雨 {f1(x.rain1)}mm、前夜の冷え込み（前日の最低 − 基準） {signed(r1(x.minPrev))}℃、前夜の風（前日の日の入り〜日の出の平均） {f1(x.windPrev)}m/s、この日の湿度 {hNow == null ? "—" : formatNumber(hNow, 0)}%
        </li>
        <li>
          重みで混ぜた中心 μ（暑くも寒くもない） = {f1(st.mu)}、暑くも寒くもないの半分 h = {f1(st.h)}、外の1段階 g = {f1(st.g)}（ちょうどよい範囲 ＝ μ ±（h ＋ g）＝ 涼しい〜暖かい）
        </li>
        <li>
          いちばん重い {best.model.id} での95%区間：中心 {f1(muLo)}〜{f1(muHi)}、暑くも寒くもないの半分 {f1(hLo)}〜{f1(hHi)}
        </li>
        <li>日中の肌感（日なた） {f1(sun)}：中心から {place(sun)}</li>
        <li>日中の肌感（日かげ） {f1(shade)}：中心から {place(shade)}</li>
        {beta.learning.bands ? (
          <li>
            記録の時間帯：{TIME_BANDS.map((t) => `${t.label} ${beta.learning.bands![t.id]}件分`).join("・")}（続けて記録したものは、まとめて少なめに数えています）
          </li>
        ) : null}
      </ul>
    </section>
  );
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

/** 検証 (#117, #118): where the predictions miss, from the predictions as they were made at sending. */
function CheckBasis({ store, station }: { store: WeatherStore | null; station: string }) {
  const list = useReports();
  const c = useMemo(() => checksOf(list ?? []), [list]);
  const all = useMemo(() => compareStored(list ?? [], undefined, COMMON_MIN_COVERAGE), [list]);
  if (!c.n) return null;
  const d = c.base?.diff ?? null;
  const verdict = !d ? "比べられる記録がまだありません" : d.lo > 0 ? "β の方が良いと言える" : d.hi < 0 ? "出発点の方が良い（学習が予測を悪くしている）" : "まだ差は分からない";
  const maxPit = Math.max(1, ...c.pit);
  return (
    <section className="basis-sec" aria-labelledby="basis-check">
      <h4 id="basis-check">
        検証 <b>{c.n}件</b>
      </h4>
      <p className="basis-note">どれも、送信した時点の予測と答えの比較です（後から学び直した値ではありません）。</p>

      <h5>出発点のまま と β</h5>
      <p className="basis-note">
        出発点のまま＝β の事前分布の値（中心 {PRIOR.m0} ＋ {PRIOR.slope} ×（最近の基準 − 15）、暑くも寒くもないの半分 {PRIOR.h}、外の1段 {PRIOR.g}）で、何も学ばずに出した予測。従来版の段（季節で動く境目）にそろえてあります（#111）。違いは、従来版が過去30日の平均で動くのに対し、出発点は最近の基準（約1週間）で動くこと、外の段が左右同じ幅であること。
      </p>
      {c.base && (
        <div className="basis-scroll">
          <table className="basis-table">
            <tbody>
              <tr>
                <td>RPS（小さいほど良い）</td>
                <td className="num">出発点 {showAs("RPS", c.base.rpsBase)}</td>
                <td className="num">β {showAs("RPS", c.base.rpsBeta)}</td>
              </tr>
              {d && (
                <tr>
                  <td className="wrap">差（出発点 − β）と95%区間</td>
                  <td className="num" colSpan={2}>
                    {d.mean.toFixed(4)}（{d.lo.toFixed(4)}〜{d.hi.toFixed(4)}）
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="basis-note">
        {verdict}。{d ? `${d.n}件・${d.days}日。区間は日ごとにまとめて引き直しています（同じ日の答えは似るため、件数ほどの確かさはありません）。` : ""}
      </p>

      {c.periods.length > 1 && (
        <>
          <h5>出発点との差の推移（{PERIOD}件ごと）</h5>
          <p className="basis-note">学習が進むほど差（出発点 − β、＋なら β が良い）が開いていけば、学習が効いています。{PERIOD}件では区間が広く、1つの期間だけで判断はできません。</p>
          <div className="basis-scroll">
            <table className="basis-table">
              <thead>
                <tr>
                  <th>期間</th>
                  <th>差（95%区間）</th>
                </tr>
              </thead>
              <tbody>
                {c.periods.map((p) => (
                  <tr key={p.from + p.to}>
                    <td>
                      {p.from.slice(5).replace("-", "/")}〜{p.to.slice(5).replace("-", "/")}
                      <small>
                        <br />
                        {p.diff.days}日
                      </small>
                    </td>
                    <td className="num">
                      {p.diff.mean > 0 ? "+" : ""}
                      {p.diff.mean.toFixed(3)}
                      <small>
                        <br />
                        {p.diff.lo.toFixed(3)}〜{p.diff.hi.toFixed(3)}
                      </small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {c.cusum.length > 1 && (() => {
        const lo = Math.min(0, ...c.cusum), hi = Math.max(0, ...c.cusum);
        const span = Math.max(1, hi - lo);
        const xOf = (i: number) => (i / (c.cusum.length - 1)) * 300;
        const yOf = (v: number) => 4 + ((hi - v) / span) * 72;
        return (
          <>
            <h5>ずれの積み上がり</h5>
            <svg className="basis-cusum" viewBox="0 0 300 80" role="img" aria-label="外れの累積">
              <line x1={0} x2={300} y1={yOf(0)} y2={yOf(0)} className="basis-pit-even" />
              <path d={`M${c.cusum.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join("L")}`} />
            </svg>
            <p className="basis-note">外れ（＋＝予測より暖かく感じた）を古い順に足していった線。予測が偏りなく当たっていれば 0 のまわりを上下し、同じ向きに傾き続けるなら、その間ずっと同じ向きに外していた（慣れや服装の変化などにモデルが追いついていない）合図です。</p>
          </>
        );
      })()}

      <h5>候補を同じ答えで比べる</h5>
      <p className="basis-note">
        すべての候補が予測を出していた答え（{all.commonN}件・{all.commonDays}日、全{all.eligible}件のうち）だけで比べます。候補ごとに比べる答えが違うと公平でないためです。「対象」はその候補が予測を出せた答えの割合、「学習」はその答えの時点で学習できていたか（事前のまま＝学習 0 件で比べる意味がない、少ない＝10件未満、記録なし＝件数を残す前の記録）。対数損失は、答えにほとんど確率を置かなかった外れを重く数えます（RPS とあわせて見る）。対象が {Math.round(COMMON_MIN_COVERAGE * 100)}% に満たない候補は共通の答えを減らしすぎるので外し、（ ）にその候補だけの答えでの RPS を参考に出します（他と比べられません）。
      </p>
      {all.commonN > 0 && (
        <div className="basis-scroll">
          <table className="basis-table">
            <thead>
              <tr>
                <th>候補</th>
                <th>対象</th>
                <th>RPS</th>
                <th>対数損失</th>
                <th>学習</th>
              </tr>
            </thead>
            <tbody>
              {all.candidates.map((k) => (
                <tr key={k.id} className={k.state === "priorOnly" ? "warn" : undefined}>
                  <td className="wrap">{k.label}</td>
                  <td className="num">{Math.round(k.coverage * 100)}%</td>
                  <td className="num">{k.rps == null ? (k.rpsOwn == null ? "—" : <small>({showAs("RPS", k.rpsOwn)})</small>) : showAs("RPS", k.rps)}</td>
                  <td className="num">{k.logLoss == null ? "—" : showAs("対数損失", k.logLoss)}</td>
                  <td className="wrap">
                    <small>{!k.inCommon ? "比べない" : k.id === "shared" ? "学ばない" : LEARN_SHORT[k.state]}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h5>確率の正直さ（PIT）</h5>
      <svg className="basis-pit" viewBox="0 0 200 60" role="img" aria-label={`PIT の度数 ${c.pit.join("・")}`}>
        {c.pit.map((k, i) => (
          <rect key={i} x={i * 20 + 2} y={56 - (k / maxPit) * 52} width={16} height={(k / maxPit) * 52} rx={RADIUS.tick} />
        ))}
        <line x1={0} x2={200} y1={56 - (c.n / 10 / maxPit) * 52} y2={56 - (c.n / 10 / maxPit) * 52} className="basis-pit-even" />
      </svg>
      <p className="basis-note">
        答えを、予測の確率の中のどこに当たったか（0〜1）で並べたもの。確率が正直なら平ら（点線の高さ）。左に多い＝予測より寒く感じがち、右に多い＝暖かく感じがち、真ん中に多い＝予測の幅が広すぎ、両端に多い＝狭すぎ。外れの平均 {c.residualMean == null ? "—" : `${c.residualMean > 0 ? "+" : ""}${c.residualMean.toFixed(2)}`}（0 が偏りなし）。
      </p>

      <h5>外れと変数の傾き</h5>
      <p className="basis-note">
        外れ（＋＝予測より暖かく感じた）が、変数につれて動くか。確かめる変数は前もって決めた{CHECKED.length}つだけで、偶然の傾きを拾わないよう偽発見率 10% で調整しています。土台の変数に傾きがあれば肌感の式（換算・係数）、β の変数なら感じ方の式を疑います。{c.n < MIN_FOR_SLOPE ? `記録が${MIN_FOR_SLOPE}件たまるまでは判定しません。` : ""}
      </p>
      <div className="basis-scroll">
        <table className="basis-table">
          <thead>
            <tr>
              <th>変数</th>
              <th>傾き（95%区間）</th>
              <th>判定</th>
            </tr>
          </thead>
          <tbody>
            {c.slopes.map((v) => (
              <tr key={v.key} className={v.flagged ? "warn" : undefined}>
                <td className="wrap">
                  {v.label}
                  <small>
                    <br />
                    {v.layer}・1{v.unit}あたり
                  </small>
                </td>
                <td className="num">
                  {v.slope ? `${v.slope.slope > 0 ? "+" : ""}${v.slope.slope.toFixed(2)}` : "—"}
                  {v.slope && (
                    <small>
                      <br />
                      {(v.slope.slope - 1.96 * v.slope.se).toFixed(2)}〜{(v.slope.slope + 1.96 * v.slope.se).toFixed(2)}
                    </small>
                  )}
                </td>
                <td>{!v.slope ? "件数不足" : v.flagged ? "傾きあり" : "平ら"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Stacking />
      <WeakSpots />
      <Habits />
      <PriorEffect />
      <WeekChange />
      <TryIt store={store} station={station} />

      {c.context && (
        <>
          <h5>答える前に見えていたもの</h5>
          <p className="basis-note">
            残していた{c.context.n}件のうち、記録の画面の予測を見た後に感じ方を変えた答え {c.context.changedAfterPrediction}件。答えが、開いた時に画面が出していた段と同じだった割合 {pct(c.context.sameAsShown, c.context.n)}、β の予測の段と同じだった割合 {pct(c.context.sameAsPrediction, c.context.n)}。画面の段との一致が β の予測より目立って高いなら、表示に引っぱられている可能性があります（#116）。
          </p>
        </>
      )}
    </section>
  );
}

/** 混ぜ方 (#117): the evidence weights in use against stacking weights on the common answers. */
function Stacking() {
  const list = useReports();
  const beta = useContext(BetaContext);
  const res = useMemo(() => {
    const c = compareStored(list ?? [], undefined, COMMON_MIN_COVERAGE);
    const ids = c.candidates.filter((k) => k.inCommon && /^M\d$/.test(k.id)).map((k) => k.id);
    if (ids.length < 2 || c.commonN < 10) return null;
    const byId = new Map((list ?? []).map((r) => [r.id, r]));
    const rows = c.rows.map((row) => byId.get(row.id)!).filter(Boolean);
    const probs = ids.map((id) => rows.map((r) => r.comfort!.models!.find((m) => m.id === id)!.probs));
    return { ids, w: stackingWeights(probs, rows.map((r) => r.sensation as number)), n: rows.length };
  }, [list]);
  if (!res) return null;
  return (
    <>
      <h5>混ぜ方の比べ（{res.n}件）</h5>
      <p className="basis-note">
        画面の予測は「証拠の重み」でモデルを混ぜています。証拠の重みは、どれか1つのモデルが正しい前提で決まるため、1つに偏りやすい性質があります。共通の答えで実際に一番よく当たった混ぜ方（stacking、対数の得点で決める）を並べます。大きく違うなら、混ぜ方を見直す候補です（採用は MATH-08 の決まりで）。
      </p>
      <div className="basis-scroll">
        <table className="basis-table">
          <thead>
            <tr>
              <th>モデル</th>
              <th>証拠の重み（今）</th>
              <th>stacking</th>
            </tr>
          </thead>
          <tbody>
            {res.ids.map((id, i) => {
              const k = beta.ens.fits.findIndex((f) => f.model.id === id);
              return (
                <tr key={id}>
                  <td>{id}</td>
                  <td className="num">{k < 0 ? "—" : `${Math.round(beta.ens.weights[k] * 100)}%`}</td>
                  <td className="num">{Math.round(res.w[i] * 100)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** 答え方のくせ (#117): when answers come, and how often strong ones. */
function Habits() {
  const list = useReports();
  const h = useMemo(() => answerHabits(list ?? []), [list]);
  if (!h) return null;
  return (
    <>
      <h5>答え方のくせ（{h.n}件）</h5>
      <p className="basis-note">
        答えが特定の時間帯や、強い答え（寒い・暑い以上）に偏ると、学習もそちらに寄ります。「時間の割合」は1日のうちその時間帯が占める長さで、寝ている時間も含むので、19〜5時が少ないのは自然です。時間帯は答えた時刻で分けています。強い答えの割合 {Math.round(h.extreme * 100)}%。
      </p>
      <div className="basis-scroll">
        <table className="basis-table">
          <thead>
            <tr>
              <th>時間帯</th>
              <th>答え</th>
              <th>時間の割合</th>
            </tr>
          </thead>
          <tbody>
            {h.bands.map((b) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td className="num">
                  {b.n}件（{Math.round(b.share * 100)}%）
                </td>
                <td className="num">{Math.round(b.even * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** 出発点の影響 (#117): the top model refitted with the starting point moved. */
function PriorEffect() {
  const list = useReports();
  const beta = useContext(BetaContext);
  const p = useMemo(() => priorSensitivity(list ?? [], beta.ens), [list, beta.ens]);
  if (!p) return null;
  const base = p.rows[0];
  return (
    <>
      <h5>出発点の影響（{p.model}）</h5>
      <p className="basis-note">
        いちばん重いモデルを、出発点（事前分布）を動かして学び直し、いちばん新しい答えの時刻の中心を比べます。出発点を動かしても中心がほとんど動かなければ、記録が決めています。出発点につれて動くなら、まだ出発点が決めています（#111 で出発点をそろえるときの影響の目安）。
      </p>
      <div className="basis-scroll">
        <table className="basis-table">
          <thead>
            <tr>
              <th>出発点</th>
              <th>中心</th>
              <th>範囲の半分</th>
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td className="num">
                  {formatNumber(r.mu, 1)}
                  {r !== base && <small>（{r.mu - base.mu >= 0 ? "+" : "−"}{formatNumber(Math.abs(r.mu - base.mu), 1)}）</small>}
                </td>
                <td className="num">{formatNumber(r.h, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** 苦手な条件 (#118): the mean miss per time of day, place, felt wind and sky. Exploratory. */
function WeakSpots() {
  const list = useReports();
  const spots = useMemo(() => weakSpots(list ?? []), [list]);
  return (
    <>
      <h5>苦手な条件（探索）</h5>
      <p className="basis-note">
        条件ごとの外れの平均（＋＝予測より暖かく感じた、−＝寒く感じた）。「向き」はその偏りが 0 から離れている組だけに出します。たくさんの組を見ているので、印の付いた組は「調べる候補」で、決まったことではありません。{MIN_FOR_GROUP}件未満の組は出しません。
      </p>
      {spots.length ? (
        <div className="basis-scroll">
          <table className="basis-table">
            <thead>
              <tr>
                <th>条件</th>
                <th>件数</th>
                <th>外れの平均（95%）</th>
                <th>向き</th>
              </tr>
            </thead>
            <tbody>
              {spots.map((s) => (
                <tr key={`${s.axis}-${s.group}`} className={s.leaning ? "warn" : undefined}>
                  <td className="wrap">
                    {s.group}
                    <small>
                      <br />
                      {s.axis}
                    </small>
                  </td>
                  <td className="num">{s.n}</td>
                  <td className="num">
                    {s.mean > 0 ? "+" : ""}
                    {s.mean.toFixed(2)}
                    <small>
                      <br />
                      {s.lo.toFixed(2)}〜{s.hi.toFixed(2)}
                    </small>
                  </td>
                  <td>{!s.leaning ? "—" : s.mean < 0 ? "寒い側" : "暖かい側"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="basis-note">まだ組ごとの件数が足りません。</p>
      )}
    </>
  );
}

const WEEK_MS = 7 * 86_400_000;

/** この1週間で変わったこと (#118): the models without this week's answers against now, at the latest answer. */
function WeekChange() {
  const list = useReports();
  const beta = useContext(BetaContext);
  const live = useMemo(() => (list ?? []).filter((r) => !r.deleted).sort((a, b) => (a.at < b.at ? -1 : 1)), [list]);
  const cut = Date.now() - WEEK_MS;
  const week = live.filter((r) => Date.parse(r.at) >= cut);
  const before = useMemo(() => (live.length && week.length < live.length ? ensembleFromReports(live.filter((r) => Date.parse(r.at) < cut)) : null), [live]); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = live.at(-1);
  if (!week.length || !before || !latest) return null;
  const a = momentUnder(before, latest), b = momentUnder(beta.ens, latest);
  const sign = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${formatNumber(Math.abs(v), 1)}`;
  return (
    <>
      <h5>この1週間で変わったこと</h5>
      <p className="basis-note">
        この1週間の答え {week.length}件 を入れる前と後で、いちばん新しい答えの時刻を比べます。
      </p>
      {a && b ? (
        <div className="basis-scroll">
          <table className="basis-table">
            <tbody>
              <tr>
                <td>中心（暑くも寒くもない）</td>
                <td className="num">
                  {formatNumber(a.mu, 1)} → <b>{formatNumber(b.mu, 1)}</b>（{sign(b.mu - a.mu)}）
                </td>
              </tr>
              <tr>
                <td>暑くも寒くもないの半分</td>
                <td className="num">
                  {formatNumber(a.h, 1)} → <b>{formatNumber(b.h, 1)}</b>
                </td>
              </tr>
              <tr>
                <td>学習に使えた記録</td>
                <td className="num">
                  {before.n} → {beta.ens.n} 件
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="basis-note">いちばん新しい答えは入力が足りず、比べられません。</p>
      )}
    </>
  );
}

/** 試す (#118): the latest answer's moment, with the wind and the place changed: what 肌感 and the levels would have been. */
function TryIt({ store, station }: { store: WeatherStore | null; station: string }) {
  const list = useReports();
  const beta = useContext(BetaContext);
  const feel = useContext(FeelContext);
  const latest = useMemo(() => (list ?? []).filter((r) => !r.deleted && r.snapshot).sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1), [list]);
  const [wind, setWind] = useState<number | null>(null);
  const [place, setPlace] = useState<"sun" | "shade" | null>(null);
  const s = latest?.snapshot;
  if (!latest || !s || s.temp == null || s.humidity == null) return null;
  const w = wind ?? s.wind ?? 0;
  const p = place ?? (latest.exposure === "shade" ? "shade" : "sun");
  // The radiation 日なた used when the answer was sent (feel-1s); older reports only have the measured one.
  const e = feelOf(s.temp, s.humidity, w, false, { ...feel, sun: p === "sun" }, s.sunRad !== undefined ? s.sunRad : (s.solar ?? null));
  const x = observationsOf([latest], beta.ens.alpha)[0];
  const scale = feel.scale ?? 7;
  let mine: string | null = null;
  if (x && e != null) {
    const pr = probsOf(ensembleState(beta.ens, { ...x, e }), e);
    const k = pr.indexOf(Math.max(...pr));
    mine = `${stepName(k as Level, scale)}（${Math.round(pr[k] * 100)}%）`;
  }
  return (
    <>
      <h5>試す：風と場所を変えたら</h5>
      <p className="basis-note">
        いちばん新しい答えの時刻（{new Date(latest.at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}、気温 {formatNumber(s.temp, 1)}℃・湿度 {formatNumber(s.humidity, 0)}%）で、風と場所だけを変えて計算します。答えは変えません。
      </p>
      <div className="try-it">
        <Segmented
          label="場所"
          value={p}
          onChange={setPlace}
          options={[
            { id: "sun", label: "日なた" },
            { id: "shade", label: "日かげ" },
          ]}
        />
        <label className="try-wind">
          <span>
            風（観測所） <b>{formatNumber(w, 1)}</b> m/s
          </span>
          <input type="range" min={0} max={8} step={0.5} value={w} onChange={(ev) => setWind(Number(ev.target.value))} />
        </label>
        <div className="basis-scroll">
          <table className="basis-table">
            <tbody>
              <tr>
                <td>肌感</td>
                <td className="num">{e == null ? "—" : formatNumber(e, 1)}</td>
              </tr>
              <tr>
                <td>従来版の段</td>
                <td className="num">{e == null ? "—" : stepName(levelOfFeel(e, feelOn(store, station, latest.snapshot?.date ?? null, feel)), scale)}</td>
              </tr>
              <tr>
                <td>あなたの段（β）</td>
                <td className="num">{mine ?? "—"}</td>
              </tr>
              <tr>
                <td>実際の答え</td>
                <td className="num">{stepName(((latest.sensation as number) + 3) as Level, scale)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Body({ store, station, target, other }: Omit<Props, "onClose">) {
  const feel = useContext(FeelContext);
  const fit = useContext(BetaContext);
  const [side, setSide] = useState<"a" | "b">("a");
  const date = side === "a" || !other ? target : other;
  return (
    <div className="basis">
      <p className="basis-note lead">
        β版は検証中の計算です。ここに並ぶ式と値だけで、要約の「最近との差」が再現できます。体感の予測ではありません。
      </p>
      {other && (
        <Segmented
          label="どちらの日の根拠か"
          value={side}
          options={[
            { id: "a", label: `対象 ${dateLabel(target)}` },
            { id: "b", label: `比較 ${dateLabel(other, { year: other.slice(0, 4) !== target.slice(0, 4) })}` },
          ]}
          onChange={setSide}
        />
      )}
      <DayBasis store={store} station={station} date={date} alpha={fit.alpha} feel={feel} />
      <ComfortDay store={store} station={station} date={date} feel={feel} />
      <PreferenceDay store={store} station={station} date={date} feel={feel} />
      <ComfortBasis />
      <CheckBasis store={store} station={station} />
    </div>
  );
}

export function BasisSheet(props: Props) {
  return (
    <ModalSheet title="計算の根拠 β" onClose={props.onClose} className="basis-sheet">
      <Body {...props} />
    </ModalSheet>
  );
}
