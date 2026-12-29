// 今月の日ごとの値を残す（worker/src/dailyRecent.ts、12/23）。10分ごとの観測は手で作った形：気温は日ごとに決めた値で、
// 日の極値（maxTemp・minTemp、0時の観測に入る）は10分ごとの値より外側に置く（締めの前と後で値が違うことを見るため）。
import { describe, expect, it } from "vitest";
import { closingLimit } from "../shared/closing";
import type { TenDay } from "../shared/facts";
import type { Station, WeatherRow } from "../shared/types";
import { amedasKey } from "../worker/src/amedasArchive";
import { recordArrival } from "../worker/src/amedasArrival";
import { checkOpenMonth } from "../worker/src/dailyGaps";
import { ensureDailyRecentSchema, saveRecentDays } from "../worker/src/dailyRecent";
import { gzip } from "../worker/src/r2Files";
import { d1 } from "./d1";
import { fixture } from "./fixture";

const MIN = 60_000;
const H = 60 * MIN;
const jst = (s: string) => Date.parse(`${s}:00+09:00`);
const p2 = (n: number) => String(n).padStart(2, "0");

/** 10分ごとの観測：14:00 に peak、5:00 に low、ほかは 10℃。0:00 の観測は前の日の極値（±0.4）と24時間の雨を持つ。 */
const DAYS: Record<string, { peak: number; low: number }> = {
  "2026-12-19": { peak: 14, low: 5 },
  "2026-12-20": { peak: 15, low: 4 },
  "2026-12-21": { peak: 16, low: 3 },
  "2026-12-22": { peak: 18, low: 2 },
};
const prevDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 24 * H).toISOString().slice(0, 10);
/** 気象庁のファイルの今の中身：その時刻から DELAY 後に出る。gone の時刻は欠けている。 */
const DELAY = 6 * MIN;
function file(day: string, block: number, now: number, gone: string[] = []) {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < 18; i++) {
    const h = block + Math.floor(i / 6);
    const hm = `${p2(h)}:${p2((i % 6) * 10)}`;
    if (jst(`${day}T${hm}`) + DELAY > now || gone.includes(`${day}T${hm}`)) continue;
    const d = DAYS[day];
    const before = DAYS[prevDay(day)];
    out[`${day.replaceAll("-", "")}${hm.replace(":", "")}00`] = {
      temp: [hm === "14:00" ? d.peak : hm === "05:00" ? d.low : 10, 0],
      precipitation1h: [0.5, 0],
      sun1h: [0, 0],
      humidity: [60, 0],
      wind: [2, 0],
      normalPressure: [1015, 0],
      ...(hm === "00:00" && before ? { maxTemp: [before.peak + 0.4, 0], minTemp: [before.low - 0.4, 0], precipitation24h: [12, 0] } : {}),
    };
  }
  return out;
}

type Db = ReturnType<typeof d1>;
/** 気象庁の代わり。取りに行ったファイルの名前を asked に残す。 */
function jma(clock: () => number, gone: string[] = [], broken: () => boolean = () => false) {
  const asked: string[] = [];
  const get = async (url: string) => {
    const [, d, b] = /(\d{8})_(\d{2})\.json$/.exec(url)!;
    asked.push(`${d}_${b}`);
    if (broken()) return { ok: false, status: 503, text: async () => "" };
    const o = file(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, +b, clock(), gone);
    return Object.keys(o).length ? { ok: true, status: 200, text: async () => JSON.stringify(o) } : { ok: false, status: 404, text: async () => "" };
  };
  return { asked, get };
}
/** R2 の代わり：終わりから20分たった3時間のファイルだけがある（amedasArchive.ts の決まり）。 */
const bucket = (clock: () => number, cut = 0) => ({
  async put() {},
  async get(key: string) {
    for (const day of Object.keys(DAYS))
      for (let b = 0; b < 24; b += 3)
        if (key === amedasKey("74182", day, b) && jst(`${day}T${p2(b)}:00`) + 3 * H + 20 * MIN <= clock()) {
          const o = Object.fromEntries(Object.entries(file(day, b, clock())).slice(cut));
          const z = await gzip(new TextEncoder().encode(JSON.stringify(o)));
          return { arrayBuffer: async () => new Uint8Array(z).buffer as ArrayBuffer };
        }
    return null;
  },
});
type Saved = { date: string; provider: string; max: number | null; min: number | null; rain: number | null; row: WeatherRow; hours: WeatherRow[] | null; observed_to: string | null; fetched_at: string };
const all = async (db: Db): Promise<Saved[]> => {
  await ensureDailyRecentSchema(db);
  return db.raw.prepare("SELECT * FROM daily_recent ORDER BY date, provider").all().map((r) => ({ ...r, row: JSON.parse(r.row as string), hours: r.hours && JSON.parse(r.hours as string) }) as unknown as Saved);
};
const of = async (db: Db, date: string, provider = "JMA-recent") => (await all(db)).find((r) => r.date === date && r.provider === provider);

