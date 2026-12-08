// 値の系列を作る（WPE Phase 1 は日の値、M3a で時別の値）：WeatherRow の1つの欄を、Val の並びにする。
// 品質（資料不足など）と出どころはそのまま持つ。外すかどうかは演算の側（op.ts の usable）が決める。
import { isDoubtful } from "../availability";
import type { WeatherRow } from "../types";
import type { Series, Val } from "./types";
import { SOURCES, sourceOf, varOf } from "./vars";

export function valOf(row: WeatherRow | null | undefined, key: string, unit: string): Val {
  const raw = row?.[key];
  const v = typeof raw === "number" ? raw : typeof raw === "string" && raw !== "" ? Number(raw) : NaN;
  if (!row || !Number.isFinite(v)) return { none: "absent" };
  return { v, unit, q: row.quality?.[key] ?? "normal", src: row.provider ?? "", ...(isDoubtful(row, key) ? { doubt: true as const } : {}) };
}

/**
 * 取得の契約の項目どおりに、行の1つの値を変数の Val にする（docs/engineering-principles.md「解析の取得の決まり」）。
 * 系列に入れるときの換算（convert.at が "series"）は、行の提供元の値（row の欄）に factor を1回だけ掛けて、変数の単位にする。
 * その換算はここだけで行う。換算の無い項目と、行に直すときにもう換算した項目（at が "row"）は、変数の名前の後ろの欄をそのまま読む（valOf）。契約に無い変数・取得元なら投げる（呼ぶ側の誤り）。
 */
export function valOfItem(row: WeatherRow | null | undefined, source: string, varId: string): Val {
  const def = varOf(varId);
  const item = sourceOf(source)?.items.find((i) => i.var === varId);
  if (!def || !item) throw new Error(`取得の契約に無い：${source} の ${varId}`);
  const key = varId.slice(varId.indexOf(".") + 1);
  // 換算の無い項目・行に直すときにもう換算した項目（at: "row"）は、変数の名前の後ろの欄をそのまま読む。
  if (!item.convert || item.convert.at === "row") return valOf(row, key, def.unit);
  const c = item.convert;
  const raw = valOf(row, c.row, c.unit);
  if (!("v" in raw)) return raw;
  // 品質・疑問値は提供元の欄のもの。換算は掛け算1回（丸めない、数の正本 N2）。
  return { ...raw, v: raw.v * c.factor, unit: def.unit };
}

/** 日々（古い順）の1つの欄の系列。varId は登録の id（"day.max"）、欄の名前はその後ろ。登録に無ければ投げる（呼ぶ側の誤り）。 */
export function seriesOfDays(varId: string, dates: readonly string[], rowOf: (d: string) => WeatherRow | null | undefined): Series {
  const def = varOf(varId);
  if (!def || def.grain !== "1d") throw new Error(`日の変数ではない：${varId}`);
  const key = varId.slice(4);
  return { var: varId, key, unit: def.unit, grain: "1d", points: dates.map((t) => ({ t, val: valOf(rowOf(t), key, def.unit) })) };
}

