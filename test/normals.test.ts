// 平年値（shared/normals.ts・worker/src/normals.ts、2026-11-30）：気象庁の「平年値（日ごとの値）」のページを読み、D1 と R2 に残す。
// ページは作り物（気象庁のページの形に合わせた表。1・2・3・15・29・30日の値は、11/30 に実物のページで見た高知の11月の値）。
// 実物の HTML はこの環境から取れないので、読めなかったときに「入れない・理由を残す」ことを確かめておく。
import { describe, expect, it } from "vitest";
import { normalOver, normalsUrl, parseNormalsPage, type DayNormal } from "../shared/normals";
import { collectNormals, normalsKey, normalsOf } from "../worker/src/normals";
import type { Bucket } from "../worker/src/r2Archive";
import type { Station } from "../shared/types";
import { d1 } from "./d1";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const REAL: Record<number, [number, number, number, number, number]> = { 1: [4.7, 16.7, 22.1, 12.2, 5.8], 2: [4.5, 16.6, 21.9, 12.1, 5.8], 3: [4.4, 16.4, 21.8, 11.9, 5.8], 15: [5.1, 14.3, 19.6, 9.9, 5.6], 29: [3.7, 11.7, 17.1, 7.1, 5.6], 30: [3.8, 11.5, 16.9, 6.9, 5.6] };
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function page(month: number, opt: { drop?: string; days?: number } = {}) {
  const heads = ["降水量(mm)", "平均気温(℃)", "最高気温(℃)", "最低気温(℃)", "日照時間(時間)", "全天日射量(MJ/㎡)", "平均雲量", "降雪の深さ合計(cm)", "最深積雪(cm)"].filter((h) => !opt.drop || !h.includes(opt.drop));
  const row = (d: number) => {
    const [rain, temp, max, min, sun] = (month === 11 && REAL[d]) || [4.0, 15.0, 20.0, 10.0, 5.5];
    const cells = [rain, temp, max, min, sun, 10.1, "5.4 @", "---", "---"].slice(0, heads.length + (opt.drop ? 1 : 0));
    if (opt.drop) cells.splice(4, 1);
    return `<tr class="mtx" style="text-align:right;"><td style="white-space:nowrap">${d}日</td>${cells.map((c) => `<td class="data_0_0">${c}</td>`).join("")}</tr>`;
  };
  const n = opt.days ?? DAYS[month - 1];
  return `<html><body><h1>平年値（日ごとの値）</h1><table class="data2_s"><tr class="mtx"><th scope="col">要素</th>${heads.map((h) => `<th scope="col">${h}</th>`).join("")}</tr>
<tr class="mtx"><td>統計期間</td>${heads.map(() => "<td>1991～2020</td>").join("")}</tr><tr class="mtx"><td>資料年数</td>${heads.map(() => "<td>30</td>").join("")}</tr>
${Array.from({ length: n }, (_, i) => row(i + 1)).join("\n")}</table></body></html>`;
}
function bucket() {
  const files = new Map<string, Uint8Array>();
  const b: Bucket = {
    async put(key, value) {
      files.set(key, new Uint8Array(value instanceof Uint8Array ? value : new Uint8Array(value)));
    },
    async get(key) {
      const f = files.get(key);
      return f ? { arrayBuffer: async () => f.slice().buffer } : null;
    },
  };
  return { b, files };
}

describe("平年値のページを読む", () => {
  it("列は見出しで探す。値は数字だけ（@ の付く参考値の列は読まない）。統計期間も読む", () => {
    const r = parseNormalsPage(page(11), 11);
    expect(r.problems).toEqual([]);
    expect(r.period).toBe("1991〜2020");
    expect(r.days).toHaveLength(30);
    expect(r.days[0]).toEqual({ md: "11-01", rain: 4.7, temp: 16.7, max: 22.1, min: 12.2, sun: 5.8 });
    expect(r.days[29]).toEqual({ md: "11-30", rain: 3.8, temp: 11.5, max: 16.9, min: 6.9, sun: 5.6 });
    expect(parseNormalsPage(page(2), 2).days).toHaveLength(29); // 2/29 も持つ
  });
  it("読めないときは入れない：見出しが無い・日の数が合わない・表が無い", () => {
    expect(parseNormalsPage(page(11, { drop: "日照時間" }), 11)).toMatchObject({ days: [], problems: ["列の見出しが見つからない：sun"] });
    expect(parseNormalsPage(page(11, { days: 28 }), 11)).toMatchObject({ days: [], problems: ["日の数が合わない：28日（11月は30日）"] });
    expect(parseNormalsPage("<html><body>メンテナンス中</body></html>", 11)).toMatchObject({ days: [], problems: ["平年値の表が見つからない"] });
  });
  it("ページの場所", () => {
    expect(normalsUrl(KOCHI, 11)).toBe("https://www.data.jma.go.jp/stats/etrn/view/nml_sfc_d.php?prec_no=74&block_no=47893&year=&month=11&day=&view=");
  });
});

