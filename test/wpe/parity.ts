// 画面（ブラウザ）・Node・Worker で、演算が同じ答えを出すかの材料（外部レビュー 12/1 ER-15・段階4、2026-12-02）。
// 同じ関数 parityCases() を Node の試験と Worker（workerd、test/wpe/parity-worker.ts）の両方で走らせ、出た JSON の文字が同じかを比べる（parity.test.ts）。
// 中身：登録した演算すべての、決まった fixture での結果（golden と同じ）・JSON を通して名前で走らせた結果・パターン・組み合わせ・入力の指紋（M1a PR 2）。
import { inputDigest, sha256 } from "../../shared/wpe/digest";
import { relateAll, spanOf } from "../../shared/wpe/intervals";
import { opName, run } from "../../shared/wpe/op";
import { patternsOf } from "../../shared/wpe/patterns";
import { runWetCool } from "../../shared/wpe/recipes";
import { runTraced } from "../../shared/wpe/provenance";
import { rainCoolOfDay, tempFallOfDay } from "../../shared/wpe/public";
import { runRainCoolTraced } from "../../shared/wpe/rainCool";
import type { WeatherRow } from "../../shared/types";
import { OPS, runNamed } from "../../shared/wpe/registry";
import type { Series, Val } from "../../shared/wpe/types";
import { FIXTURES, overFor, seriesFor, varsFor } from "./fixtures";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

/** n 時間の系列（時刻は区間の終わり）。null は欠測。 */
export const hourly = (varId: string, key: string, unit: string, vals: (number | null)[], start = "2026-12-02T00:00"): Series => {
  const t0 = Date.parse(`${start}:00Z`);
  return {
    var: varId,
    key,
    unit,
    grain: "1h",
    where: "47893",
    origin: "obs",
    frame: { from: start, to: iso(t0 + vals.length * H) },
    points: vals.map((v, i) => ({ t: iso(t0 + (i + 1) * H), val: (v === null ? { none: "absent" } : { v, unit, q: "normal", src: "JMA" }) as Val })),
  } as Series;
};

const z = (n: number) => Array<number>(n).fill(0);
/** 降水の形（同じ 12mm の4つと、欠測・小数の多い物）。 */
const RAIN: Record<string, (number | null)[]> = {
  burst: [...z(10), 8, 4, ...z(12)],
  steady: [...z(6), ...Array<number>(12).fill(1), ...z(6)],
  intermittent: [...z(3), 3, 3, ...z(5), 3, ...z(5), 3, ...z(7)],
  intensifying: [...z(6), 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.7, 1.9, 2.4, ...z(9)],
  gaps: [...z(4), 1.3, null, 2.7, 0.1, null, 0.35, ...z(14)],
  fractions: Array.from({ length: 24 }, (_, i) => Math.round(Math.sin(i / 3) ** 2 * 1000) / 1000),
};

