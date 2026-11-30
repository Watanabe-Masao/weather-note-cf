import { describe, expect, it } from "vitest";
import { skyEventOn } from "../../shared/skyEvents";
import { windowMoonLine } from "../../shared/windowMoon";

const K = { lat: 33.567, lon: 133.548 };
const beaver = skyEventOn("2026-11-24", K.lat, K.lon)!;
const line = (iso: string, hidden: boolean | null) => windowMoonLine(Date.parse(iso), beaver, K.lat, K.lon, hidden, () => "東北東");

describe("窓の外の月（11/21）", () => {
  it("当日の昼はのぼる時刻と方角、夜は窓の外（雲なら雲の向こう）", () => {
    expect(line("2026-11-24T12:00:00+09:00", null)).toBe("夕方16時ごろ、東北東の空にのぼります。");
    expect(line("2026-11-24T21:00:00+09:00", false)).toBe("いま、窓の外にも同じ月が出ています。");
    expect(line("2026-11-24T21:00:00+09:00", true)).toBe("いま、雲の向こうに同じ月が出ています。");
    expect(line("2026-11-24T21:00:00+09:00", null)).toBe("いま、夜空に同じ月が出ています。");
  });
  it("のぼる時刻の名前は、その時刻が入る太陽基準の区分（2026-11-30 R10。いままでは時計で18時、そのあと宵より前は全部夕方）", () => {
    // 2026-05-31 の満月：19時台にのぼるが、高知の夏はまだ市民薄明の終わり（約19:50）の前なので夕方。
    const may = skyEventOn("2026-05-31", K.lat, K.lon)!;
    expect(windowMoonLine(Date.parse("2026-05-31T12:00:00+09:00"), may, K.lat, K.lon, null, () => "東南東")).toBe("夕方19時ごろ、東南東の空にのぼります。");
  });
  it("前日は満ちかけの月、見出しに出ていない日は無し", () => {
    expect(line("2026-11-23T21:00:00+09:00", false)).toBe("いま、窓の外にも満ちかけの月が出ています。");
    expect(line("2026-11-22T21:00:00+09:00", false)).toBeNull();
    expect(line("2026-11-25T08:00:00+09:00", false)).toBeNull();
  });
});