/** 5分ごとの起動を from から to まで回す（観測の届き → 日ごとの値）。日ごとの値のための取得だけを数える。 */
async function runs(db: Db, from: string, to: string, o: { r2?: boolean; cut?: number; gone?: string[]; broken?: (t: number) => boolean } = {}) {
  let t = jst(from);
  const clock = () => t;
  const arrival = jma(clock, o.gone);
  const mine = jma(clock, o.gone, () => !!o.broken?.(t));
  let errors = 0;
  for (; t <= jst(to); t += 5 * MIN) {
    await recordArrival(db, t, arrival.get, clock);
    await saveRecentDays(db, o.r2 === false ? null : bucket(clock, o.cut), t, mine.get).catch((e) => {
      if (!o.broken) throw e;
      errors++;
    });
  }
  return { asked: mine.asked, errors };
}

describe("昨日と今日ここまで", () => {
  it("正時の観測が読めた回にだけ作り直し、今日の最高は下限・最低は上限、雨は「まだ」で、1時間ごとの行を持つ", async () => {
    const db = d1();
    await runs(db, "2026-12-21T14:00", "2026-12-21T15:30");
    const r = (await of(db, "2026-12-21"))!;
    expect([r.max, r.min, r.rain]).toEqual([16, 3, null]);
    expect([closingLimit(r.row, "max"), closingLimit(r.row, "min"), r.row.quality.rain]).toEqual(["lower", "upper", "missing"]);
    expect(r.hours!.map((h) => h.n)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    // 15時の観測が読めた最初の回（15:10）に作った。そのあとの回は作り直していない。
    expect(r.fetched_at).toBe(new Date(jst("2026-12-21T15:10")).toISOString());
    expect(r.observed_to).toBe(new Date(jst("2026-12-21T15:00")).toISOString());
    // 初めての回なので、昨日も作る（締まっている）。
    expect((await of(db, "2026-12-20"))!.max).toBe(15.4);
  });

  it("0時の観測が入るまで、昨日は締まっていない印のまま。入ったら日の極値になり、今日の行はまだ作らない", async () => {
    const db = d1();
    await runs(db, "2026-12-21T22:55", "2026-12-22T00:05");
    const before = (await of(db, "2026-12-21"))!;
    expect([before.max, before.min, closingLimit(before.row, "max"), closingLimit(before.row, "min")]).toEqual([16, 3, "lower", "upper"]);
    await runs(db, "2026-12-22T00:10", "2026-12-22T00:55");
    const after = (await of(db, "2026-12-21"))!;
    expect([after.max, after.min, after.rain, closingLimit(after.row, "max"), closingLimit(after.row, "min")]).toEqual([16.4, 2.6, 12, null, null]);
    expect(after.hours!.at(-1)).toMatchObject({ n: 24, date: "2026-12-21" });
    // 10分ごとの気温（144 個、24 時は次の日の 0 時の記録）と、日の極値。締めの前の行には、極値が無い。
    const ten = (r: Saved) => JSON.parse((r as unknown as { ten: string }).ten) as TenDay;
    expect([ten(before).temps.length, ten(before).temps[143], ten(before).min]).toEqual([144, null, null]);
    expect([ten(after).temps[143], ten(after).temps[29], ten(after).min]).toEqual([10, 3, { v: 2.6, at: null }]);
    expect(await of(db, "2026-12-22")).toBeUndefined();
    await runs(db, "2026-12-22T01:00", "2026-12-22T01:15");
    expect((await of(db, "2026-12-22"))!.hours!.map((h) => h.n)).toEqual([1]);
  });

  it("0時の観測が欠けたままなら、昨日は下限・上限のまま残す（確定にしない）。4時からは昨日を取り直さない", async () => {
    const db = d1();
    const gone = ["2026-12-22T00:00"];
    await runs(db, "2026-12-21T22:55", "2026-12-22T03:55", { gone });
    const r = (await of(db, "2026-12-21"))!;
    expect([r.max, closingLimit(r.row, "max"), closingLimit(r.row, "min")]).toEqual([16, "lower", "upper"]);
    const { asked } = await runs(db, "2026-12-22T04:00", "2026-12-22T06:00", { gone, r2: false });
    expect(asked.filter((a) => a.startsWith("20261221"))).toEqual([]);
  });

  it("0時の締めが入っていても、途中の観測が欠けていれば3時まで取り直し、あとから出た観測が入る", async () => {
    const db = d1();
    const gone = ["2026-12-21T23:30"];
    await runs(db, "2026-12-21T22:55", "2026-12-22T01:55", { gone, r2: false });
    const quality = async () => {
      const q = (await of(db, "2026-12-21"))!.row.quality;
      return `最高 ${q.max}・気温 ${q.temp}`;
    };
    expect(await quality()).toBe("最高 normal・気温 partial");
    await runs(db, "2026-12-22T02:00", "2026-12-22T02:30", { r2: false });
    expect(await quality()).toBe("最高 normal・気温 normal");
  });

  it("夜のあいだ止まっていても、動き出した最初の回に昨日を締まった値で作り直す（使った観測は0時まで）", async () => {
    const db = d1();
    await runs(db, "2026-12-21T19:55", "2026-12-21T21:15");
    await runs(db, "2026-12-22T06:30", "2026-12-22T06:30");
    const r = (await of(db, "2026-12-21"))!;
    expect([r.max, closingLimit(r.row, "max"), r.observed_to]).toEqual([16.4, null, new Date(jst("2026-12-22T00:00")).toISOString()]);
  });

  it("取得に失敗した回は何も書かず、次の回にやり直す", async () => {
    const db = d1();
    await runs(db, "2026-12-21T14:00", "2026-12-21T14:55");
    const was = await all(db);
    const bad = await runs(db, "2026-12-21T15:00", "2026-12-21T15:15", { broken: () => true });
    expect(bad.errors).toBe(2); // 15:10 と 15:15
    expect(await all(db)).toEqual(was);
    await runs(db, "2026-12-21T15:20", "2026-12-21T15:20");
    expect((await of(db, "2026-12-21"))!.hours).toHaveLength(15);
  });

  it("R2 の控えに時刻の欠けがあれば使わず、気象庁から読む", async () => {
    const db = d1();
    const { asked } = await runs(db, "2026-12-21T14:00", "2026-12-21T14:10", { cut: 1 });
    expect(asked).toContain("20261221_09");
    expect((await of(db, "2026-12-21"))!.min).toBe(3);
  });

  it("気象庁への取得は1日32回（R2 の控えが使えないと116回）", async () => {
    for (const [r2, n] of [[true, 32], [false, 116]] as const) {
      const db = d1();
      await runs(db, "2026-12-20T22:00", "2026-12-20T23:55", { r2 });
      expect((await runs(db, "2026-12-21T00:00", "2026-12-21T23:55", { r2 })).asked).toHaveLength(n);
    }
  });

  it("120日より古い行だけを消す", async () => {
    const db = d1();
    await ensureDailyRecentSchema(db);
    const add = db.raw.prepare("INSERT INTO daily_recent (station, date, provider, row, fetched_at) VALUES ('47893', ?, 'JMA', '{}', '')");
    for (const d of ["2026-08-22", "2026-08-23"]) add.run(d); // 12/21 の121日前・120日前
    await runs(db, "2026-12-21T14:00", "2026-12-21T14:10");
    expect((await all(db)).filter((r) => r.provider === "JMA").map((r) => r.date)).toEqual(["2026-08-23"]);
  });
});

describe("前の日まで（今月の点検が読むページ）", () => {
  const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
  const page = (ok: boolean) => async () => ({ ok, status: ok ? 200 : 503, text: async () => fixture("daily.html") });

  it("点検が読んだ行を前の日まで残し、終わった月の表には入れない。取得は1回のまま", async () => {
    const db = d1();
    let n = 0;
    const get = async () => (n++, page(true)());
    const at = Date.parse("2025-11-20T00:10:00Z");
    await checkOpenMonth(db, [KOCHI], at, get);
    await checkOpenMonth(db, [KOCHI], at + 5 * MIN, get);
    expect(n).toBe(1);
    const rows = await all(db);
    expect(rows.map((r) => r.date)).toEqual(Array.from({ length: 19 }, (_, i) => `2025-11-${p2(i + 1)}`));
    expect(rows.every((r) => r.provider === "JMA" && r.observed_to === null && r.max === r.row.max && typeof r.max === "number")).toBe(true);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM daily_history").get()).toEqual({ n: 0 });
  });

  it("月の変わり目：1日・2日の点検は、まだ前の月のページの行を残す", async () => {
    const seen: string[][] = [];
    for (const day of ["2025-12-01", "2025-12-02"]) {
      const db = d1();
      await checkOpenMonth(db, [KOCHI], Date.parse(`${day}T00:10:00Z`), page(true));
      const dates = (await all(db)).map((r) => r.date);
      seen.push([dates[0], dates.at(-1)!]);
    }
    expect(seen).toEqual([["2025-11-01", "2025-11-30"], ["2025-11-01", "2025-11-30"]]);
  });

  it("ページが読めなかった日は、前に残した行を消さない", async () => {
    const db = d1();
    const at = Date.parse("2025-11-20T00:10:00Z");
    await checkOpenMonth(db, [KOCHI], at, page(true));
    const was = await all(db);
    await checkOpenMonth(db, [KOCHI], at + 24 * H, page(false));
    expect(await all(db)).toEqual(was);
  });

  it("同じ日のページの行と速報の行は、混ぜずに両方残る", async () => {
    const db = d1();
    await runs(db, "2026-12-21T14:00", "2026-12-21T14:10");
    const html = fixture("daily.html");
    await checkOpenMonth(db, [KOCHI], jst("2026-12-21T14:10"), async () => ({ ok: true, status: 200, text: async () => html }));
    // 見本は11月の30日分なので、12月のページとしては日がそろう（前の日の12/20まで）。
    expect((await all(db)).filter((r) => r.date === "2026-12-20").map((r) => r.provider)).toEqual(["JMA", "JMA-recent"]);
  });
});