/** 時別の値の行を持つ1日（画面の store の getHours・正本管理の応答の days）。行の n は 1〜24（時刻は区間の終わり、24 は翌日の 0 時）。 */
export interface HourDay {
  date: string;
  rows: readonly WeatherRow[];
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const nextDate = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** 行の時刻（日本時間の ISO、区間の終わり）。n が 1〜24 でなければ null（時別の行ではない）。 */
export function hourOfRow(r: Pick<WeatherRow, "date" | "n">): string | null {
  if (!Number.isInteger(r.n) || r.n < 1 || r.n > 24) return null;
  return r.n === 24 ? `${nextDate(r.date)}T00:00` : `${r.date}T${pad2(r.n)}:00`;
}

/**
 * 時別の値の系列（WPE M3a、12/7）。frame は [from, to)（時刻は区間の終わりなので、点は from より後・to まで）。
 * 系列の性質は、呼ぶ側に申告させず、実際の行から付ける（engineering-principles 8 章「保証の根拠は確かめる側が持つ」）：
 *   - origin：行の種類（actual → obs、forecast → fc）。値のある行がすべて同じときだけ書く。混ざる・知らない種類なら書かない（入口が断る）。
 *   - source：行の提供元（provider）から、時別の取得の契約を1つに決められるときだけ書く。混ざるなら書かない。
 *   - asOf：取得の時刻（fetchedAt、日本時間の ISO）を渡されたら cutoff にする。
 * 行の無い時間は欠測（absent）。値の読み方（換算・品質・疑問値）は取得の契約どおり（valOfItem）。
 * pending：確定していない日（その日の行の値は使わず「まだ」にする。確定した値だけで解析するため）。
 * 同じ時刻の行が 2 つあれば投げる（正本管理・画面の store は 1 時刻 1 行の前提。前提が崩れたら黙って選ばない）。
 */
export function seriesOfHours(
  varId: string,
  days: readonly HourDay[],
  frame: { from: string; to: string },
  opts: { where?: string; fetchedAt?: string; pending?: readonly string[] } = {},
): Series {
  const def = varOf(varId);
  if (!def || def.grain !== "1h") throw new Error(`時別の変数ではない：${varId}`);
  const key = varId.slice(varId.indexOf(".") + 1);
  const byT = new Map<string, WeatherRow>();
  for (const d of days)
    for (const r of d.rows) {
      const t = hourOfRow(r);
      if (!t || r.date !== d.date) continue;
      // 同じ時刻の行が 2 つあれば、どちらを使うかを決めない（後の行で黙って上書きしない。M3a 第1回実装審査 3 章）。正本管理は重ならない前提
      if (byT.has(t)) throw new Error(`同じ時刻の行が 2 つある：${t}`);
      byT.set(t, r);
    }
  const from = Date.parse(`${frame.from}:00Z`);
  const to = Date.parse(`${frame.to}:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || !(to > from) || from % 3_600_000 !== 0 || to % 3_600_000 !== 0) throw new Error(`対象の期間が時刻の格子にそろっていない：${frame.from}〜${frame.to}`);
  const kinds = new Set<string>();
  const providers = new Set<string>();
  const points: Series["points"] = [];
  for (let ms = from + 3_600_000; ms <= to; ms += 3_600_000) {
    const t = new Date(ms).toISOString().slice(0, 16);
    const row = byT.get(t);
    if (!row) {
      points.push({ t, val: { none: "absent" } });
      continue;
    }
    // 確定していない日の行は、値を使わない（まだ：速報の途中）。性質も、使う行だけで決める（M3a 第1回実装審査 R03）
    if (opts.pending?.includes(row.date)) {
      points.push({ t, val: { none: "pending" } });
      continue;
    }
    kinds.add(row.type);
    providers.add(row.provider);
    const src = SOURCES.find((s) => s.grain === "1h" && s.provider === row.provider && s.items.some((i) => i.var === varId));
    points.push({ t, val: src ? valOfItem(row, src.id, varId) : valOf(row, key, def.unit) });
  }
  const kind = kinds.size === 1 ? [...kinds][0] : null;
  const origin = kind === "actual" ? "obs" : kind === "forecast" ? "fc" : undefined;
  const sources = [...providers].map((p) => SOURCES.find((s) => s.grain === "1h" && s.provider === p && s.items.some((i) => i.var === varId))?.id);
  const source = sources.length === 1 && sources[0] ? sources[0] : undefined;
  return {
    var: varId,
    key,
    unit: def.unit,
    grain: "1h",
    ...(source ? { source } : {}),
    ...(origin ? { origin } : {}),
    frame: { from: frame.from, to: frame.to },
    ...(opts.where ? { where: opts.where } : {}),
    points,
    ...(opts.fetchedAt ? { asOf: { cutoff: opts.fetchedAt } } : {}),
  };
}
