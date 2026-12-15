// @vitest-environment jsdom
// 日のまとめの札：資料不足（「]」）の値からは差を作らない（12/15 再審査 3 回目 K4-02、DS-10・12/15 の決定 (a)「差と文には使わない」）。
// 前は、値は日の主張から「7.5]」と見せるのに、差だけ行の値から直接引いて「+4.5」を出していた。比べの表・比較のグラフは同じ 2 日を「—」にする。
// 入力は審査の探り（evidence/tests/probe3）と同じ：12/12 の雨が資料不足の 7.5mm、前年同曜日 2024/12/13 は 3.0mm。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const D = "2026-12-12";
const P = addDays(D, -364);
const ins = (r: WeatherRow, k: string) => ({ ...r, quality: { ...(r.quality as object), [k]: "insufficient" } }) as WeatherRow;
/** 札の行（項目・単位・値・値・差）の文字。 */
const rowOf = (rows: Record<string, WeatherRow>, label: string) =>
  renderPart(DaySummaryCard, { store: storeWith(FIXED, rows), station: STATION, ask: { date: D, other: P }, typhoons: [] as never, onClose: () => undefined }, null, (b) => new RegExp(`${label}(mm|℃)[^最降日平]*`).exec(b.textContent ?? "")?.[0] ?? "");
const base = { [D]: day(D, "actual", 10, 2, 7.5), [P]: day(P, "actual", 16, 7, 3) };

describe("日のまとめの札：資料不足の差（K4-02）", () => {
  it("雨が資料不足の 7.5] と 3.0 は、差を出さない", () => expect(rowOf({ ...base, [D]: ins(base[D]!, "rain") }, "降水")).toBe("降水mm7.5]3.0—"));
  it("対照：資料不足でなければ +4.5", () => expect(rowOf(base, "降水")).toBe("降水mm7.53.0+4.5"));
  it("最高が資料不足なら、最高の差も出さない（同じ式）", () => expect(rowOf({ ...base, [D]: ins(base[D]!, "max") }, "最高")).toBe("最高℃10.0]16.0—"));
});
