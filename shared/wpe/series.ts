// 値の系列を作る（WPE Phase 1 は日の値、M3a で時別の値）：WeatherRow の1つの欄を、Val の並びにする。
// 品質（資料不足など）と出どころはそのまま持つ。外すかどうかは演算の側（op.ts の usable）が決める。
import { isDoubtful } from "../availability";
import { closingLimit } from "../closing";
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

/** 日の系列に渡す1日分（日の値の行と、その日の事実）。fixed：確定した日か。fetchedAt：その日の値を受け取った時刻（日本時間の ISO）。 */
export interface DayRow {
  date: string;
  row: WeatherRow | null | undefined;
  fixed: boolean;
  fetchedAt?: string;
}

/** 日の系列（seriesOfDayRows）を作ったときの、日の種類ごとの事実。集計は、確定前の日の数を結果に持つ（設計 第3版 2-2）。 */
export interface DayFacts {
  fixed: string[];
  provisional: string[];
  /** 使わなかった日とわけ（行が無い・予報の行・取得の時刻が分からない・取得より前の日・その項目の値が無い）。 */
  excluded: { date: string; why: string }[];
}

/**
 * 日の値の系列（WPE M6 Phase 7 P0b、集計の契約 設計 第3版 2-2・設計審査 M6-P7D-15）。seriesOfDays と違い、出どころ・期間・地点・取得の時刻を、
 * 実際の行と日ごとの事実から付ける（呼ぶ側に申告させない。engineering-principles 8 章「入力ごとの事実を保つ」）。
 *   - 期間 frame は [from, to)（日付。to の日は含まない）。期間の日ごとに 1 点（行の無い日は欠測）。
 *   - それぞれの日を、その日の取得の時刻で確かめる：取得の時刻が分からない日・その日が取得の時刻より後に始まる日は、値を使わない（判定できない）。
 *   - 予報の行（今日・先の日）は使わない（「まだ」）。月の集計は終わった日だけにする（Q6）ので、ふつうは渡されない。
 *   - 確定前の観測の日は使う（過去の観測）。どの日が確定前かは DayFacts に返す。
 *   - 0 時の締めの前の速報の最高・最低は、値の保証 limit（最高 lower・最低 upper）を付ける（R4-01 の恒久、下の本文）。
 *   - origin：使った行がすべて観測なら obs。source：提供元から日の取得の契約を 1 つに決められるときだけ。asOf：使った日の取得の時刻のいちばん遅いもの。
 */
export function seriesOfDayRows(varId: string, days: readonly DayRow[], frame: { from: string; to: string }, opts: { where?: string; dates?: readonly string[] } = {}): { series: Series; facts: DayFacts } {
  const def = varOf(varId);
  if (!def || def.grain !== "1d") throw new Error(`日の変数ではない：${varId}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(frame.from) || !/^\d{4}-\d{2}-\d{2}$/.test(frame.to) || !(frame.to > frame.from)) throw new Error(`対象の期間が日付でない：${frame.from}〜${frame.to}`);
  const key = varId.slice(varId.indexOf(".") + 1);
  const byDate = new Map<string, DayRow>();
  for (const d of days) {
    if (byDate.has(d.date)) throw new Error(`同じ日が 2 つある：${d.date}`);
    byDate.set(d.date, d);
  }
  const facts: DayFacts = { fixed: [], provisional: [], excluded: [] };
  const kinds = new Set<string>();
  const providers = new Set<string>();
  const used: string[] = [];
  const points: Series["points"] = [];
  // 予定の日（P5c-1 の直し、12/9）：dates を渡せばその日だけ（選んだ日々：土曜日だけなど。間の日を欠けと数えない）。無ければ期間の毎日。
  const want = opts.dates ? [...new Set(opts.dates)].filter((t) => t >= frame.from && t < frame.to).sort() : null;
  const each = function* () {
    if (want) yield* want;
    else for (let t = frame.from; t < frame.to; t = nextDate(t)) yield t;
  };
  for (const t of each()) {
    const d = byDate.get(t);
    const row = d?.row;
    const skip = (none: "absent" | "pending" | "undetermined", why: string) => {
      points.push({ t, val: { none } });
      facts.excluded.push({ date: t, why });
    };
    if (!d || !row) {
      skip("absent", "行が無い");
      continue;
    }
    if (row.type === "forecast") {
      skip("pending", "予報の行");
      continue;
    }
    // 取得の時刻が分からない日は、取得の時点で有ったと確かめられない（dayInputs と同じ）。その日が取得の時刻より後に始まる日も使わない
    if (!d.fetchedAt) {
      skip("undetermined", "取得の時刻が分からない");
      continue;
    }
    if (`${t}T00:00` >= d.fetchedAt.slice(0, 16)) {
      skip("undetermined", "その日が取得の時刻より後に始まる");
      continue;
    }
    kinds.add(row.type);
    providers.add(row.provider);
    used.push(d.fetchedAt.slice(0, 16));
    const src = SOURCES.find((x) => x.grain === "1d" && x.provider === row.provider && x.items.some((i) => i.var === varId));
    const read = src ? valOfItem(row, src.id, varId) : valOf(row, key, def.unit);
    // 0 時の締めの前の速報（shared/closing.ts）：品質は partial のまま、値の保証を別の欄 limit に持つ（12/18 外部レビュー R4-01 の恒久・渡辺さん
    // 「観測品質と値の保証を分ける」「速報は除外でなく上限・下限として使う」）。最高は lower（本当の最高はこれ以上）、最低は upper（これ以下）。
    // 打ち切り（bound：計器の止め）とは混ぜない。使い方は演算が決める（Point.limit を読む。読まない演算は、今までどおり値として使う）。
    const limit = "v" in read ? closingLimit(row, key) : null;
    const val: Val = limit && "v" in read ? { ...read, limit } : read;
    // 確定か確定前かは、この項目の値を使える日だけに数える（12/15 意味の鍵の再審査 K2-05・R10：前は値の有無を見る前に数えたので、
    // 値が欠けて使わなかった日が確定前でも、確定前の印が立った）。値の無い日は使わなかった日とわけに入れる。
    if ("none" in val) facts.excluded.push({ date: t, why: "その項目の値が無い" });
    else (d.fixed ? facts.fixed : facts.provisional).push(t);
    points.push({ t, val });
  }
  const kind = kinds.size === 1 ? [...kinds][0] : null;
  const origin = kind === "actual" ? "obs" : undefined;
  const sources = [...providers].map((p) => SOURCES.find((x) => x.grain === "1d" && x.provider === p && x.items.some((i) => i.var === varId))?.id);
  const source = sources.length === 1 && sources[0] ? sources[0] : undefined;
  const cutoff = used.sort().at(-1);
  const series: Series = {
    var: varId,
    key,
    unit: def.unit,
    grain: "1d",
    ...(source ? { source } : {}),
    ...(origin ? { origin } : {}),
    frame: { from: `${frame.from}T00:00`, to: `${frame.to}T00:00` },
    ...(opts.where ? { where: opts.where } : {}),
    points,
    ...(cutoff ? { asOf: { cutoff } } : {}),
  };
  return { series, facts };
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
