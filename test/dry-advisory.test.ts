// 乾燥注意報の仮説の記録（worker/src/dryAdvisoryWatch.ts・shared/dryAdvisory.ts）：注意報の出ていた日、予想の値の読み、実際の値、判定。
import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates";
import { type DryAdvisoryDay, dryAdvisorySummary } from "../shared/dryAdvisory";
import { gzipSync } from "node:zlib";
import type { Bucket } from "../worker/src/r2Archive";
import { ensureDailyRecentSchema } from "../worker/src/dailyRecent";
import { advisedOn, dryAdvisoryState, expectedDryness, runDryAdvisory } from "../worker/src/dryAdvisoryWatch";
import { ensureWarningSchema } from "../worker/src/warningArchive";
import { ensureWarningOutlookSchema } from "../worker/src/warningOutlook";
import { d1 } from "./d1";

const DAY = "2027-01-10";
const at = (h: string, d = DAY) => `${d}T${h}:00+09:00`;
/** 実物（2026-11-25 の VPWP50）の並びのまま、値だけを入れた物。 */
const outlook = (city: string, e: string, m: string) => {
  const cell = (id: number, type: string, v: string) => (v ? `<jmx_eb:Humidity description="${v}パーセント" refID="${id}" type="${type}" unit="%">${v}</jmx_eb:Humidity>` : `<jmx_eb:Humidity condition="値なし" refID="${id}" type="${type}" unit="%"/>`);
  return `<Report><TimeSeriesInfo><TimeDefines><TimeDefine timeId="1">\n<DateTime>${at("00:00")}</DateTime></TimeDefine><TimeDefine timeId="2">\n<DateTime>${at("00:00", addDays(DAY, 1))}</DateTime></TimeDefine></TimeDefines>
<Item><Kind><Property><Type>乾燥危険度</Type></Property></Kind><Kind><Property><Type>乾燥</Type><HumidityPart><Base>${cell(1, "実効湿度", e)}${cell(2, "実効湿度", "77")}</Base></HumidityPart><HumidityPart><Base>${cell(1, "最小湿度", m)}${cell(2, "最小湿度", "66")}</Base></HumidityPart></Property></Kind><Area><Name>市</Name><Code>${city}</Code></Area></Item></TimeSeriesInfo></Report>`;
};
const warning = (h: string, kind: string, status: string, d = DAY) => `<Report><Head><ReportDateTime>${at(h, d)}</ReportDateTime></Head><Body><Warning type="気象警報・注意報（市町村等）"><Item><Kind><Name>${kind}</Name><Code>21</Code><Status>${status}</Status></Kind><Area><Name>高知市</Name><Code>3920100</Code></Area></Item></Warning></Body></Report>`;

describe("乾燥注意報の仮説の記録", () => {
  it("昼の 3 時間以上出ていた日だけを、注意報の日にする", () => {
    const on = (...s: [string, boolean][]) => advisedOn(DAY, s.map(([h, o]) => ({ at: at(h), on: o })));
    expect([on(["04:00", true]), on(["04:00", true], ["11:59", false]), on(["15:00", true]), on(["15:01", true]), on(["04:00", true], ["12:00", false]), on()]).toEqual([true, false, true, false, true, false]);
  });
  it("予想の値は、高知市のその日の欄だけから読む。値なしは null", () => {
    expect(expectedDryness(outlook("3920100", "58", "35"), DAY)).toEqual({ effective: 58, minimum: 35 });
    expect(expectedDryness(outlook("3920100", "", ""), DAY)).toBeNull();
    expect(expectedDryness(outlook("3920200", "58", "35"), DAY)).toBeNull();
    expect(expectedDryness(outlook("3920100", "58", "35"), addDays(DAY, 5))).toBeNull();
  });
  it("注意報の日の予想と実際を並べ、実際の値は表に出てから入れる。同じ日を 2 度数えない", async () => {
    const db = d1();
    await ensureWarningSchema(db);
    await ensureWarningOutlookSchema(db);
    await ensureDailyRecentSchema(db);
    const put = (id: string, h: string, xml: string, d = DAY) => db.prepare("INSERT INTO warning_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, 'VPWW53', '390000', '', ?, '', '', ?)").bind(id, at(h, d), xml).run();
    await put("a", "16:00", warning("16:00", "雷注意報", "発表", "2027-01-01"), "2027-01-01");
    await put("b", "04:00", warning("04:00", "乾燥注意報", "発表"));
    await put("c", "20:00", warning("20:00", "乾燥注意報", "解除"));
    await db.prepare("INSERT INTO warning_outlook_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml_bytes, gz_bytes, r2_key) VALUES ('o', 'VPWP50', '390000', '', ?, '', '', 1, 1, 'k')").bind(at("05:00")).run();
    const gz = new Uint8Array(gzipSync(outlook("3920100", "58", "35")));
    const bucket = { get: async () => ({ arrayBuffer: async () => gz.slice().buffer }), put: async () => {} } as unknown as Bucket;
    const now = Date.parse(at("03:10", addDays(DAY, 1)));
    await runDryAdvisory(db, bucket, now);
    expect(await dryAdvisoryState(db)).toMatchObject({ status: "checking", days: 1, reached: 0, missed: 0, latest: { date: DAY, expected: { effective: 58, minimum: 35 }, actual: null } });
    for (let i = 0; i <= 10; i++) {
      const date = addDays(DAY, -i);
      await db.prepare("INSERT INTO daily_recent (station, date, provider, row, fetched_at) VALUES ('47893', ?, 'JMA', ?, '')").bind(date, JSON.stringify({ date, n: 0, type: "actual", humidity: 62, humidityMin: 38, quality: {} })).run();
    }
    await runDryAdvisory(db, bucket, now + 86_400_000);
    await runDryAdvisory(db, bucket, now + 2 * 86_400_000);
    expect(await dryAdvisoryState(db)).toMatchObject({ days: 1, reached: 0, missed: 1, expectedOnly: 1, unknown: 0 });
  });
  it("VPWW53 が長く無いときは、出ていないとは記録せずに止まる", async () => {
    const db = d1();
    await expect(runDryAdvisory(db, undefined, Date.parse(at("03:10")))).rejects.toThrow("VPWW53");
    expect((await dryAdvisoryState(db)).status).toBe("waiting");
  });
  it("20 日たまるまで判定しない。予想が届いていた日が 8 割で支持、足りなければ支持されない。予想の無い日は数えない", () => {
    const day = (e: number | null, a: number): DryAdvisoryDay => ({ date: DAY, expected: e === null ? null : { effective: e, minimum: 30, issuedAt: "" }, actual: { effective: a, minimum: 30 } });
    const of = (hit: number, no: number, none = 0) => dryAdvisorySummary([...Array(hit).fill(day(60, 61)), ...Array(no).fill(day(61, 61)), ...Array(none).fill(day(null, 61)), day(60, 60)]).status;
    expect([of(19, 0, 5), of(16, 4), of(15, 5)]).toEqual(["checking", "supported", "unsupported"]);
  });
});
