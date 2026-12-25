// 警報の見通しの電文（worker/src/warningOutlook.ts、12/2 wpe-21、下調べ #710）を、D1 の代わりと R2 の代わり（Map）で。
// 高知県の VPWP50・VPFD61・VPFW60・VPFD60 だけを、定時の一覧から1回ずつ残す。原本は gzip で R2、D1 には索引だけ。
// 一覧・電文が読めなかった回は記録して次の回に。R2 から読み戻してハッシュが違えば残したことにしない。
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Bucket } from "../worker/src/r2Archive";
import { gunzip } from "../worker/src/r2Files";
import { collectWarningOutlook, OUTLOOK_FEED_LONG, OUTLOOK_FEED_SHORT, OUTLOOK_PER_RUN, outlookWanted, warningOutlookHealth } from "../worker/src/warningOutlook";
import { feedEntries } from "../worker/src/typhoonArchive";
import { d1 } from "./d1";

const BASE = "https://www.data.jma.go.jp/developer/xml/data";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/** 作り物の電文（本物の形の頭だけ。VPWP50 は大きく）。 */
const xmlOf = (name: string) => {
  const [stamp, , kind] = name.split("_");
  const at = `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T${stamp.slice(8, 10)}:${stamp.slice(10, 12)}:00+09:00`;
  const body = kind === "VPWP50" ? "<Item>危険度</Item>".repeat(20_000) : "<Item>高</Item>";
  return `<?xml version="1.0"?><Report><Control><Title>${kind}</Title></Control><Head><ReportDateTime>${at}</ReportDateTime></Head><Body>${body}</Body></Report>`;
};
const updatedOf = (name: string) => `${name.slice(0, 4)}-${name.slice(4, 6)}-${name.slice(6, 8)}T${name.slice(8, 10)}:${name.slice(10, 12)}:${name.slice(12, 14)}Z`;
const feed = (names: string[]) =>
  `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${names.map((n) => `<entry><title>t</title><updated>${updatedOf(n)}</updated><link type="application/xml" href="${BASE}/${n}.xml"/></entry>`).join("")}</feed>`;

const KOCHI = [
  "20261202050000_0_VPWP50_390000",
  "20261202050000_0_VPFD61_390000",
  "20261202050000_0_VPFD60_390000",
  "20261202110000_0_VPWP50_390000",
  "20261202110000_0_VPFD61_390000",
  "20261202110000_0_VPFW60_390000",
];
const OTHERS = ["20261202050000_0_VPWP50_380000", "20261202050000_0_VPFD51_390000", "20261202050000_0_VPWW55_390000"];

function server(names: string[], opts: { feedDown?: boolean; broken?: Set<string> } = {}) {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (url === OUTLOOK_FEED_SHORT || url === OUTLOOK_FEED_LONG) return opts.feedDown ? { ok: false, status: 503, text: async () => "" } : { ok: true, status: 200, text: async () => feed(names) };
    const name = /data\/([^/]+)\.xml$/.exec(url)?.[1] ?? "";
    if (opts.broken?.has(name)) return { ok: false, status: 500, text: async () => "" };
    return { ok: true, status: 200, text: async () => xmlOf(name) };
  };
  return { get, asked };
}
function bucket(opts: { corrupt?: boolean } = {}) {
  const m = new Map<string, Uint8Array>();
  const b: Bucket = {
    put: async (k, v) => void m.set(k, opts.corrupt ? new Uint8Array([31, 139, 8, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]) : new Uint8Array(v as Uint8Array)),
    get: async (k) => (m.has(k) ? { arrayBuffer: async () => m.get(k)!.slice().buffer } : null),
  };
  return { b, m };
}
const NOW = Date.parse("2026-12-02T03:00:00Z");