describe("日々の平年：気温は平均、雨・日照は合計。1日でも無ければ言わない", () => {
  const m = new Map<string, DayNormal>(parseNormalsPage(page(11), 11).days.map((d) => [d.md, d]));
  it("同じ日々どうしで比べる（途中の月でも）", () => {
    const o = normalOver(m, ["2026-11-01", "2026-11-02", "2026-11-03"]);
    expect(o).toEqual({ temp: 16.57, max: 21.93, min: 12.07, rain: 13.6, sun: 17.4, n: 3 });
  });
  it("平年値の無い日が混ざれば null", () => {
    expect(normalOver(m, ["2026-11-30", "2026-12-01"])).toMatchObject({ temp: null, rain: null, n: 1 });
    expect(normalOver(m, [])).toMatchObject({ temp: null, rain: null, n: 0 });
  });
});

describe("取って残す", () => {
  const server = (broken: number[] = []) => {
    const seen: number[] = [];
    const get = async (url: string) => {
      const month = +(/month=(\d+)/.exec(url)?.[1] ?? 0);
      seen.push(month);
      return { ok: true, status: 200, text: async () => (broken.includes(month) ? "<html>工事中</html>" : page(month)) };
    };
    return { get, seen };
  };
  it("1回に3か月分まで。4回でそろい、そのあとは取りに行かない。原文は R2 に", async () => {
    const db = d1();
    const { b, files } = bucket();
    const s = server();
    const t0 = Date.parse("2026-11-30T01:00:00Z");
    expect(await collectNormals(db, b, [KOCHI], t0, s.get)).toEqual({ fetched: 3, failed: 0, left: 9 });
    for (let i = 1; i <= 3; i++) await collectNormals(db, b, [KOCHI], t0 + i * 1_800_000, s.get);
    expect(s.seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(await collectNormals(db, b, [KOCHI], t0 + 5 * 1_800_000, s.get)).toEqual({ fetched: 0, failed: 0, left: 0 });
    expect(files.has(normalsKey("47893", 11))).toBe(true);
    const r = await normalsOf(db, "47893");
    expect(r.supported).toBe(true);
    expect(r.period).toBe("1991〜2020");
    expect(r.days).toHaveLength(366);
    expect(r.days!.find((d) => d.md === "11-15")).toEqual({ md: "11-15", rain: 5.1, temp: 14.3, max: 19.6, min: 9.9, sun: 5.6 });
    // 半年たったら取り直す
    expect((await collectNormals(db, b, [KOCHI], t0 + 181 * 86_400_000, s.get)).fetched).toBe(3);
  });
  it("読めなかった月は入れず、理由を残して、6時間は試さない", async () => {
    const db = d1();
    const s = server([1]);
    const t0 = Date.parse("2026-11-30T01:00:00Z");
    expect(await collectNormals(db, null, [KOCHI], t0, s.get)).toEqual({ fetched: 2, failed: 1, left: 9 });
    const log = await db.prepare("SELECT ok, error FROM normals_fetch_log WHERE month = 1").first<{ ok: number; error: string }>();
    expect(log).toEqual({ ok: 0, error: "平年値の表が見つからない" });
    await collectNormals(db, null, [KOCHI], t0 + 1_800_000, s.get);
    expect(s.seen.filter((m) => m === 1)).toHaveLength(1);
    expect((await normalsOf(db, "47893")).days!.some((d) => d.md.startsWith("01-"))).toBe(false);
  });
  it("表にない地点は取りに行かない。1日も無ければ supported: false", async () => {
    const db = d1();
    const s = server();
    expect(await collectNormals(db, null, [{ ...KOCHI, blockNo: "99999" }], Date.now(), s.get)).toEqual({ fetched: 0, failed: 0, left: 0 });
    expect(await normalsOf(db, "47893")).toEqual({ v: 1, station: "47893", supported: false });
  });
});
