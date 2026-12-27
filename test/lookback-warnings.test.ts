// 出たときだけの物が、その日に高知に出ていたかの読み取り（scripts/lookback-warnings.mjs）と、出ていたのに見ていない記事を断る所。
// 12/6 は、雷注意報が前の日から次の日まで続き、竜巻注意情報が 9:42〜13:57 に高知市にかかっていた。記事はどちらも見ていなかった（2026-12-27）。
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { chartOf } from "../scripts/lookback-material.mjs";
// @ts-expect-error 型の無い .mjs
import { scopedNumbers } from "../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { hasStart, outlookOf, outNames, typhoonsOf, warningsOf, warningText } from "../scripts/lookback-warnings.mjs";
// @ts-expect-error 型の無い .mjs
import { dataOfWire, withNotes } from "../scripts/lookback-wire-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { load } from "../scripts/shelf.mjs";
import { unread, vpfd61, vphw50, vpww53 } from "./support/warningTelegrams";

const D = "2026-12-06";
let p: any;
beforeAll(async () => { p = await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url)); }, 60_000);
const read = (...files: [string, Buffer][]) => warningsOf(new Map(files), D, p);
const thunder = (at: string, status = "継続") => vpww53(at, { 雷注意報: status });
const NONE = { "": "発表警報・注意報はなし" };

describe("警報・注意報", () => {
  it("前の日から続く物・その日に始まって終わる物・日の終わりも続く物", () => {
    const w = read(thunder("2026-12-05T21:55", "発表"), vpww53("2026-12-06T04:10", { 雷注意報: "継続", 強風注意報: "発表" }), vpww53("2026-12-06T16:20", { 雷注意報: "継続", 強風注意報: "解除" }), vpww53("2026-12-07T04:35", NONE));
    expect(w).toEqual({ list: [{ name: "雷注意報", from: null, to: null }, { name: "強風注意報", from: "04:10", to: "16:20" }], start: true, around: [], other: [] });
  });
  it("電文の無い日も、前の状態が続く。0時の状態が分からなければ、そう言う", () => {
    expect(read(thunder("2026-12-03T10:00", "発表")).list).toEqual([{ name: "雷注意報", from: null, to: null }]);
    expect(read(vpww53("2026-12-03T10:00", NONE))).toMatchObject({ list: [], start: true });
    const w = read(vpww53("2026-12-06T10:00", NONE));
    expect(w).toMatchObject({ list: [], start: false });
    expect(warningText({ warnings: w }).join()).toContain("0時の状態が分からない");
    expect(hasStart(new Map([thunder("2026-12-05T21:55")]), D, p)).toBe(true);
    expect(hasStart(new Map([thunder("2026-12-06T00:00")]), D, p)).toBe(false);
  });
  it("取り消しの電文の中身は状態に使わず、名前を出す。警報から注意報に下がれば、警報はそこで終わる", () => {
    expect(read(vpww53("2026-12-05T10:00", NONE), vpww53("2026-12-06T10:00", { 大雨警報: "発表" }, "取消"))).toMatchObject({ list: [], other: ["高知県気象警報・注意報の取り消し"] });
    expect(read(vpww53("2026-12-06T01:00", { 大雨警報: "発表" }), vpww53("2026-12-06T05:00", { 大雨注意報: "警報から注意報" })).list).toEqual([{ name: "大雨警報", from: "01:00", to: "05:00" }, { name: "大雨注意報", from: "05:00", to: null }]);
  });
  it("竜巻注意情報：高知市が外れた発表で終わる。外れなければ、有効な時刻で終わる。同じ中身の2通は1つに", () => {
    expect(read(vphw50("2026-12-06T09:36", false, "2026-12-06T10:40"), vphw50("2026-12-06T09:42", true, "2026-12-06T10:50"), vphw50("2026-12-06T09:42", true, "2026-12-06T10:50", "VPHW51"), vphw50("2026-12-06T10:30", true, "2026-12-06T14:10"), vphw50("2026-12-06T13:57", false, "2026-12-06T15:00"))).toMatchObject({ list: [{ name: "竜巻注意情報", from: "09:42", to: "13:57" }], around: ["09:36", "13:57"] });
    expect(read(vphw50("2026-12-06T18:46", true, "2026-12-06T20:00")).list).toEqual([{ name: "竜巻注意情報", from: "18:46", to: "20:00" }]);
    // 切れてから出た物は、別の1回。日をまたぐ物は、日の終わりまで
    expect(read(vphw50("2026-12-05T23:30", true, "2026-12-06T00:40"), vphw50("2026-12-06T23:30", true, "2026-12-07T00:40")).list).toEqual([{ name: "竜巻注意情報", from: null, to: "00:40" }, { name: "竜巻注意情報", from: "23:30", to: null }]);
  });
  it("読み方の無い発表は、黙って捨てない。新しい形だけになったら分かる", () => {
    expect(read(unread("2026-12-06T10:00", "VPOA50", "高知県記録的短時間大雨情報"), unread("2026-12-06T11:00", "VXKO51", "仁淀川氾濫注意情報")).other).toEqual(["高知県記録的短時間大雨情報", "仁淀川氾濫注意情報"]);
    const r06 = unread("2026-12-06T10:00", "VPWW59", "高知県気象警報・注意報（Ｒ０６）");
    expect(read(r06).other).toEqual(["高知県気象警報・注意報（Ｒ０６）"]);
    expect(read(r06, thunder("2026-12-06T10:00")).other).toEqual([]);
  });
});

