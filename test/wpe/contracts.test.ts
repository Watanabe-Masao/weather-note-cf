// 取得の契約と、未登録の取得経路の見張り（外部レビュー第2回 R2-05、承認の注意①「不適切な変更を加えたとき CI が確実に止める」）。
// 正常なコードで通ることと、わざと壊した変更で止まることの両方を確かめる。わざとの変更は7つ（注意①の表）：
//   ① 新しい気象 API を足す         → 外へ出る場所の一覧に無い識別子（outbound）
//   ② 今の API の取得項目を足す     → コードが読む欄と契約の差（fieldDiff）
//   ③ 取得した値の単位を変える       → 許容範囲・打ち切りの上限から外れる（valueViolations）
//   ④ 観測の間隔を変える             → 時間の区切りと合わない（grainViolations）
//   ⑤ 正本を選ぶ条件を変える         → 影響をたどる道具が、変数・演算・使っている所を出す（impactOf）
//   ⑥ 欠測の補い方を変える           → 同じく影響を出す（補いのコードも取得の仕様の select に入っている）
//   ⑦ 今の取得の入口を迂回する       → 別の関数からの fetch が、一覧に無い識別子になる（outbound）
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { SOURCES, sourceOf } from "../../shared/wpe/vars";
import { valOfItem } from "../../shared/wpe/series";
import { aggregateRecentDay, parseLivePoint, type PointData } from "../../worker/src/amedas";
import { parseTable } from "../../worker/src/jma-tables";
import { forecastUrl, normalizeForecast } from "../../worker/src/open-meteo";
import { rewriteList, unexplainedGrowth } from "../support/ratchetWhy";
import { ratchet } from "./calcSites";
import { contractFields, fieldDiff, grainViolations, READERS, readFile, valueViolations } from "./contracts";
import { impactOf } from "./impact";
import { allOutSites, outCounts, type OutListed, outSitesIn, usesOf } from "./outbound";

const LIST = join(__dirname, "outbound.json");
const listed = (): Record<string, OutListed> => JSON.parse(readFileSync(LIST, "utf8"));
const fx = (name: string) => readFileSync(join(__dirname, "..", "fixtures", name), "utf8");
const src = (id: string) => sourceOf(id)!;

/** 決まった fixture を、取得のコードで行に直したもの（取得元ごと）。 */
const ROWS: Record<string, () => WeatherRow[]> = {
  "jma.daily": () => parseTable(fx("daily.html")).map((r) => ({ ...r, date: `2025-11-${String(r.n).padStart(2, "0")}`, type: "actual", provider: "JMA" }) as WeatherRow),
  "jma.hourly": () => parseTable(fx("hourly.html"), true).map((r) => ({ ...r, date: "2025-11-01", type: "actual", provider: "JMA" }) as WeatherRow),
  "jma.amedas": () => parseLivePoint(JSON.parse(fx("current-observations.json")) as PointData, "2026-11-08").rows,
  "jma.amedas.daily": () => [aggregateRecentDay({ ...(JSON.parse(fx("current-observations.json")) as PointData), ...(JSON.parse(fx("midnight-observations.json")) as PointData) }, "2026-11-08").daily],
  "open-meteo": () => normalizeForecast(JSON.parse(fx("forecast.json"))).hourlyRows,
};