describe("警報の見通しの電文を残す（wpe-21）", () => {
  it("一覧の中から、高知県の4種類だけを選ぶ（ほかの県・ほかの種類は選ばない）", () => {
    const wanted = outlookWanted(feedEntries(feed([...KOCHI, ...OTHERS])));
    expect(wanted.map((e) => /data\/(.+)\.xml/.exec(e.url)![1]).sort()).toEqual([...KOCHI].sort());
  });

  it("原本は gzip で R2 に、D1 には索引だけ（XML は入れない）。読み戻すと同じ電文", async () => {
    const db = d1();
    const { b, m } = bucket();
    const r = await collectWarningOutlook(db, b, NOW, server([...KOCHI, ...OTHERS]).get);
    expect(r).toMatchObject({ added: OUTLOOK_PER_RUN, leftOver: 0, ok: true, feed: OUTLOOK_FEED_LONG });
    const rows = db.raw.prepare("SELECT id, kind, issued_at, hash, xml_bytes, gz_bytes, r2_key FROM warning_outlook_telegrams ORDER BY id").all() as { id: string; kind: string; hash: string; xml_bytes: number; gz_bytes: number; r2_key: string; issued_at: string }[];
    expect(rows.map((x) => x.kind).sort()).toEqual(["VPFD60", "VPFD61", "VPFD61", "VPFW60", "VPWP50", "VPWP50"]);
    const cols = (db.raw.prepare("PRAGMA table_info(warning_outlook_telegrams)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).not.toContain("xml");
    const big = rows.find((x) => x.kind === "VPWP50")!;
    expect(big.r2_key).toBe(`telegrams/warning-outlook/2026-12/${big.id}.xml.gz`);
    expect(big.gz_bytes).toBeLessThan(big.xml_bytes / 10);
    const back = new TextDecoder().decode(await gunzip(m.get(big.r2_key)! as Uint8Array<ArrayBuffer>));
    expect(sha(back)).toBe(big.hash);
    expect(back).toBe(xmlOf(big.id.replace(/\.xml$/, "")));
  });

  it("2回目は短い一覧で、残した物は取り直さない（1回ずつ）", async () => {
    const db = d1();
    const { b } = bucket();
    await collectWarningOutlook(db, b, NOW, server(KOCHI).get);
    const s = server(KOCHI);
    const r = await collectWarningOutlook(db, b, NOW + 5 * 60_000, s.get);
    expect(r).toMatchObject({ added: 0, feed: OUTLOOK_FEED_SHORT, ok: true });
    expect(s.asked).toEqual([OUTLOOK_FEED_SHORT]);
  });

  it("1回に取るのは数通まで。残りは次の回に（取り残しがある間は長い一覧）", async () => {
    const many = Array.from({ length: 10 }, (_, i) => `202612${String(1 + Math.floor(i / 4)).padStart(2, "0")}${String(5 + (i % 4) * 6).padStart(2, "0")}0000_0_VPWP50_390000`);
    const db = d1();
    const { b } = bucket();
    expect(await collectWarningOutlook(db, b, NOW, server(many).get)).toMatchObject({ added: OUTLOOK_PER_RUN, leftOver: 10 - OUTLOOK_PER_RUN });
    expect(await collectWarningOutlook(db, b, NOW + 5 * 60_000, server(many).get)).toMatchObject({ added: 10 - OUTLOOK_PER_RUN, leftOver: 0, feed: OUTLOOK_FEED_LONG });
  });

  it("一覧が読めない・電文が読めない・R2 から読み戻した物が違う：残さず、記録して次の回に", async () => {
    const db = d1();
    const { b } = bucket();
    expect(await collectWarningOutlook(db, b, NOW, server(KOCHI, { feedDown: true }).get)).toMatchObject({ ok: false, added: 0 });
    expect(await collectWarningOutlook(db, b, NOW + 60_000, server(KOCHI, { broken: new Set([KOCHI[0]]) }).get)).toMatchObject({ ok: false, added: KOCHI.length - 1 });
    const bad = bucket({ corrupt: true });
    const db2 = d1();
    expect(await collectWarningOutlook(db2, bad.b, NOW, server(KOCHI.slice(0, 1)).get)).toMatchObject({ ok: false, added: 0 });
    expect(db2.raw.prepare("SELECT COUNT(*) AS n FROM warning_outlook_telegrams").get()).toEqual({ n: 0 });
    const log = db.raw.prepare("SELECT ok, error FROM warning_outlook_fetch_log ORDER BY at").all() as { ok: number; error: string }[];
    expect(log[0]).toMatchObject({ ok: 0 });
    expect(log[0].error).toMatch(/503/);
  });

  it("R2 が無いときは取りに行かずに失敗として記録", async () => {
    const db = d1();
    const s = server(KOCHI);
    expect(await collectWarningOutlook(db, undefined, NOW, s.get)).toMatchObject({ ok: false });
    expect(s.asked).toEqual([]);
  });

  it("見張りの数：種類ごとの通数・大きさ（直近30日）、最後にうまくいった回、24時間の失敗", async () => {
    const db = d1();
    const { b } = bucket();
    await collectWarningOutlook(db, b, NOW, server(KOCHI).get);
    const h = await warningOutlookHealth(db, NOW + 60_000);
    expect(h.last30Days.map((k) => [k.kind, k.n])).toEqual([["VPFD60", 1], ["VPFD61", 2], ["VPFW60", 1], ["VPWP50", 2]]);
    expect(h.lastOk).toBe(new Date(NOW).toISOString());
    expect(h.fetchFailuresLastDay).toBe(0);
  });
});
