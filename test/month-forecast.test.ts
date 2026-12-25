// 1か月予報を読む（shared/monthForecast.ts、2026-11-30）。電文は作り物：気象庁の解説資料（全般季節予報・地方季節予報の解説）の
// 形に合わせた物で、地方の実物ではない（この作業環境から気象庁に届かない）。読めない物を推測で埋めないことを確かめる。
import { describe, expect, it } from "vitest";
import { isOneMonth, leanOf, parseMonthForecast } from "../shared/monthForecast";
import { ensureLongRangeSchema } from "../worker/src/longRangeArchive";
import { latestMonthForecast } from "../worker/src/monthForecast";
import type { Bucket } from "../worker/src/r2Archive";
import { gzip } from "../worker/src/r2Files";
import { d1 } from "./d1";

const prob = (kind: string, b: number, n: number, a: number, extra = "", sig = "") =>
  `<jmx_eb:ClimateProbabilityValues kind="${kind}"${extra}><jmx_eb:ProbabilityOfBelowNormal unit="%"${sig === "b" ? ' significant="true"' : ""}>${b}</jmx_eb:ProbabilityOfBelowNormal><jmx_eb:ProbabilityOfNormal unit="%">${n}</jmx_eb:ProbabilityOfNormal><jmx_eb:ProbabilityOfAboveNormal unit="%"${sig === "a" ? ' significant="true"' : ""}>${a}</jmx_eb:ProbabilityOfAboveNormal></jmx_eb:ClimateProbabilityValues>`;
const item = (inner: string, area = "四国地方", code = "010900") =>
  `<Item><Kind><Property><Type>地域・期間平均平年偏差各階級の確率</Type><ClimateProbabilityValuesPart>${inner}</ClimateProbabilityValuesPart></Property></Kind><Areas codeType="全国・地方予報区等"><Area><Name>${area}</Name><Code>${code}</Code></Area></Areas></Item>`;