describe("外へ出る場所の一覧（R2-05：未登録の取得経路）", () => {
  if (process.env.WPE_WRITE)
    it("一覧を書き直す（新しい識別子は use: new。人が取得の仕様の id か outside に変え、why を書く）", () => {
      const old = existsSync(LIST) ? listed() : {};
      const now = outCounts(allOutSites());
      const out = rewriteList<OutListed>(old, now, (_, n) => ({ use: "new", n }));
      writeFileSync(LIST, `${JSON.stringify(out, null, 2)}\n`);
    });

  it("一覧に無い場所・数が増えた場所・未分類（new）が無い", () => {
    const r = ratchet(listed(), outCounts(allOutSites()));
    const unclassified = Object.entries(listed()).filter(([, v]) => usesOf(v).includes("new") || !v.why).map(([k]) => k);
    const msg = "外へ取りに行く場所が増えた。気象の取得なら shared/wpe/vars.ts の SOURCES に登録し、WPE_WRITE=1 で test/wpe/outbound.json を書き直して use に取得元の id を書く（WPE の外なら outside と理由）";
    expect({ added: r.added, grown: r.grown, unclassified }, msg).toEqual({ added: [], grown: [], unclassified: [] });
  });

  it("増えた場所には新しいわけを書く（前のわけのまま通さない）", () => {
    expect(unexplainedGrowth(listed())).toEqual([]);
  });

  it("一覧の use は、取得の仕様の id か outside。取得の仕様の入口（code.entry）と一覧が食い違わない", () => {
    const ids = new Set(SOURCES.map((s) => s.id));
    for (const [k, v] of Object.entries(listed())) for (const u of usesOf(v)) expect(u === "outside" || ids.has(u), `${k} → ${u}`).toBe(true);
    for (const s of SOURCES) {
      const mine = Object.entries(listed()).filter(([, v]) => usesOf(v).includes(s.id)).map(([k]) => k.split("#")[0]);
      // 入口に書いたファイルには、その取得元として登録した場所がある。登録した場所のファイルは、入口に書いてある。
      for (const f of s.code.entry) expect(mine, `${s.id} の入口 ${f} に、一覧の場所が無い`).toContain(f);
      for (const f of mine) expect(s.code.entry, `${f} は ${s.id} の入口に無い`).toContain(f);
    }
  });

  it("① わざと新しい気象 API を足すと止まる", () => {
    const text = `${readFile("worker/src/jma-tables.ts")}\nexport async function fetchCloud() { return fetch("https://api.example-weather.test/v1/cloud"); }\n`;
    const now = outCounts(outSitesIn("worker/src/jma-tables.ts", text));
    const r = ratchet(listed(), { ...outCounts(allOutSites()), ...now });
    expect(r.added).toEqual(["worker/src/jma-tables.ts#fetchCloud:fetch", "worker/src/jma-tables.ts#fetchCloud:host:api.example-weather.test"]);
  });

  it("⑧ 共通のコード（shared）から、fetch を渡して外へ取りに行く（第5回 R5-02 で見つけた形）も止まる", () => {
    // 今ある物：見張りが予報の記録の zip を HEAD で確かめる（引数の既定値が fetch）。一覧に理由つきで載っている
    expect(Object.keys(listed())).toEqual(expect.arrayContaining(["shared/healthJudge.ts#checkImport:alias", "shared/healthJudge.ts#recordZipUrl:host:raw.githubusercontent.com"]));
    const text = `${readFile("shared/normals.ts")}\nexport const pull = (get: typeof fetch = fetch) => get("https://api.example-weather.test/v1");\nexport const pull2 = () => window["fetch"]("https://x.example.test/");\n`;
    const r = ratchet(listed(), { ...outCounts(allOutSites()), ...outCounts(outSitesIn("shared/normals.ts", text)) });
    expect([...r.added].sort()).toEqual(["shared/normals.ts#pull2:fetch", "shared/normals.ts#pull2:host:x.example.test", "shared/normals.ts#pull:alias", "shared/normals.ts#pull:host:api.example-weather.test"].sort());
  });

  it("⑦ わざと今の取得の入口を迂回する（別の関数から同じ提供元へ取りに行く）と止まる", () => {
    const text = `${readFile("worker/src/index.ts")}\nasync function quick(day: string) { return fetch(\`https://www.data.jma.go.jp/obd/stats/etrn/view/hourly_s1.php?day=\${day}\`); }\n`;
    const r = ratchet(listed(), { ...outCounts(allOutSites()), ...outCounts(outSitesIn("worker/src/index.ts", text)) });
    expect(r.added).toEqual(["worker/src/index.ts#quick:fetch", "worker/src/index.ts#quick:host:www.data.jma.go.jp"]);
    // 同じ関数の中で、もう1回取りに行っても止まる（数が増える）
    const again = readFile("worker/src/jma-tables.ts").replace("export async function fetchHourlyDay(station: Station, day: string, signal?: AbortSignal) {", "export async function fetchHourlyDay(station: Station, day: string, signal?: AbortSignal) {\n  await fetch(tableUrl(station, 2026, 1, 1));");
    expect(ratchet(listed(), { ...outCounts(allOutSites()), ...outCounts(outSitesIn("worker/src/jma-tables.ts", again)) }).grown).toEqual(["worker/src/jma-tables.ts#fetchHourlyDay:fetch"]);
  });
});

