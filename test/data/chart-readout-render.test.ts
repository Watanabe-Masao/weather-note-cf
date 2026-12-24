// グラフの読み取り（Chart → GraphReadout）を描いて、差の 1 文と値の表が同じ資料不足の判定を使うかを確かめる（12/12 渡辺さん）。
// 3 通り：対象日だけ資料不足／比較日だけ資料不足／両日ふつう。期待値は固定の答え（最高 12.3 と 10.0）。
import { say } from "../../shared/said";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { metricById } from "../../src/metrics";
import { row } from "../support/weather";

vi.mock("react", async (orig) => {
  const r = await orig<typeof import("react")>();
  return { ...r, useSyncExternalStore: (sub: Parameters<typeof r.useSyncExternalStore>[0], get: () => unknown) => r.useSyncExternalStore(sub, get, get) };
});
const { Chart } = await import("../../src/ui/Chart");

const T = "2026-11-10";
const P = "2025-11-10";
const day = (date: string, max: number, ins: boolean): WeatherRow =>
  row({ date, n: 10, type: "actual", provider: "JMA", max, min: 5, temp: 8, rain: 0, sun: 5, humidity: 60, wind: 2, ...(ins ? { quality: { max: "insufficient" as const } } : {}) });

const render = (insT: boolean, insP: boolean) => {
  const rows: Record<string, WeatherRow> = { [T]: day(T, 12.3, insT), [P]: day(P, 10.0, insP) };
  const store = {
    getDay: (_s: string, d: string) => (rows[d] ? { state: "ready", row: rows[d], kind: "fixed" } : { state: "ready", row: null }),
    getHours: () => ({ state: "empty", rows: [] }),
    hoursComing: () => false,
    wantHours: () => {},
    wantDay: () => {},
    subscribe: () => () => {},
  } as unknown as Parameters<typeof Chart>[0]["store"];
  const html = renderToStaticMarkup(createElement(Chart, { store, station: "47893", target: T, partner: (d: string) => (d === T ? P : null), metric: metricById("temp")!, nounOf: () => say`前年`, roleOf: () => "対象日" }));
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const lead = html.match(/class="ro-lead"[^>]*>(.*?)<\//)?.[1] ?? "";
  // 値の表の最高の行：ラベルの次の 3 つ（対象・比較・差）
  const cells = [...html.matchAll(/<span class="ro-label"[^>]*>(.*?)<\/span>(.*?)(?=<span class="ro-label"|<\/div>)/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()]);
  // 外れたとき知らせに値がそのまま出るよう、文字にして比べる（docs/test-quality.md 7 章：長いものは切られない形で）。
  return `${lead}｜${cells.find(([l]) => l.startsWith("最高"))?.[1] ?? `（最高の行が無い：${text.slice(0, 200)}）`}`;
};

describe("グラフの読み取り：差の 1 文と値の表で同じ資料不足の判定", () => {
  it("対象日だけ資料不足：値は「12.3]」、差は「—」、文は資料不足と言う", () => {
    expect(render(true, false)).toBe("最高は資料不足の値があるため、差は出せません｜12.3] 10.0 —");
  });
  it("比較日だけ資料不足：値は「10.0]」、差は「—」、文は資料不足と言う", () => {
    expect(render(false, true)).toBe("最高は資料不足の値があるため、差は出せません｜12.3 10.0] —");
  });
  it("両日ふつう：差は +2.3、文は「前年より 2.3℃ 高い」", () => {
    expect(render(false, false)).toBe("最高は前年より 2.3℃ 高い｜12.3 10.0 +2.3");
  });
});

// 今日の答えとの重なり（12/17 段3）：比較の画面のシートで、今日を今日の答えと同じ相手と比べているとき、差の 1 文は上の今日の答えが言う。
// todayAnswered は今日の答えの相手の日（12/18 から比べ方に合わせる。画面では App の partner(today)）。
// シートは表の数だけを残し、同じ差の 2 回目の文を言わない。今日の答えが出ていない（広げた表）・ほかの日・ほかの相手は、今までどおり文を言う。
describe("グラフの読み取り：今日の答えと同じ差を 2 回言わない", () => {
  const html = (target: string, partner: string, todayAnswered: string | null) => {
    const rows: Record<string, WeatherRow> = { [target]: day(target, 12.3, false), [partner]: day(partner, 10.0, false) };
    const store = {
      getDay: (_s: string, d: string) => (rows[d] ? { state: "ready", row: rows[d], kind: "fixed" } : { state: "ready", row: null }),
      getHours: () => ({ state: "empty", rows: [] }),
      hoursComing: () => false,
      wantHours: () => {},
      wantDay: () => {},
      subscribe: () => () => {},
    } as unknown as Parameters<typeof Chart>[0]["store"];
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${T}T03:00:00Z`)); // 今日 11/10 の 12 時（日本時間）
    try {
      const h = renderToStaticMarkup(createElement(Chart, { store, station: "47893", target, partner: (d: string) => (d === target ? partner : null), metric: metricById("temp")!, nounOf: () => say`前年`, roleOf: () => "今日", todayAnswered }));
      const lead = h.match(/class="ro-lead"[^>]*>(.*?)<\//)?.[1] ?? "（文なし）";
      const max = [...h.matchAll(/<span class="ro-label"[^>]*>(.*?)<\/span>(.*?)(?=<span class="ro-label"|<\/div>)/g)].map((m) => [m[1].replace(/<[^>]+>/g, ""), m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()]).find(([l]) => /最高/.test(l))?.[1] ?? "（最高の行なし）";
      return `${lead}｜${max}`;
    } finally {
      vi.useRealTimers();
    }
  };
  it("今日の答えが出ていて、今日を前年の同じ日付と比べている：文は言わず、表の数は残す", () => {
    expect(html(T, P, P)).toBe("（文なし）｜12.3 10.0 +2.3");
  });
  it("今日の答えが出ていない（広げた表など）：今までどおり文を言う", () => {
    expect(html(T, P, null)).toBe("最高は前年より 2.3℃ 高い｜12.3 10.0 +2.3");
  });
  it("相手が前年の同じ日付でない（前年同曜日 ’25/11/11）：文を言う", () => {
    expect(html(T, "2025-11-11", P)).toBe("最高は前年より 2.3℃ 高い｜12.3 10.0 +2.3");
  });
  it("見ている日が今日でない（11/9 と ’25/11/9）：文を言う", () => {
    expect(html("2026-11-09", "2025-11-09", P)).toBe("最高は前年より 2.3℃ 高い｜12.3 10.0 +2.3");
  });
});