/** Node と Worker で比べる答え（名前 → JSON の文字）。 */
export function parityCases(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const op of OPS) {
    const rows = varsFor(op).flatMap((id) => Object.entries(FIXTURES).map(([k, vals]) => [id, k, run(op, seriesFor(id, vals, op.axis), overFor(op) as never)]));
    out[`op ${opName(op)}`] = JSON.stringify(rows);
    // JSON を通した系列を、名前で走らせる（画面・Worker・将来の MCP の入口）
    const named = varsFor(op).flatMap((id) => Object.entries(FIXTURES).map(([k, vals]) => [id, k, runNamed(opName(op), JSON.parse(JSON.stringify(seriesFor(id, vals, op.axis))), overFor(op))]));
    out[`named ${opName(op)}`] = JSON.stringify(named);
  }
  for (const [k, vals] of Object.entries(RAIN)) out[`patterns ${k}`] = JSON.stringify(patternsOf(hourly("hour.rain", "rain", "mm", vals)));
  const tv = [...Array<number>(10).fill(15), 14, 12.5, 11.8, ...Array<number>(11).fill(11.5)];
  const hv = [...Array<number>(10).fill(62), 70, 84, 90, ...Array<number>(11).fill(91)];
  out["recipe wetCool"] = JSON.stringify(runWetCool(hourly("hour.rain", "rain", "mm", RAIN.burst), hourly("hour.temp", "temp", "℃", tv), hourly("hour.humidity", "humidity", "%", hv)));
  out["recipe wetCool gaps"] = JSON.stringify(runWetCool(hourly("hour.rain", "rain", "mm", RAIN.gaps), hourly("hour.temp", "temp", "℃", tv), hourly("hour.humidity", "humidity", "%", hv)));
  // 入力の指紋（M1a PR 2）：SHA-256 と正規化が、Node・Worker・ブラウザで同じ
  out["digest sha256"] = JSON.stringify(["", "abc", "気温 18.4℃ 🌧", "\u001f\n", "a".repeat(1000)].map(sha256));
  out["digest rain"] = JSON.stringify(Object.entries(RAIN).map(([k, vals]) => [k, inputDigest(hourly("hour.rain", "rain", "mm", vals))]));
  out["digest traced"] = JSON.stringify(runTraced(OPS.find((o) => opName(o) === "temp.change@2")!, hourly("hour.temp", "temp", "℃", tv), { kind: "production" }).provenance);
  // 雨と冷え込み（M1a PR 4）：結果と由来
  {
    const temp = hourly("hour.temp", "temp", "℃", Array.from({ length: 26 }, (_, j) => (j === 14 ? 18 : j === 16 ? 14.5 : j === 9 ? null : 15)), "2026-12-04T22:00");
    const rain = hourly("hour.rain", "rain", "mm", Array.from({ length: 24 }, (_, i) => (i === 13 ? 2 : i === 14 ? 3 : i === 20 ? null : 0)), "2026-12-05T00:00");
    out["rainCool traced"] = JSON.stringify(runRainCoolTraced(rain, temp, { from: "2026-12-05T00:00", to: "2026-12-06T00:00" }, { kind: "production" }));
  }
  // 公開の入口（M3a、12/8）：時別の行から系列を作り、入口を通して、重なりあり・なし・前の日が確定していない・取得の時刻が無い（M3a 品質確認票 10）
  {
    const at = Date.parse("2026-12-07T00:00:00Z");
    const rows = (date: string, temp: (h: number) => number, rain: (h: number) => number): WeatherRow[] =>
      Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: { temp: "normal", rain: "normal" }, temp: temp(i + 1), rain: rain(i + 1) }));
    const prev = rows("2026-12-04", (h) => 18 - h / 10, () => 0);
    const wet = rows("2026-12-05", (h) => (h <= 18 ? 17.7 : h === 19 ? 15.7 : 11.2), (h) => (h === 20 || h === 21 ? 1.5 : 0));
    const dry = rows("2026-12-05", (h) => 15 - h / 10, () => 0);
    const req = { now: "2026-12-07T10:00" };
    const cases = [
      rainCoolOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: true }, day: { rows: wet, fetchedAt: at, fixed: true } }, req),
      rainCoolOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: true }, day: { rows: dry, fetchedAt: at, fixed: true } }, req),
      rainCoolOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: false }, day: { rows: wet, fetchedAt: at, fixed: true } }, req),
      rainCoolOfDay("47893", "2026-12-05", { prev: { rows: prev, fixed: true }, day: { rows: wet, fixed: true } }, req),
    ];
    out["public rainCoolOfDay"] = JSON.stringify(cases);
    // 気温の下がり（M3b、12/8）：下がりあり・なし・前の日が確定していない・その日の気温の欠測
    const gap = rows("2026-12-05", (h) => (h === 20 ? Number.NaN : h <= 18 ? 17.7 : h === 19 ? 15.7 : 11.2), () => 0).map((r) => (Number.isNaN(r.temp) ? { ...r, temp: undefined } : r));
    out["public tempFallOfDay"] = JSON.stringify([
      tempFallOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: true }, day: { rows: wet, fetchedAt: at, fixed: true } }, req),
      tempFallOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: true }, day: { rows: dry, fetchedAt: at, fixed: true } }, req),
      tempFallOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: false }, day: { rows: wet, fetchedAt: at, fixed: true } }, req),
      tempFallOfDay("47893", "2026-12-05", { prev: { rows: prev, fetchedAt: at, fixed: true }, day: { rows: gap, fetchedAt: at, fixed: true } }, req),
    ]);
  }
  // 時間区間と関係（M1a PR 3）
  const sp = (s: string, e: string, m: "accumulation" | "betweenObservations") => spanOf(`2026-12-05T${s}`, `2026-12-05T${e}`, m);
  out["intervals relateAll"] = JSON.stringify(
    (["overlaps", "precedes", "follows"] as const).map((rel) =>
      relateAll(
        [{ span: sp("03:00", "05:00", "accumulation"), ok: true }, { span: sp("14:00", "16:00", "accumulation"), ok: true }],
        [{ span: sp("02:00", "04:00", "betweenObservations"), ok: true }, { span: sp("15:00", "17:00", "betweenObservations"), ok: null, why: "欠測" }, { span: sp("16:00", "18:00", "betweenObservations"), ok: false }],
        rel,
        { beforeH: 1, afterH: 1.5 },
      ),
    ),
  );
  return out;
}