describe("取得のコードが読む欄と契約（R2-05）", () => {
  it("取得の入口のある取得元は、どれも読む欄の集め方（READERS）を持つ", () => {
    const covered = new Set(Object.keys(READERS).flatMap((k) => k.split("+")));
    for (const s of SOURCES.filter((x) => x.code.entry.length)) expect(covered.has(s.id), s.id).toBe(true);
  });

  it.each(Object.entries(READERS))("%s：コードが読む欄 ＝ 契約の欄（変数にした欄＋していない欄）", (ids, r) => {
    const cs = ids.split("+").map(src);
    expect(fieldDiff(r.read(readFile(r.file), r.file), cs)).toEqual({ extra: [], missing: [] });
  });

  it("② わざと今の API の取得項目を足すと止まる", () => {
    const r = READERS["jma.amedas+jma.amedas.daily"];
    const text = readFile(r.file).replace('pressure: "normalPressure",', 'pressure: "normalPressure",\n  dew: "dewPoint",');
    expect(fieldDiff(r.read(text, r.file), [src("jma.amedas"), src("jma.amedas.daily")]).extra).toEqual(["dewPoint"]);
    const om = READERS["open-meteo"];
    const t2 = readFile(om.file).replace('  cover: "cloud_cover",', '  cover: "cloud_cover",\n  cape: "cape",');
    expect(fieldDiff(om.read(t2, om.file), [src("open-meteo")]).extra).toEqual(["cape"]);
    expect(contractFields([src("jma.amedas")])).toContain("visibility");
  });
});

