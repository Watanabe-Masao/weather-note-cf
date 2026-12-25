// 実測が長く止まっているときの注意書き（12/25 渡辺さん 案1）。
import { describe, expect, it } from "vitest";
import { readSaid } from "../shared/said";
import { soramameStopped } from "../shared/airSchedule";
import { type MeasuredStop, measuredStopOf, NOTICES } from "../shared/claims/soramameStop";
import { stopHeadSaid, stopLinesSaid, stopNoticeSaid } from "../shared/words/soramameStop";

const at = (s: string) => Date.parse(`${s}:00+09:00`);
const stopped = (newestOut: string | null, now: string, over: object = {}) => soramameStopped(newestOut, { at: new Date(at(now) - 600_000).toISOString(), returned: 168, dropped: 0, ...over }, at(now));
const stop = (newestOut: string, now: string) => measuredStopOf(newestOut, at(now));
const read = (s: MeasuredStop) => {
  const n = stopNoticeSaid(s);
  return { head: readSaid(stopHeadSaid(s)), lines: stopLinesSaid(s).map(readSaid), notice: n && (n.text ? readSaid(n.text) : null) };
};

describe("実測の止まりの注意書き", () => {
  it("12時間ちょうどまでは出さない。過ぎたら出す。値が戻れば消える", () => {
    expect(stopped("2026-12-23 09", "2026-12-23T21:00")).toBe(false);
    expect(stopped("2026-12-23 09", "2026-12-23T21:01")).toBe(true);
    expect(stopped("2026-12-23 24", "2026-12-24T12:00")).toBe(false); // 24時は翌日の0時
    expect(stopped("2026-12-25 10", "2026-12-25T11:00")).toBe(false);
    expect(stopped(null, "2026-12-25T11:00")).toBe(false);
  });
  it("こちらの取得が止まっている・行を読めていないときは、提供元の止まりと言わない", () => {
    const now = "2026-12-25T10:00";
    expect(stopped("2026-12-23 09", now, { at: new Date(at("2026-12-25T06:59")).toISOString() })).toBe(false);
    expect(stopped("2026-12-23 09", now, { returned: 0 })).toBe(false);
    expect(stopped("2026-12-23 09", now, { returned: null })).toBe(false);
    expect(stopped("2026-12-23 09", now, { dropped: 1 })).toBe(false);
    expect(soramameStopped("2026-12-23 09", null, at(now))).toBe(false);
  });
  it("いまの止まり：発表が無いので、障害と言わず、予定も分からないと言う", () => {
    expect(read(stop("2026-12-23 09", "2026-12-25T10:00"))).toEqual({
      head: "実測は、提供元の値が 12/23 9時から止まっています",
      lines: ["理由：提供元で欠測（関連先の対応待ち）", "復旧の予定：まだ分かりません", "高知県のページでも、県内の局がそろって欠測です（12/25 9時）。"],
      notice: "このほか、1/12 から1月末ごろまで、県のシステム更新で止まる予定です。",
    });
  });
  it("別の止まりには、県のページで確かめた行を持ち越さない。24時は翌日の0時", () => {
    const r = read(stop("2026-12-27 24", "2026-12-28T13:00"));
    expect(r.head).toBe("実測は、提供元の値が 12/28 0時から止まっています");
    expect(r.lines).toHaveLength(2);
  });
  it("予告の期間に始まった止まりは、理由と予定を言う。前からの止まりは、理由にしない。期間が過ぎれば言わない", () => {
    expect(read(stop("2027-01-12 10", "2027-01-13T10:00"))).toMatchObject({ lines: ["理由：県のシステム更新", "復旧の予定：1月末ごろ"], notice: null });
    expect(read(stop("2026-12-23 09", "2027-01-12T10:00"))).toMatchObject({ notice: "いまは、県のシステム更新で止まる期間でもあります（1月末ごろまで）。" });
    expect(read(stop("2026-12-23 09", "2027-01-12T10:00")).lines[0]).toBe("理由：提供元で欠測（関連先の対応待ち）");
    expect(stop("2027-01-12 10", "2027-02-01T10:00").notice).toBeNull();
  });
  it("発表には、確かめた日がある", () => {
    for (const n of NOTICES) {
      expect(n.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(n.from <= n.to).toBe(true);
    }
  });
});