export const SAMPLE = (opt: { duration?: string; rain?: [number, number, number] } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<Report xmlns="http://xml.kishou.go.jp/jmaxml1/" xmlns:jmx="http://xml.kishou.go.jp/jmaxml1/">
<Control><Title>地方１か月予報</Title><DateTime>2026-11-26T05:25:00Z</DateTime><Status>通常</Status><EditorialOffice>高松地方気象台</EditorialOffice><PublishingOffice>高松地方気象台</PublishingOffice></Control>
<Head xmlns="http://xml.kishou.go.jp/jmaxml1/informationBasis1/"><Title>四国地方１か月予報</Title><ReportDateTime>2026-11-26T14:30:00+09:00</ReportDateTime><TargetDateTime>2026-11-28T00:00:00+09:00</TargetDateTime><TargetDuration>${opt.duration ?? "P1M"}</TargetDuration><EventID/><InfoType>発表</InfoType><Serial/><InfoKind>季節予報</InfoKind><InfoKindVersion>1.0_0</InfoKindVersion><Headline><Text>期間の前半は気温がかなり高くなる見込みです。</Text></Headline></Head>
<Body xmlns="http://xml.kishou.go.jp/jmaxml1/body/meteorology1/" xmlns:jmx_eb="http://xml.kishou.go.jp/jmaxml1/elementBasis1/">
<TargetArea codeType="全国・地方予報区等"><Name>四国地方</Name><Code>010900</Code></TargetArea>
<MeteorologicalInfos type="季節予報"><MeteorologicalInfo><DateTime significant="yyyy-mm-dd">2026-11-28T00:00:00+09:00</DateTime><Duration>P1M</Duration><Name>向こう１か月</Name>
<Item><Kind><Property><Type>出現の可能性が最も大きい天候と、特徴のある気温、降水量等の確率</Type><ClimateFeaturePart><jmx_eb:GeneralSituationText>平年と同様に晴れの日が多いでしょう。</jmx_eb:GeneralSituationText><jmx_eb:SignificantClimateElement kind="気温"><jmx_eb:Text>平均気温は、高い確率６０％です。</jmx_eb:Text></jmx_eb:SignificantClimateElement></ClimateFeaturePart></Property></Kind><Areas codeType="全国・地方予報区等"><Area><Name>四国地方</Name><Code>010900</Code></Area></Areas></Item>
${item(prob("気温", 10, 30, 60, "", "a"))}${item(prob("降水量", ...(opt.rain ?? [30, 40, 30])))}${item(prob("日照時間", 30, 30, 40))}
<TimeSeriesInfo><TimeDefines><TimeDefine timeId="1"><DateTime>2026-11-28T00:00:00+09:00</DateTime><Duration>P7D</Duration><Name>１週目</Name></TimeDefine><TimeDefine timeId="2"><DateTime>2026-12-05T00:00:00+09:00</DateTime><Duration>P7D</Duration><Name>２週目</Name></TimeDefine><TimeDefine timeId="3"><DateTime>2026-12-12T00:00:00+09:00</DateTime><Duration>P14D</Duration><Name>３～４週目</Name></TimeDefine></TimeDefines>
${item(prob("気温", 10, 20, 70, ' refID="1"', "a") + prob("気温", 20, 40, 40, ' refID="2"') + prob("気温", 30, 40, 30, ' refID="3"'))}
</TimeSeriesInfo></MeteorologicalInfo></MeteorologicalInfos></Body></Report>`;

describe("地方１か月予報を読む", () => {
  it("発表・期間・地方・予報官の文と、向こう1か月の確率（気温・降水量・日照時間）", () => {
    const f = parseMonthForecast(SAMPLE());
    expect(f.problems).toEqual([]);
    expect(f).toMatchObject({ title: "四国地方１か月予報", reportAt: "2026-11-26T14:30:00+09:00", from: "2026-11-28T00:00:00+09:00", duration: "P1M", area: { name: "四国地方", code: "010900" } });
    expect(f.headline).toBe("期間の前半は気温がかなり高くなる見込みです。");
    expect(f.general).toBe("平年と同様に晴れの日が多いでしょう。");
    expect(f.whole).toEqual([
      { area: "四国地方", code: "010900", kind: "気温", below: 10, normal: 30, above: 60, significant: "above" },
      { area: "四国地方", code: "010900", kind: "降水量", below: 30, normal: 40, above: 30, significant: null },
      { area: "四国地方", code: "010900", kind: "日照時間", below: 30, normal: 30, above: 40, significant: null },
    ]);
    expect(isOneMonth(f)).toBe(true);
  });
  it("気温の週ごとの確率：1週目・2週目・3〜4週目（向こう1か月の確率とは混ぜない）", () => {
    const f = parseMonthForecast(SAMPLE());
    expect(f.weeks.map((w) => [w.week, w.from?.slice(0, 10), w.duration, w.below, w.normal, w.above])).toEqual([
      ["１週目", "2026-11-28", "P7D", 10, 20, 70],
      ["２週目", "2026-12-05", "P7D", 20, 40, 40],
      ["３～４週目", "2026-12-12", "P14D", 30, 40, 30],
    ]);
  });
  it("足して100にならない確率は入れず、そう書く。3か月予報は1か月予報として読まない", () => {
    const f = parseMonthForecast(SAMPLE({ rain: [30, 40, 50] }));
    expect(f.whole.map((p) => p.kind)).toEqual(["気温", "日照時間"]);
    expect(f.problems).toEqual(["確率が読めない・足して100にならない：四国地方 降水量"]);
    expect(isOneMonth(parseMonthForecast(SAMPLE({ duration: "P3M" })))).toBe(false);
    expect(parseMonthForecast("<html>not a telegram</html>").problems).toContain("向こう1か月の確率が1つも読めない");
  });
  it("読み方の1行：いちばん大きい階級。並べば両方。どれも40%未満なら「はっきりしない」", () => {
    expect(leanOf({ kind: "気温", below: 10, normal: 30, above: 60 })).toBe("高い");
    expect(leanOf({ kind: "降水量", below: 20, normal: 40, above: 40 })).toBe("平年並か多い");
    expect(leanOf({ kind: "日照時間", below: 50, normal: 30, above: 20 })).toBe("少ない");
    expect(leanOf({ kind: "降水量", below: 30, normal: 30, above: 40 })).toBe("多い");
    expect(leanOf({ kind: "降水量", below: 33, normal: 34, above: 33 })).toBe("はっきりしない");
  });
});

describe("いちばん新しい1か月予報を返す", () => {
  it("新しい順に開いて、1か月予報（P1M）を探す。3か月予報は飛ばす。無ければ supported: false", async () => {
    const db = d1();
    await ensureLongRangeSchema(db);
    const files = new Map<string, Uint8Array>();
    const b: Bucket = { put: async () => undefined as never, get: async (k) => (files.has(k) ? { arrayBuffer: async () => files.get(k)!.slice().buffer } : null) };
    expect(await latestMonthForecast(db, b, "47893")).toEqual({ v: 1, station: "47893", supported: false });
    const keep = async (id: string, issued: string, xml: string) => {
      files.set(`k/${id}`, await gzip(new Uint8Array(new TextEncoder().encode(xml))));
      await db.prepare("INSERT INTO longrange_telegrams (id, kind, office, url, issued_at, fetched_at, hash, bytes, r2_key) VALUES (?, 'VPCK50', '370000', 'u', ?, ?, 'h', 1, ?)").bind(id, issued, issued, `k/${id}`).run();
    };
    await keep("a", "2026-11-19T14:30:00+09:00", SAMPLE().replace("2026-11-26T14:30", "2026-11-19T14:30"));
    await keep("b", "2026-11-26T14:30:00+09:00", SAMPLE());
    await keep("c", "2026-11-27T14:00:00+09:00", SAMPLE({ duration: "P3M" }));
    const r = await latestMonthForecast(db, b, "47893");
    expect(r.supported).toBe(true);
    expect(r.area).toBe("四国地方");
    expect(r.forecast?.reportAt).toBe("2026-11-26T14:30:00+09:00");
    expect(r.forecast?.whole).toHaveLength(3);
    expect(await latestMonthForecast(db, null, "47893")).toMatchObject({ supported: false });
  });
});