describe("行に直した値と時刻が契約どおり（R2-05）", () => {
  it.each(Object.keys(ROWS))("%s：決まった fixture の値は許容範囲と打ち切りの中、時刻は区切りどおり", (id) => {
    const rows = ROWS[id]();
    expect(rows.length).toBeGreaterThan(0);
    expect(valueViolations(rows, src(id))).toEqual([]);
    expect(grainViolations(rows, src(id))).toEqual([]);
  });

  it("③ わざと取得した値の単位を変えると止まる（視程を m のまま・気圧を Pa に・気温を K に）", () => {
    const rows = ROWS["jma.amedas"]();
    const m = rows.map((r) => ({ ...r, visibility: typeof r.visibility === "number" ? r.visibility * 1000 : r.visibility }));
    expect(valueViolations(m, src("jma.amedas")).some((x) => x.includes("hour.visibility"))).toBe(true);
    const pa = rows.map((r) => ({ ...r, pressure: typeof r.pressure === "number" ? r.pressure * 100 : r.pressure }));
    expect(valueViolations(pa, src("jma.amedas")).some((x) => x.includes("hour.pressure"))).toBe(true);
    const k = ROWS["jma.daily"]().map((r) => ({ ...r, max: typeof r.max === "number" ? r.max + 273.15 : r.max }));
    expect(valueViolations(k, src("jma.daily")).some((x) => x.includes("day.max"))).toBe(true);
  });

  it("換算のある項目（Open-Meteo の日射 W/m² → hour.radiation MJ/㎡）：系列にするときに1回だけ換算する。わざと kW/m² や MJ のまま入れると許容範囲で止まる", () => {
    // 決まった fixture には日射が無いので、同じ応答に shortwave_radiation（W/m²）を足して行に直す
    const json = JSON.parse(fx("forecast.json"));
    json.hourly.shortwave_radiation = (json.hourly.time as string[]).map((t) => (+t.slice(11, 13) === 12 ? 500 : 0));
    const rows = normalizeForecast(json).hourlyRows;
    expect(valueViolations(rows, src("open-meteo"))).toEqual([]);
    const r = rows.find((x) => x.solar === 500)!;
    const v = valOfItem(r, "open-meteo", "hour.radiation");
    expect(v).toMatchObject({ unit: "MJ/㎡", src: "Open-Meteo" });
    expect("v" in v && v.v).toBeCloseTo(1.8, 12); // 500 W/m² × 3600 s ÷ 10⁶
    // 換算の無い項目は欄をそのまま読む
    expect(valOfItem(r, "open-meteo", "hour.temp")).toMatchObject({ v: r.temp, unit: "℃" });
    // わざと単位を取り違える：W/m² を 1000 倍（mW）にすると、換算後に許容範囲（0〜5 MJ/㎡）を超えて止まる
    const wrong = rows.map((x) => ({ ...x, solar: typeof x.solar === "number" ? (x.solar as number) * 1000 : x.solar }));
    expect(valueViolations(wrong, src("open-meteo")).some((x) => x.includes("hour.radiation"))).toBe(true);
    expect(() => valOfItem(r, "open-meteo", "hour.rainHour")).toThrow();
  });

  it("契約に書いていない換算は無い：行の値＝提供元の値 ×（行に直すときの換算の係数、無ければ 1）。Open-Meteo とアメダス（12/6 渡辺さん）", () => {
    const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
    // Open-Meteo：応答の時別の配列と、行に直した値
    const json = JSON.parse(fx("forecast.json"));
    json.hourly.visibility = (json.hourly.time as string[]).map((_t, i) => [24140, 8000, 15550][i % 3]);
    const rows = normalizeForecast(json).hourlyRows;
    const om = src("open-meteo");
    const bad: string[] = [];
    rows.forEach((r, i) => {
      for (const item of om.items) {
        const raw = (json.hourly[item.field] as (number | null)[] | undefined)?.[i];
        if (typeof raw !== "number") continue;
        const row = item.convert?.at === "row" ? item.convert : undefined;
        const key = item.convert?.at === "series" ? item.convert.row : item.var.slice(item.var.indexOf(".") + 1);
        let want = raw * (row?.factor ?? 1);
        if (item.censored?.bound === "atLeast") want = Math.min(item.censored.at, want); // 打ち切り
        // 視程は 0.1 km に丸める（記録して保留）。それ以外は同じ数
        const tol = item.var === "hour.visibility" ? 0.05 + 1e-9 : 1e-9;
        if (typeof r[key] !== "number" || !close(r[key] as number, want, tol)) bad.push(`${item.var} ${i}：行 ${String(r[key])}、提供元 ${raw} → ${want}`);
      }
    });
    expect(bad).toEqual([]);
    // アメダス：最初の時刻の値
    const pt = JSON.parse(fx("current-observations.json")) as PointData;
    const k = Object.keys(pt).sort()[0];
    const r = parseLivePoint(pt, "2026-11-08").rows.find((x) => x.n === 21)!;
    for (const item of src("jma.amedas").items) {
      const raw = (pt[k] as unknown as Record<string, [number | null, number] | undefined>)[item.field]?.[0];
      if (typeof raw !== "number") continue;
      const want = raw * (item.convert?.at === "row" ? item.convert.factor : 1);
      expect(r[item.var.slice(item.var.indexOf(".") + 1)], item.var).toBeCloseTo(want, 9);
    }
    // わざと換算を契約から外すと止まる（日照の秒→時間）
    const noSun = { ...om, items: om.items.map((i) => (i.var === "hour.sun" ? { var: i.var, field: i.field } : i)) };
    const sunItem = noSun.items.find((i) => i.var === "hour.sun")!;
    const j = rows.findIndex((x) => typeof x.sun === "number" && (x.sun as number) > 0);
    expect(j).toBeGreaterThanOrEqual(0);
    expect(close(rows[j].sun as number, json.hourly[sunItem.field][j] * 1, 1e-9)).toBe(false);
  });

  it("時別の並びは日付をまたいでも続く：23時 → 24時 → 翌1時は通り、23時 → 翌2時は抜けとして止まる（12/2 渡辺さん）", () => {
    const row = (date: string, n: number) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {} }) as WeatherRow;
    const c = src("jma.hourly");
    expect(grainViolations([row("2026-12-01", 23), row("2026-12-01", 24), row("2026-12-02", 1), row("2026-12-02", 2)], c)).toEqual([]);
    expect(grainViolations([row("2026-12-01", 23), row("2026-12-02", 2)], c)).toHaveLength(1);
    expect(grainViolations([row("2026-12-01", 22), row("2026-12-01", 23), row("2026-12-02", 1)], c)).toHaveLength(1);
  });

  it("取りに行く URL に、契約の指定（単位など）が入る：Open-Meteo の風速は m/s（値の範囲では km/h の取り違えを見逃す）", () => {
    const st = { blockNo: "47893", name: "高知", lat: 33.567, lon: 133.548 } as unknown as Parameters<typeof forecastUrl>[0];
    const url = forecastUrl(st);
    for (const q of src("open-meteo").request ?? []) expect(url, q).toContain(q);
    expect(src("open-meteo").request).toContain("wind_speed_unit=ms");
    // わざと外すと止まる
    const broken = url.replace("wind_speed_unit=ms", "wind_speed_unit=kmh");
    expect((src("open-meteo").request ?? []).every((q) => broken.includes(q))).toBe(false);
  });

  it("④ わざと観測の間隔を変えると止まる（時別を2時間ごとに・日別を1日おきに）", () => {
    const h = ROWS["jma.hourly"]().filter((r) => r.n % 2 === 0);
    expect(grainViolations(h, src("jma.hourly")).length).toBeGreaterThan(0);
    const d = ROWS["jma.daily"]().filter((r) => r.n % 2 === 1);
    expect(grainViolations(d, src("jma.daily")).length).toBeGreaterThan(0);
  });
});

