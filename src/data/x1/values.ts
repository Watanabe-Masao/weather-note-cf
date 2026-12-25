// X1 PR 1「値と採用」（Project『X1_引き渡し_01_構想書第4.1版』1・2 章と第4.1版の D1・D2・D6）。画面はまだ読まない。
// 前後の日との比べに使う最高気温の値を、表に重ねる前の材料から、観測と予報を別々に作る。どれも外に何も読まない関数で、
// 材料（店の rawDay・officialDay・getHours と、比べの側の頼み）を受けて、値か「まだ」「無い」「断る」を返す。比べの相手は見ない。
// 値は 3 つに分けて持つ：意味（何の値か）・知り方（何が分かっているか）・根拠（なぜそう言えるか）。
import { closingPending } from "../../../shared/claims/day";
import type { OfficialDay } from "../../../shared/jmaOfficial";
import type { WeatherRow } from "../../../shared/types";
import { dayOrigin, fieldOrigin, type Origin, RANK } from "../authority";
import type { DayRecord } from "../db";
import type { Got, Miss, MissHours } from "../../../shared/x1/types";

/** 店の、重ねる前の日の記録（src/data/store.ts rawDay）。 */
export interface RawDay {
  state: "ready" | "empty" | "error" | "outside";
  rec: Pick<DayRecord, "row" | "kind" | "source" | "fetchedAt"> | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const HOUR = 3_600_000;

/** 値が無いわけの名前（画面には出さない。画面が読むのは「まだ・無い・断る」だけ）。 */
export type MissWhy =
  /** 読み込み中・取れなかった・記録の範囲の外・記録が無い・時間の記録が無い。 */
  | "loading" | "failed" | "outside" | "noRecord" | "noHours"
  /** 観測の記録が無い（予報の行のまま）・最高の欄が欠けている・資料不足。 */
  | "onlyForecast" | "noMax" | "insufficient"
  /** 過ぎた日の予報は残っていない・量の分からない発表・予報の値が無い。 */
  | "pastForecast" | "unknownIssue" | "noForecast"
  /** 0 時台は T が無い・1〜T 時に無い時刻か資料不足の時刻がある・まだの時刻がある（どの時刻かは hours）。 */
  | "noT" | "hoursMissing" | "hoursLate"
  /** 過ぎた日でない（今日の観測は 1〜T 時の最高で作る）・頼んでいない・先の日（観測は無い）・問いの日でない。 */
  | "notPast" | "notAsked" | "futureDay" | "notInQuestion";
export const miss = (state: Miss["state"], why: MissWhy, hours?: MissHours): Miss => ({ state, why, ...(hours ? { hours } : {}) });

/** その日の n 時（日本時間）の時刻（ms）。 */
const atHour = (date: string, n: number) => Date.parse(`${date}T00:00:00+09:00`) + n * HOUR;

/**
 * 観測の日の最高（過ぎた日、量 day）。観測の正本は日の記録そのもの（高い取得元が低い取得元を置き換え、欠けた欄だけ下で埋めた行。
 * 欄ごとの出どころは fieldOrigin）。表に重ねる気象庁の予報・今日の観測は使わない。
 */
export function observedDayMax(station: string, date: string, today: string, raw: RawDay, readAt: number): Got {
  if (date >= today) return miss("refused", "notPast");
  if (raw.state === "empty") return miss("wait", "loading");
  if (raw.state === "error") return miss("none", "failed");
  if (raw.state === "outside" || !raw.rec) return miss("none", "outside");
  const row = raw.rec.row;
  if (!row) return miss("none", "noRecord");
  if (row.type === "forecast") return miss("none", "onlyForecast");
  const v = num(row.max);
  if (v == null) return miss("none", "noMax");
  if (row.quality?.max === "insufficient") return miss("none", "insufficient");
  const maker = fieldOrigin(row, "max", dayOrigin(raw.rec));
  return {
    state: "ok",
    value: {
      meaning: { station, item: "max", quantity: "day", date },
      // 締めの前の速報は下限（構想書 S5、12/16 外部の点検 S2）。確定前の印も持つ。
      knowing: { v, digits: 1, kind: closingPending(row, "max") ? "lower" : "fixed", how: "observed", ...(raw.rec.kind === "fixed" ? {} : { provisional: true as const }) },
      basis: { maker, ...(raw.rec.fetchedAt === undefined ? {} : { fetchedAt: raw.rec.fetchedAt }), readAt },
    },
  };
}

/**
 * 予報の最高（今日以降、構想書 2 章・D6）。気象庁は officialDays の値（量は発表の種類から：府県 VPFD51 は日中の最高、週間 VPFW50 は
 * 1 日の最高）、無ければ保存した Open-Meteo の行（別の量）。過ぎた日の予報は無い（S8）。
 */
export function forecastMax(station: string, date: string, today: string, official: OfficialDay | null, raw: RawDay, readAt: number): Got {
  if (date < today) return miss("none", "pastForecast");
  const o = official?.max;
  if (o && num(o.v) != null) {
    const kind = o.from.kind;
    if (kind !== "VPFD51" && kind !== "VPFW50") return miss("none", "unknownIssue");
    return {
      state: "ok",
      value: {
        meaning: { station, item: "max", quantity: kind === "VPFD51" ? "daytime" : "dayForecast", date },
        knowing: { v: o.v, digits: 0, kind: "fixed", how: "forecast" },
        basis: { maker: kind, issuedAt: o.from.issuedAt, readAt },
      },
    };
  }
  if (raw.state === "empty") return miss("wait", "loading");
  const row = raw.rec?.row;
  // 日の記録の行が予報（Open-Meteo）のときだけ。今日の記録が観測に替わることは無い（今日の観測は表示の時に重ねるだけ）。
  const v = row && row.type === "forecast" ? num(row.max) : null;
  if (v == null) return miss("none", raw.state === "error" ? "failed" : "noForecast");
  return {
    state: "ok",
    value: {
      meaning: { station, item: "max", quantity: "dayOpenMeteo", date },
      knowing: { v, digits: 1, kind: "fixed", how: "forecast" },
      basis: { maker: "forecast", ...(raw.rec?.fetchedAt === undefined ? {} : { fetchedAt: raw.rec.fetchedAt }), readAt },
    },
  };
}

/** 時間の行の作った人（行ごとの from。無い古い保存は観測のアメダス）。 */
const makerOf = (r: WeatherRow | undefined): Origin => (r && typeof r.from === "string" && r.from in RANK ? (r.from as Origin) : "amedas");


/** 時間の行の材料（店の getHours と hoursComing）と、比べの側の頼み（D2）。 */
export interface RawHours {
  state: "ready" | "empty" | "error" | "outside";
  rows: readonly WeatherRow[];
  coming: boolean;
  /** 比べの側が、この日の時間の行を頼んだか（D2：店の hoursComing だけでは、頼み忘れと読み込み中を分けられない）。 */
  requested: boolean;
}

/**
 * 今日の観測の取り直しが成功してから、その時刻の観測を「無い」とするまでの間（D1 の直し、PR 1 で決めた）。
 * 毎正時の観測は、その時刻のあと十数分で届く。取り直しがちょうど届く前だったときに「無い」としないよう、1 時間あける。
 * 12/17 rd-26 で数えたが、標本が 2 つ（どちらも約 7 分）しか取れず決められなかったので、1 時間のまま（research/x1-remaining/README.md 問い 3）。
 */
export const ARRIVE_WITHIN_MS = HOUR;

/** ある時刻（n 時）の観測が在るか（D1）。 */
export type HourState = "here" | "wait" | "none";

/**
 * 観測の行の n 時の気温が値として使えるか：値があり、資料不足（気象庁の表の「]」）でない。日の最高（observedDayMax）が資料不足を
 * 無いとするのと同じ（rd-26、#1140 の記録して保留：1〜T 時の最高が時刻の品質を見ていなかった）。準正常（「)」）は使う（日の最高と同じ）。
 */
const usable = (r: WeatherRow): boolean => num(r.temp) != null && r.quality?.temp !== "insufficient";

/**
 * 今日の n 時の観測の状態（D1）：観測の行で気温あり → 在る、観測の行で気温が欠けか資料不足 → 無い、予報の行のまま（か行が無い）→ まだ。
 * ただし「まだ」でも、あとの時刻の観測がもう在る（n 時だけ抜けた）か、今日の観測の取り直しが n 時から ARRIVE_WITHIN_MS 過ぎて成功しても
 * 観測にならないなら、無い。
 */
export function todayHourState(rows: readonly WeatherRow[], date: string, n: number, liveAt: number | null): HourState {
  const r = rows.find((x) => x.n === n);
  if (r && r.type !== "forecast") return usable(r) ? "here" : "none";
  if (rows.some((x) => x.n > n && x.type !== "forecast")) return "none";
  if (liveAt != null && liveAt >= atHour(date, n) + ARRIVE_WITHIN_MS) return "none";
  return "wait";
}

/**
 * 1〜T 時の最高（構想書 3 章）：その日の 1〜T 時の毎正時の観測が全部そろったときだけ作る。1 つでも無いならその側は無い、無いが無く
 * まだが 1 つでもあれば、まだ。相手を見ずに作る（欠けた時刻を両側から外してそろえない）。
 */
export function upToTMax(station: string, date: string, today: string, T: number, hours: RawHours, liveAt: number | null, readAt: number): Got {
  if (!hours.requested) return miss("refused", "notAsked");
  if (date > today) return miss("refused", "futureDay");
  if (T < 1) return miss("none", "noT");
  if (hours.state === "outside") return miss("none", "outside");
  if (hours.state === "error") return miss("none", "failed");
  if (hours.state === "empty") return hours.coming ? miss("wait", "loading") : miss("none", "noHours");
  const want = Array.from({ length: T }, (_, i) => i + 1);
  const states = want.map((n) =>
    date === today ? todayHourState(hours.rows, date, n, liveAt) : ((r) => (r && r.type !== "forecast" && usable(r) ? "here" : "none"))(hours.rows.find((x) => x.n === n)),
  );
  // 無いのわけは、資料不足の時刻と、値の無い時刻を分けて言う（取れなかったと資料不足を同じ言い方にしない）。
  const isIns = (n: number) => ((r) => !!r && r.type !== "forecast" && num(r.temp) != null && r.quality?.temp === "insufficient")(hours.rows.find((x) => x.n === n));
  const missing = want.filter((n, i) => states[i] === "none" && !isIns(n));
  const thin = want.filter((n, i) => states[i] === "none" && isIns(n));
  if (missing.length || thin.length)
    return miss("none", "hoursMissing", { ...(missing.length ? { absent: missing } : {}), ...(thin.length ? { thin } : {}) });
  if (states.includes("wait")) return miss("wait", "hoursLate", { late: want.filter((_, i) => states[i] === "wait") });
  let v = -Infinity;
  for (const n of want) v = Math.max(v, num(hours.rows.find((x) => x.n === n)?.temp) ?? -Infinity);
  return {
    state: "ok",
    value: {
      meaning: { station, item: "max", quantity: "upToT", date, T },
      knowing: { v, digits: 1, kind: "fixed", how: "observed" },
      basis: { maker: makerOf(hours.rows.find((x) => x.n === T)), hours: want, readAt },
    },
  };
}
