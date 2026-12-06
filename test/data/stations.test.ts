// 高知県の地点の直し（2026-11-23、FS-02）：清水の位置と室戸岬の番号を気象庁の地点一覧に合わせた。
// 高知の座標（2026-12-06、wpe-27）：気温・雨・日照を測る比島町の位置に合わせた。出典は気象庁の
// 地域気象観測所一覧（2025-11-20 版、高知 74182：北緯 33°34.0′・東経 133°32.9′・海面上 1m）。
// 前の値 33°33.8′・133°33.1′ は出どころが分からず、南へ約 370m・東へ約 310m ずれていた。
// 風の測器（江陽町 33°34.0′・133°33.1′）は別の場所だが、座標は太陽の計算に使うので気温の露場に合わせる。
import { describe, expect, it } from "vitest";
import stations from "../../shared/stations.json";
import { knownStation } from "../../src/state";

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
    expect(knownStation("47896")).toBe("47899");
    expect(knownStation("47898")).toBe("47898");
    expect(knownStation("00000")).toBe("47893");
    expect(knownStation(undefined)).toBe("47893");
  });
});
