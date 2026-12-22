// 高知県の地点の直し（2026-11-23、FS-02）：清水の位置と室戸岬の番号を気象庁の地点一覧に合わせた。
// 高知の座標（2026-12-06、wpe-27）：気温・雨・日照を測る比島町の位置に合わせた。出典は気象庁の
// 地域気象観測所一覧（2025-11-20 版、高知 74182：北緯 33°34.0′・東経 133°32.9′・海面上 1m）。
// 前の値 33°33.8′・133°33.1′ は出どころが分からず、南へ約 370m・東へ約 310m ずれていた。
// 風の測器（江陽町 33°34.0′・133°33.1′）は別の場所だが、座標は太陽の計算に使うので気温の露場に合わせる。
import { describe, expect, it } from "vitest";
import stations from "../../shared/stations.json";
import { knownStation, STATIONS_REV } from "../../src/state";
import jma from "./jma-stations.json";

const at = (id: string) => stations.find((s) => s.blockNo === id)!;

describe("高知県の地点", () => {
  it("matches JMA's list: 清水 at 足摺岬, 室戸岬 numbered 47899", () => {
    expect(at("47898")).toMatchObject({ name: "清水", lat: [32, 43.3], lon: [133, 0.6] });
    expect(at("47899")).toMatchObject({ name: "室戸岬", precNo: 74 });
    expect(stations.some((s) => s.blockNo === "47896")).toBe(false);
  });

  it("puts 高知 at the 比島町 site where temperature, rain and sunshine are observed (JMA list 2025-11-20)", () => {
    expect(at("47893")).toMatchObject({ name: "高知", lat: [33, 34], lon: [133, 32.9] });
  });

  it("moves a remembered old number to the new one, and an unknown one to 高知", () => {
    expect(knownStation("47896", 1)).toBe("47899");
    expect(knownStation("47898", 1)).toBe("47898");
    expect(knownStation("47898")).toBe("47898");
    expect(knownStation("00000")).toBe("47893");
    expect(knownStation(undefined)).toBe("47893");
  });
});

// 全地点の照らし（2026-12-21）：高知県だけを直した FS-02 のあと、ほかの県の 36 地点で番号が気象庁の別の地点を
// 指していた（名護 47918 は気象庁では石垣島、など）。過去の表（etrn）は番号で、今日の観測（bosai）は名前で
// 地点を決めるので、今日と過去が別の地点になっていた。正本の照らし先は気象庁の都府県の頁の写し
// （test/data/jma-stations.json、取り直しは .github/workflows/research-station-check.yml）。
/** 気象庁の頁の名前がアプリの名前と違う地点。 */
const JMA_NAME: Record<string, string> = { 南大東: "南大東（南大東島）" };
const jmaOf = (blockNo: string) => jma.points.find((p) => p.blockNo === blockNo);

describe("全地点を気象庁の都府県の頁の写しと照らす", () => {
  it.each(stations.map((s) => [s.name, s] as const))("%s：番号・府県・座標が気象庁と合う", (_, s) => {
    const p = jmaOf(s.blockNo);
    expect(p, `${s.name} の番号 ${s.blockNo} が気象庁の写しに無い`).toBeDefined();
    expect(p).toEqual({ blockNo: s.blockNo, precNo: s.precNo, name: JMA_NAME[s.name] ?? s.name, lat: s.lat, lon: s.lon });
  });

  it("has each number and each name once", () => {
    expect(new Set(stations.map((s) => s.blockNo)).size).toBe(stations.length);
    expect(new Set(stations.map((s) => s.name)).size).toBe(stations.length);
  });

  it("moves a number remembered from the list before 12-21 to the place of the same name", () => {
    expect(STATIONS_REV).toBe(2);
    // 入れ替わった組：前の版の 47918 は名護、今の版の 47918 は石垣島。
    expect(knownStation("47918", 1)).toBe("47940");
    expect(knownStation("47918")).toBe("47918");
    expect(knownStation("47942", 1)).toBe("47918");
    expect(knownStation("47912", 1)).toBe("47945");
    expect(knownStation("47945", 1)).toBe("47912");
    expect(knownStation("47893", 1)).toBe("47893");
    // 版の印が読めない保存は前の版とみなす。
    expect(knownStation("47918", "x")).toBe("47940");
  });
});
