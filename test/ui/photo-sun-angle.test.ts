// 空の写真：画面の中心から太陽までの角度（shared/skyAngle.ts、2026-11-30 渡辺さん承認、#569 の決定）。
import { describe, expect, it } from "vitest";
import { azimuthDiff, skyAngle, sunAngleNote } from "../../shared/skyAngle";

describe("カメラの向きと太陽の間の角度（大円距離）", () => {
  it("同じ向き → 0°", () => {
    expect(skyAngle(135, 30, 135, 30)).toBeCloseTo(0, 6);
  });
  it("真上と地平線 → 90°（方位に関係なく）", () => {
    expect(skyAngle(0, 90, 200, 0)).toBeCloseTo(90, 6);
    expect(skyAngle(77, 0, 300, 90)).toBeCloseTo(90, 6);
  });
  it("方位 180° 違いで高さ 0 → 180°", () => {
    expect(skyAngle(90, 0, 270, 0)).toBeCloseTo(180, 6);
  });
  it("仰角 90° なら方位に関係なく 90° − 太陽高度", () => {
    for (const az of [0, 45, 180, 359]) expect(skyAngle(az, 90, 210, 35)).toBeCloseTo(55, 6);
  });
  it("高さが同じ 0 なら方位の差そのもの", () => {
    expect(skyAngle(350, 0, 20, 0)).toBeCloseTo(30, 6);
  });
  it("方位が同じなら高さの差そのもの", () => {
    expect(skyAngle(240, 60, 240, 10)).toBeCloseTo(50, 6);
  });
  it("向きを入れ替えても同じ", () => {
    expect(skyAngle(10, 20, 100, 50)).toBeCloseTo(skyAngle(100, 50, 10, 20), 9);
  });
});

describe("方位の差", () => {
  it("-180〜179 に丸める（今までの式のまま）", () => {
    expect(azimuthDiff(10, 350)).toBe(20);
    expect(azimuthDiff(350, 10)).toBe(-20);
    expect(azimuthDiff(180, 0)).toBe(-180);
  });
});

describe("「撮った時の太陽」の下の 1 行", () => {
  it("仰角がある：画面の中心から太陽まで（整数）", () => {
    expect(sunAngleNote(90, 0, { az: 270, alt: 0 })).toBe("画面の中心から太陽まで 180°");
    expect(sunAngleNote(200, 30, { az: 200, alt: 15.4 })).toBe("画面の中心から太陽まで 15°（太陽が写りそう。まわりが白く飛びます）");
  });
  it("真上を写したとき、方位が近くても「太陽のほう」にしない", () => {
    expect(sunAngleNote(214, 88, { az: 200, alt: 20 })).toBe("画面の中心から太陽まで 68°");
  });
  it("20° ちょうどは注記なし、19.6° は 20° に丸めて注記なし", () => {
    expect(sunAngleNote(100, 20, { az: 100, alt: 0 })).toBe("画面の中心から太陽まで 20°");
    expect(sunAngleNote(100, 19.6, { az: 100, alt: 0 })).toBe("画面の中心から太陽まで 20°");
  });
  it("仰角が無い：方角だけで比べていると書く", () => {
    expect(sunAngleNote(214, null, { az: 200, alt: 20 })).toBe("写した方角との差 +14°（方角だけで比べています）（太陽のほう。太陽が入ると、まわりが白く飛びます）");
    expect(sunAngleNote(100, null, { az: 200, alt: 20 })).toBe("写した方角との差 -100°（方角だけで比べています）");
  });
  it("方位が無ければ出さない", () => {
    expect(sunAngleNote(null, 30, { az: 200, alt: 20 })).toBeNull();
  });
});