describe("警報の見通しと台風", () => {
  it("中部のその日に付いた「高」「中」だけが、見なければならない物。東部だけの物と、値なしは入れない", () => {
    const of = (...f: [string, Buffer][]) => outlookOf(new Map(f), D);
    const times = { "2026-12-06T06:00": "", "2026-12-06T12:00": "中", "2026-12-07T00:00": "高" };
    const o = of(vpfd61("2026-12-05T17:00", times), vpfd61("2026-12-06T05:00", times));
    expect(o).toMatchObject({ count: 2, day: [{ at: "2026-12-06T12:00", rank: "中", type: "雨の警報級の可能性" }], ahead: [{ at: "2026-12-07T00:00", rank: "高" }] });
    expect(outNames.outlook(o)).toEqual(["警報級の可能性"]);
    expect(of(vpfd61("2026-12-06T05:00", { "2026-12-06T06:00": "" }, { "2026-12-06T06:00": "高" }))).toEqual({ count: 1, day: [], ahead: [] });
  });
  it("気象庁の見本の電文も読める（高・中の無い日）", () => {
    const f = "20261117013536_0_VPFD61_390000.xml";
    expect(outlookOf(new Map([[`outlook/${f}`, readFileSync(`test/fixtures/warnings/${f}`)]]), "2026-11-17")).toEqual({ count: 1, day: [], ahead: [] });
  });
  it("台風は、解析の中心がいちばん近づいた距離。1000km より遠ければ、行には出すが、見なければならない物にはしない", () => {
    const f = new Map([["typhoon/20261206000000_0_VPTW60_010000.xml", Buffer.from(`<Report><Head><ReportDateTime>2026-12-06T09:45:00+09:00</ReportDateTime></Head><Body><MeteorologicalInfo><DateTime type="実況">2026-12-06T09:00:00+09:00</DateTime><TyphoonNamePart><Number>2632</Number></TyphoonNamePart><CenterPart><jmx_eb:Coordinate type="中心位置（度）">+25.9+140.9/</jmx_eb:Coordinate></CenterPart></MeteorologicalInfo></Body></Report>`)]]);
    const far = typhoonsOf(f, D, p, { lat: 33.567, lon: 133.548 });
    expect(far).toMatchObject([{ name: "台風32号", at: "09:00" }]);
    expect(far[0].km).toBeGreaterThan(1000);
    expect(outNames.typhoon(far)).toEqual([]);
    expect(outNames.typhoon(typhoonsOf(f, D, p, { lat: 27, lon: 138 }))).toEqual(["台風32号"]);
  });
});

describe("出ていたのに見ていない記事は、送らない", () => {
  const data = [{ id: "warning", name: "警報・注意報と気象防災速報", words: ["警報"], state: "unseen", out: ["雷注意報", "竜巻注意情報"] }];
  it("名前の全部が、記事の文か「見た（…）：わけ」の行に要る", () => {
    expect(dataOfWire(data, "", "この日は雷注意報が出ていました。")).toEqual({ ok: false, why: "手元にあるのに見ていない物があります：警報・注意報と気象防災速報（この日に出ていた：竜巻注意情報）" });
    expect(dataOfWire(data, "見た（竜巻注意情報）：", "雷注意報").ok, "わけの無い行").toBe(false);
    expect(dataOfWire(data, "データ「見た（竜巻注意情報）：…」の行", "雷注意報").ok, "行の頭でない").toBe(false);
    expect(dataOfWire(data, "x\n見た（雷注意報）：本文に書かない。雷は記録に無い", "竜巻注意情報")).toMatchObject({ ok: true, data: { used: ["warning"] } });
  });
  it("その話の日に見る物も「見た」の行で使ったになる。行は、作り直しても残る", () => {
    const sat = [{ id: "satellite", name: "衛星の雲の画像", words: [], state: "unseen", when: "雲の広がりを語るとき" }];
    expect(withNotes(sat, "")[0].state).toBe("unseen");
    expect(withNotes(sat, "見た（衛星の雲の画像）：9時に太平洋側に雲")[0].state).toBe("used");
    expect(chartOf("a\n見た（雷注意報）：書かない\nb")).toBe("見た（雷注意報）：書かない");
  });
  it("警報の行の時刻は、警報や注意報を書いた文だけが使える", () => {
    const nums = scopedNumbers("警報 高知市に出ていた警報・注意報：雷注意報（04:33から）");
    expect([nums("気温は33").has(33), nums("雷注意報は4時33分").has(33)]).toEqual([false, true]);
  });
});