describe("第3回 R3-11：決まった入力を行に直した期待値（許容範囲では見逃す変換の誤りを止める）", () => {
  it("アメダス：風速 1.0 m/s・気温 14.0℃・湿度 72%・海面気圧 1029.0 hPa・視程 20000 m → 20 km（21時）", () => {
    const r = ROWS["jma.amedas"]().find((x) => x.n === 21)!;
    expect(r).toMatchObject({ wind: 1, temp: 14, humidity: 72, pressure: 1029, visibility: 20 });
  });
  it("アメダス：わざと風速 5 m/s を入れると 5 m/s のまま（km/h に直すと 18 になり、許容範囲 0〜80 には入るが期待値で止まる）", () => {
    const pt = JSON.parse(fx("current-observations.json")) as PointData;
    const k = Object.keys(pt).sort()[0];
    const mod = { ...pt, [k]: { ...pt[k], wind: [5, 0] } } as PointData;
    const r = parseLivePoint(mod, "2026-11-08").rows.find((x) => x.n === 21)!;
    expect(r.wind).toBe(5);
    expect(valueViolations([{ ...r, wind: 18 }], src("jma.amedas"))).toEqual([]); // 許容範囲だけでは見逃す
  });
  it("Open-Meteo：12時の 気温 18.6℃・風速 1.52 m/s・気圧 1029.3 hPa・日照 3600 秒 → 1 時間", () => {
    const rows = ROWS["open-meteo"]();
    const r = rows.find((x) => x.date === "2026-11-08" && x.temp === 18.6)!;
    expect([r.wind, r.pressure, r.sun]).toEqual([1.52, 1029.3, 1]);
    expect(rows.some((x) => x.date === "2026-11-08" && x.sun === 1)).toBe(true);
  });
  it("気象庁の表：数は表の文字のまま（倍率をかけない）", () => {
    for (const id of ["jma.daily", "jma.hourly"]) {
      const rows = ROWS[id]();
      for (const item of src(id).items) {
        const key = item.var.slice(item.var.indexOf(".") + 1);
        for (const r of rows) {
          const v = r[key];
          if (typeof v !== "number" || !/\d/.test(String(r.raw[key] ?? ""))) continue; // 「--」（現象なし）などは数でない
          expect(Number(String(r.raw[key]).replace(/[^\d.-]/g, "")), `${id} ${key} ${r.n}`).toBe(v);
        }
      }
    }
  });
});

describe("正本の選び方・欠測の補い方の変更（R2-05：下流への影響）", () => {
  it("⑤ 正本を選ぶ条件（src/data/authority.ts）を変えると、時別の変数とそれを使う演算・組み合わせ・使っている所が出る", () => {
    const im = impactOf(["src/data/authority.ts"]);
    expect(im.vars.map((v) => v.id)).toEqual(expect.arrayContaining(["hour.temp", "hour.rain", "hour.visibility", "day.max"]));
    expect(im.ops.map((o) => o.name)).toEqual(expect.arrayContaining(["hour.mean@4", "hour.median@4", "standing.stats@2", "series.features@4"]));
    expect(im.recipes.map((r) => r.name)).toEqual(["recipe.wetCool@4", "recipe.rainCool@1"]);
    expect(im.users).toEqual(expect.arrayContaining(["src/hourAverage.ts"]));
  });

  it("⑥ 欠測の補い方（src/data/store.ts の速報で埋める・予報が日射を貸す）を変えても、同じく出る", () => {
    const im = impactOf(["src/data/store.ts"]);
    expect(im.vars.length).toBe(new Set(SOURCES.flatMap((s) => s.items.map((i) => i.var))).size);
    expect(im.ops.map((o) => o.name)).toEqual(expect.arrayContaining(["hour.mean@4", "standing.stats@2"]));
  });
});
