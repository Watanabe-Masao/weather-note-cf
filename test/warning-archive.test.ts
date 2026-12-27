// 警報・注意報の電文 (worker/src/warningArchive.ts) on a D1 stand-in, with JMA's own telegrams of #267
// (test/fixtures/warnings, 出典：気象庁) behind a made-up 随時 feed: 高知県's VPWW53 and VPWW55〜61 are
// kept as issued, once each; a feed or a telegram that could not be read is logged and taken on a later
// run; and the copy in R2 reads back to the same telegram.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { health } from "../worker/src/health";
import { type Bucket, copyTelegrams } from "../worker/src/r2Archive";
import { gunzip } from "../worker/src/r2Files";
import { judgeHealth } from "../shared/healthJudge";
import { collectWarnings, FEED_LONG, FEED_SHORT, isWanted, KINDS_ADDED_AT, kochiUnkept, WARNING_KINDS } from "../worker/src/warningArchive";
import { d1 } from "./d1";

const DIR = new URL("./fixtures/warnings/", import.meta.url);
const NAMES = readdirSync(DIR).map((f) => f.replace(/\.xml$/, "")).sort();
const telegram = (name: string) => readFileSync(new URL(`${name}.xml`, DIR), "utf8");
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const BASE = "https://www.data.jma.go.jp/developer/xml/data";
const updatedOf = (name: string) => `${name.slice(0, 4)}-${name.slice(4, 6)}-${name.slice(6, 8)}T${name.slice(8, 10)}:${name.slice(10, 12)}:${name.slice(12, 14)}Z`;
const entry = (name: string) => `<entry><title>t</title><updated>${updatedOf(name)}</updated><link type="application/xml" href="${BASE}/${name}.xml"/></entry>`;
const feed = (names: string[]) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${names.map(entry).join("")}</feed>`;

/** 高知県's VPWW53 and R06 telegrams among the samples (the ones to keep), written out. */
const KOCHI = [
  "20261110192917_0_VPWW59_390000",
  "20261115134151_0_VPWW53_390000",
  "20261116191810_0_VPWW58_390000",
  "20261116191823_0_VPWW53_390000",
  "20261117010534_0_VPWW58_390000",
  "20261117010549_0_VPWW53_390000",
  "20261117044257_0_VPHW50_390000",
  "20261117044910_0_VPWW61_390000",
  "20261117044919_0_VPWW53_390000",
];

function server(names: string[], opts: { feedDown?: boolean; broken?: Set<string>; extra?: Record<string, string> } = {}) {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (url === FEED_SHORT || url === FEED_LONG) {
      if (opts.feedDown) return { ok: false, status: 503, text: async () => "" };
      return { ok: true, status: 200, text: async () => feed(names) };
    }
    const name = /data\/([^/]+)\.xml$/.exec(url)?.[1] ?? "";
    if (opts.broken?.has(name)) return { ok: false, status: 500, text: async () => "" };
    const body = opts.extra?.[name] ?? telegram(name);
    return { ok: true, status: 200, text: async () => body };
  };
  return { get, asked };
}

const T0 = Date.parse("2026-11-17T14:00:00+09:00");
const MIN = 60_000;

describe("警報・注意報の電文：集める", () => {
  it("keeps 高知県's VPWW53, VPWW55〜61 and the 竜巻注意 news (VPHW50) as issued, once each; not VPWW54, 早期注意, other prefectures", async () => {
    expect(NAMES).toHaveLength(14); // the samples of #267: also VPWW54, VPFD60・61, VPFW60, VPHW50, and 大阪's VPWW55
    const db = d1();
    const s = server(NAMES);
    const r = await collectWarnings(db, T0, s.get);
    expect(r).toMatchObject({ added: KOCHI.length, ok: true, leftOver: 0, feed: FEED_LONG }); // the first run reads the 7 days
    const kept = db.raw.prepare("SELECT id, kind, office, url, issued_at, fetched_at, hash, xml, parser FROM warning_telegrams ORDER BY id").all() as Record<string, unknown>[];
    expect(kept.map((k) => k.id)).toEqual(KOCHI);
    for (const k of kept) {
      const xml = telegram(String(k.id));
      expect(k.xml).toBe(xml); // whole, as JMA issued it
      expect(k.hash).toBe(sha(xml));
      expect(k.office).toBe("390000");
      expect(k.kind).toBe(/_(VP[A-Z]{2}\d\d)_/.exec(String(k.id))![1]);
      expect(k.url).toBe(`${BASE}/${k.id}.xml`);
      expect(k.issued_at).toMatch(/^2026-11-\d\dT\d\d:\d\d:00\+09:00$/); // JMA's 発表時刻, JST
      expect(k.fetched_at).toBe(new Date(T0).toISOString()); // UTC
      expect(k.parser).toBe(0); // not read yet
    }
    expect(kept.find((k) => k.id === "20261116191823_0_VPWW53_390000")?.issued_at).toBe("2026-11-17T04:18:00+09:00");
    expect(db.raw.prepare("SELECT feed, ok, entries, wanted, added, left_over, error FROM warning_fetch_log").all()).toEqual([
      { feed: "long", ok: 1, entries: NAMES.length, wanted: KOCHI.length, added: KOCHI.length, left_over: 0, error: null },
    ]);
  });

  it("does not keep (nor fetch) a telegram twice, even when the feed lists it twice", async () => {
    const db = d1();
    const twice = [...NAMES, KOCHI[0]];
    expect((await collectWarnings(db, T0, server(twice).get)).added).toBe(KOCHI.length);
    const s = server(twice);
    const again = await collectWarnings(db, T0 + 5 * MIN, s.get);
    expect(again).toMatchObject({ added: 0, ok: true, feed: FEED_SHORT }); // the short feed, once it is caught up
    expect(s.asked).toEqual([FEED_SHORT]); // nothing fetched again
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM warning_telegrams").get()).toEqual({ n: KOCHI.length });
  });

  it("logs a run that could not read the feed, and takes what it missed on the next", async () => {
    const db = d1();
    await collectWarnings(db, T0, server(KOCHI.slice(0, 2)).get);
    const down = await collectWarnings(db, T0 + 5 * MIN, server(KOCHI, { feedDown: true }).get);
    expect(down).toMatchObject({ ok: false, added: 0 });
    expect(db.raw.prepare("SELECT ok, error FROM warning_fetch_log WHERE ok = 0").all()).toEqual([{ ok: 0, error: "Error: feed HTTP 503" }]);
    const next = await collectWarnings(db, T0 + 10 * MIN, server(KOCHI).get);
    expect(next).toMatchObject({ ok: true, added: KOCHI.length - 2 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM warning_telegrams").get()).toEqual({ n: KOCHI.length });
  });

  it("after a stretch it could not read (longer than the short feed reaches), reads the long feed", async () => {
    const db = d1();
    await collectWarnings(db, T0, server([]).get); // "no entries": a failure
    await collectWarnings(db, T0 + 5 * MIN, server(KOCHI.slice(0, 1)).get);
    for (let i = 1; i <= 3; i++) await collectWarnings(db, T0 + i * 3 * 3_600_000, server(KOCHI, { feedDown: true }).get);
    const back = await collectWarnings(db, T0 + 10 * 3_600_000, server(KOCHI).get);
    expect(back).toMatchObject({ feed: FEED_LONG, ok: true, added: KOCHI.length - 1 });
  });

  it("logs a telegram that could not be fetched, keeps the rest, and takes it on the next run", async () => {
    const db = d1();
    const bad = KOCHI[1];
    const r = await collectWarnings(db, T0, server(KOCHI, { broken: new Set([bad]) }).get);
    expect(r).toMatchObject({ ok: false, added: KOCHI.length - 1 });
    expect(db.raw.prepare("SELECT ok, error FROM warning_fetch_log").get()).toEqual({ ok: 0, error: `Error: ${bad}: HTTP 500` });
    const s = server(KOCHI);
    expect(await collectWarnings(db, T0 + 5 * MIN, s.get)).toMatchObject({ ok: true, added: 1 });
    expect(s.asked.filter((u) => u.endsWith(`${bad}.xml`))).toHaveLength(1);
  });

  it("does not keep a page that is not a telegram", async () => {
    const db = d1();
    const r = await collectWarnings(db, T0, server(KOCHI.slice(0, 1), { extra: { [KOCHI[0]]: "<html>maintenance</html>" } }).get);
    expect(r).toMatchObject({ ok: false, added: 0 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM warning_telegrams").get()).toEqual({ n: 0 });
  });

  it("catches a long backlog up over runs, the oldest first (the one nearest to falling out of the feed)", async () => {
    const db = d1();
    const xml = telegram(KOCHI[0]);
    const many = Array.from({ length: 40 }, (_, i) => {
      const stamp = new Date(Date.UTC(2026, 10, 10, 0, 0) + i * 3 * 3_600_000).toISOString().slice(0, 19).replace(/[-:T]/g, "");
      return `${stamp}_0_VPWW53_390000`;
    });
    const s = server(many, { extra: Object.fromEntries(many.map((n) => [n, xml])) });
    const first = await collectWarnings(db, T0, s.get);
    expect(first).toMatchObject({ added: 25, leftOver: 15 });
    expect(db.raw.prepare("SELECT MIN(id) AS a, MAX(id) AS b FROM warning_telegrams").get()).toEqual({ a: many[0], b: many[24] });
    const second = await collectWarnings(db, T0 + 5 * MIN, s.get);
    expect(second).toMatchObject({ feed: FEED_LONG, added: 15, leftOver: 0 }); // still owed: the long feed again
  });
});

// 指定河川洪水予報・水位周知河川の情報（dt-5、2026-12-15）：種類の取り出しを VX にも広げた。保存するのは
// 高知県（390000）の VXKO50〜52・VXSU50〜59 だけ。今の VP の種類の取り出し方は変わらない。
// VXKO の電文の実物は手元に無いので、中身は作った最小の電文（気象庁のものではない）。
describe("警報・注意報の電文：洪水予報・水位周知河川（dt-5）", () => {
  const url = (name: string) => `${BASE}/${name}.xml`;

  it("keeps 高知県's VXKO50〜52 (四万十川・仁淀川・物部川) and VXSU50〜59", () => {
    for (const k of ["VXKO50", "VXKO51", "VXKO52", ...Array.from({ length: 10 }, (_, i) => `VXSU5${i}`)]) {
      expect(isWanted(url(`20261221010000_0_${k}_390000`)), k).toBe(true);
    }
  });

  it("does not keep another prefecture's VXKO (the number is per prefecture: 秋田 has a VXKO51 too), nor other VX kinds", () => {
    expect(isWanted(url("20240725013013_0_VXKO51_050000"))).toBe(false); // 秋田（雄物川上流）
    expect(isWanted(url("20240725004724_0_VXKO53_060000"))).toBe(false); // 山形
    expect(isWanted(url("20261221010000_0_VXKO51_380000"))).toBe(false); // 愛媛
    expect(isWanted(url("20261221010000_0_VXKO53_390000"))).toBe(false); // 高知に無い番号
    expect(isWanted(url("20261221010000_0_VXKO70_390000"))).toBe(false); // 県と共同の番号（高知では取らない）
    expect(isWanted(url("20261221010000_0_VXWW50_390000"))).toBe(false); // 土砂災害警戒情報（VPWW56 で取っている）
    expect(isWanted(url("20261221010000_0_VXSU60_390000"))).toBe(false); // VXSU は 50〜59 まで
  });

  it("reads the VP kinds as before: for every sample and every kept kind, the same answer as the old VP-only reading", () => {
    const oldKind = (u: string) => /_(VP[A-Z]{2}\d\d)_/.exec(u)?.[1] ?? "";
    const vp = (WARNING_KINDS as readonly string[]).filter((k) => k.startsWith("VP"));
    const oldWanted = (u: string) => vp.includes(oldKind(u)) && /_390000\.xml$/.test(u);
    const names = [
      ...NAMES,
      ...vp.flatMap((k) => [`20261221010000_0_${k}_390000`, `20261221010000_0_${k}_270000`]),
      "20261117044257_0_VPWW54_390000", "20261117044257_0_VPWP50_390000", "20261117044257_0_VPFD61_390000",
    ];
    for (const n of names) expect(isWanted(url(n)), n).toBe(oldWanted(url(n)));
    expect(names.filter((n) => isWanted(url(n)))).toHaveLength(KOCHI.length + vp.length); // 保存するものが実際にある（空で通らない）
  });

  it("keeps a 高知 VXKO51 whole, with its kind, beside the warnings (the same table, once)", async () => {
    const db = d1();
    const name = "20261221010000_0_VXKO51_390000";
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Report xmlns="http://xml.kishou.go.jp/jmaxml1/"><Head xmlns="http://xml.kishou.go.jp/jmaxml1/informationBasis1/"><ReportDateTime>2026-12-21T10:00:00+09:00</ReportDateTime></Head></Report>`;
    const other = "20261221010000_0_VXKO51_050000";
    const r = await collectWarnings(db, T0, server([KOCHI[0], name, other], { extra: { [name]: xml } }).get);
    expect(r).toMatchObject({ ok: true, added: 2 });
    expect(db.raw.prepare("SELECT id, kind, office, issued_at, hash, xml FROM warning_telegrams ORDER BY id").all()).toEqual([
      expect.objectContaining({ id: KOCHI[0], kind: "VPWW59", office: "390000" }),
      { id: name, kind: "VXKO51", office: "390000", issued_at: "2026-12-21T10:00:00+09:00", hash: sha(xml), xml },
    ]);
  });
});

// 気象解説情報（2026-12-27）：全般・四国地方・高知県の3つだけ。中身は作った最小の電文（気象庁のものではない）。
describe("警報・注意報の電文：気象解説情報", () => {
  const url = (name: string) => `${BASE}/${name}.xml`;
  const three = ["20261225200353_0_VPCJ51_370000", "20261225203628_0_VPFJ51_390000", "20261226073838_0_VPZJ51_010000"];
  const xml = (n: string) => `<Report><Head><Title>${n}</Title><ReportDateTime>2026-12-26T05:00:00+09:00</ReportDateTime></Head></Report>`;

  it("種類と番号の組で選ぶ。ほかの地方・県、古い形の50番、組の合わない番号は取らない", () => {
    for (const n of three) expect(isWanted(url(n)), n).toBe(true);
    for (const k of ["VPCJ51_270000", "VPFJ51_380000", "VPFJ50_390000", "VPCJ50_370000", "VPZJ50_010000", "VPFJ51_370000", "VPZJ51_390000", "VPWW53_010000", "VPWW55_370000"])
      expect(isWanted(url(`20261226000000_0_${k}`)), k).toBe(false);
  });

  it("足したあとの最初の回だけ、短い一覧で足りていても長い一覧を読み、7日分を取る。読めなければ次の回も長い方", async () => {
    const db = d1();
    const added = Date.parse(KINDS_ADDED_AT);
    await collectWarnings(db, added - 5 * MIN, server(KOCHI).get); // 足す前。長い一覧を読めている
    const names = [...KOCHI, ...three];
    const extra = Object.fromEntries(three.map((n) => [n, xml(n)]));
    expect(await collectWarnings(db, added, server(names, { feedDown: true }).get)).toMatchObject({ feed: FEED_LONG, ok: false });
    expect(await collectWarnings(db, added + 5 * MIN, server(names, { extra }).get)).toMatchObject({ feed: FEED_LONG, ok: true, added: 3 });
    expect(await collectWarnings(db, added + 10 * MIN, server(names, { extra }).get)).toMatchObject({ feed: FEED_SHORT, added: 0 });
    expect(db.raw.prepare("SELECT kind, office, xml FROM warning_telegrams WHERE kind LIKE 'VP_J51' ORDER BY id").all()).toEqual([
      { kind: "VPCJ51", office: "370000", xml: xml(three[0]) },
      { kind: "VPFJ51", office: "390000", xml: xml(three[1]) },
      { kind: "VPZJ51", office: "010000", xml: xml(three[2]) },
    ]);
  });
});

// 見張り（dt-8）：高知地方気象台の洪水予報・水位周知河川なのに、末尾の番号が違って保存しない電文を数える。
// author の name の形は 2024-07-25 の随時の長期一覧の写し（「湯沢河川国道事務所 秋田地方気象台」の形）に合わせた。
// 高知の河川事務所の名前と 390001 は作ったもの。
describe("警報・注意報の電文：高知の洪水予報の取りこぼしの見張り（dt-8）", () => {
  const withAuthor = (name: string, author: string) =>
    `<entry><title>指定河川洪水予報</title><id>${BASE}/${name}.xml#r1</id><updated>${updatedOf(name)}</updated><author><name>${author}</name></author><link type="application/xml" href="${BASE}/${name}.xml"/></entry>`;
  const atom = (es: string[]) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${es.join("")}</feed>`;
  const KOCHI_JMA = "高知河川国道事務所 高知地方気象台";

  it("counts 高知地方気象台's VXKO / VXSU whose number is not 390000 (once each); not other offices', not the kept 390000 ones, not 高知's VPWW", () => {
    const feedXml = atom([
      withAuthor("20261221010000_0_VXKO51_390001", KOCHI_JMA), // 数える
      withAuthor("20261221010000_0_VXKO51_390001", KOCHI_JMA), // 同じ電文がもう一度：1 回だけ
      withAuthor("20261221020000_0_VXSU50_390001", "高知地方気象台"), // 数える（共同でない形も）
      withAuthor("20240725013013_0_VXKO51_050000", "湯沢河川国道事務所 秋田地方気象台"), // 他県
      withAuthor("20261221010000_0_VXKO51_390000", KOCHI_JMA), // 保存する方
      withAuthor("20261221010000_0_VPWW53_390001", "高知地方気象台"), // 高知の警報（洪水予報でない）
      withAuthor("20261221010000_0_VXKO70_390001", "高知県 高知地方気象台"), // 取っていない番号
      withAuthor("20261221010000_0_VXKO52_390001", ""), // 発表した所が分からない
    ]);
    expect(kochiUnkept(feedXml)).toEqual(["20261221010000_0_VXKO51_390001", "20261221020000_0_VXSU50_390001"]);
  });

  it("keeps what it counted in warning_unkept once each over runs, saves the rest as before, and tells /api/health the count and the newest", async () => {
    const db = d1();
    const odd = ["20261221010000_0_VXKO51_390001", "20261222030000_0_VXKO52_390001"];
    const kochiOk = "20261221010000_0_VXKO51_390000";
    const xml = `<?xml version="1.0"?><Report xmlns="http://xml.kishou.go.jp/jmaxml1/"><Head xmlns="http://xml.kishou.go.jp/jmaxml1/informationBasis1/"><ReportDateTime>2026-12-21T10:00:00+09:00</ReportDateTime></Head></Report>`;
    const asked: string[] = [];
    const listed = (names: string[]) =>
      atom([
        ...KOCHI.map(entry),
        ...names.map((n) => withAuthor(n, KOCHI_JMA)),
        withAuthor(kochiOk, KOCHI_JMA),
        withAuthor("20240725013013_0_VXKO51_050000", "湯沢河川国道事務所 秋田地方気象台"),
      ]);
    const get = (names: string[]) => async (url: string) => {
      asked.push(url);
      if (url === FEED_SHORT || url === FEED_LONG) return { ok: true, status: 200, text: async () => listed(names) };
      const name = /data\/([^/]+)\.xml$/.exec(url)?.[1] ?? "";
      return { ok: true, status: 200, text: async () => (name === kochiOk ? xml : telegram(name)) };
    };
    expect(await collectWarnings(db, T0, get(odd.slice(0, 1)))).toMatchObject({ ok: true, added: KOCHI.length + 1 }); // 保存の仕方は今のまま
    expect(asked.filter((u) => u.includes("390001"))).toEqual([]); // 数えるだけで、取りに行かない
    await collectWarnings(db, T0 + 5 * MIN, get(odd)); // 同じ 1 通がまた載る＋新しい 1 通
    expect(db.raw.prepare("SELECT id, kind, office, author, seen_at FROM warning_unkept ORDER BY id").all()).toEqual([
      { id: odd[0], kind: "VXKO51", office: "390001", author: KOCHI_JMA, seen_at: new Date(T0).toISOString() },
      { id: odd[1], kind: "VXKO52", office: "390001", author: KOCHI_JMA, seen_at: new Date(T0 + 5 * MIN).toISOString() },
    ]);
    expect((await health(db, T0 + 10 * MIN)).state.warnings.unkeptKochi).toEqual({ count: 2, latest: odd[1], recent: 2 });
    // 表の一覧（TABLES、dt-10）：行の数と、1 日のうちに初めて見た数（seen_at）
    expect((await health(db, T0 + 10 * MIN)).tables.warning_unkept).toEqual({ rows: 2, lastDay: 2 });
    expect((await health(db, T0 + 86_400_000 + 2 * MIN)).tables.warning_unkept).toEqual({ rows: 2, lastDay: 1 });
    // recent（dt-9）：初めて見てから 7 日以内の数。1 通目は 7 日を過ぎ、2 通目はまだ（表には両方残る）
    expect((await health(db, T0 + 7 * 86_400_000 + 2 * MIN)).state.warnings.unkeptKochi).toEqual({ count: 2, latest: odd[1], recent: 1 });
    expect((await health(db, T0 + 7 * 86_400_000 + 6 * MIN)).state.warnings.unkeptKochi).toEqual({ count: 2, latest: odd[1], recent: 0 });
  });

  it("a failure to write warning_unkept does not stop the saving", async () => {
    const db = d1();
    const f = faulty(db, { failWrites: (q) => q.includes("INTO warning_unkept"), times: 5 });
    const s = server(KOCHI);
    const r = await collectWarnings(f.db, T0, async (url) =>
      url === FEED_LONG || url === FEED_SHORT ? { ok: true, status: 200, text: async () => atom([...KOCHI.map(entry), withAuthor("20261221010000_0_VXKO51_390001", KOCHI_JMA)]) } : s.get(url),
    );
    expect(r).toMatchObject({ ok: true, added: KOCHI.length });
  });

  it("counts nothing in the 2024-07-25 shape of other prefectures' feeds, nor in a feed without authors", () => {
    expect(kochiUnkept(atom([withAuthor("20240725045105_0_VXKO53_060000", "新庄河川事務所 山形地方気象台")]))).toEqual([]);
    expect(kochiUnkept(feed(NAMES))).toEqual([]);
  });
});

// 毎時の見張り（dt-9）：保存しなかった高知の洪水予報が 7 日以内にあれば異常。7 日を過ぎたものだけなら終わる。
describe("警報・注意報の電文：保存しなかった高知の洪水予報を毎時の見張りで知らせる（dt-9）", () => {
  const now = Date.parse("2026-12-22T00:00:00Z");
  const base = {
    state: { forecastLastOk: new Date(now).toISOString(), typhoonLastOk: new Date(now).toISOString(), openAlerts: [], accountErrorsLastDay: [] },
    room: { d1Size: null, d1WritesMonth: { percent: 1 }, r2: { percentOfFree: 1 }, cron: { runsLastDay: 288, stages: [] } },
    waste: { unparsed: 0, parseFailed: 0, fetchFailuresLastDay: 0 },
  };
  const judge = (unkeptKochi?: { count: number; latest: string | null; recent?: number }) =>
    judgeHealth({ ...base, state: { ...base.state, warnings: { lastOk: new Date(now).toISOString(), fetchFailuresLastDay: 0, ...(unkeptKochi ? { unkeptKochi } : {}) } } }, now);
  const LATEST = "20261221010000_0_VXKO51_390001";

  it("7 日以内に初めて見たものが 1 通で異常。文に通数といちばん新しい id", () => {
    const j = judge({ count: 1, latest: LATEST, recent: 1 });
    expect(j.problems).toEqual([{ key: "warningUnkept", text: `高知の洪水予報 1通を保存していません（いちばん新しい ${LATEST}）。7日のうちに WARNING_OFFICES を直さないと取り戻せません。` }]);
    expect(j.notes).toEqual([]);
  });
  it("7 日を過ぎたもの（もう取り戻せない）だけなら異常にしない（count が残っていても）", () => {
    expect(judge({ count: 3, latest: LATEST, recent: 0 })).toMatchObject({ problems: [], notes: [] });
  });
  it("health の欄が無い・recent が無い（古い形）なら判定しない", () => {
    expect(judge(undefined)).toMatchObject({ problems: [], notes: [] });
    expect(judge({ count: 3, latest: LATEST })).toMatchObject({ problems: [], notes: [] });
  });
});

describe("警報・注意報の電文：R2 の写しと health", () => {
  function bucket() {
    const files = new Map<string, Uint8Array>();
    const b: Bucket = {
      put: async (k, v) => void files.set(k, new Uint8Array(v instanceof Uint8Array ? v : new Uint8Array(v))),
      get: async (k) => (files.has(k) ? { arrayBuffer: async () => files.get(k)!.slice().buffer } : null),
    };
    return { b, files };
  }

  it("copies each to telegrams/warning/YYYY-MM/<id>.xml.gz, and it reads back to the telegram", async () => {
    const db = d1();
    await collectWarnings(db, T0, server(KOCHI).get);
    const { b, files } = bucket();
    expect(await copyTelegrams(db, b, T0 + MIN)).toEqual({ copied: KOCHI.length, failed: 0 });
    for (const id of KOCHI) {
      const issued = (db.raw.prepare("SELECT issued_at FROM warning_telegrams WHERE id = ?").get(id) as { issued_at: string }).issued_at;
      const key = `telegrams/warning/${issued.slice(0, 7)}/${id}.xml.gz`;
      expect(new TextDecoder().decode(await gunzip(new Uint8Array(files.get(key)!)))).toBe(telegram(id));
    }
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM archive_copies WHERE source = 'warning'").get()).toEqual({ n: KOCHI.length });
    expect(await copyTelegrams(db, b, T0 + 2 * MIN)).toEqual({ copied: 0, failed: 0 }); // once
  });

  it("says in /api/health how many are kept, the latest of each kind, how many R2 has not, and the failures — counts only", async () => {
    const db = d1();
    expect((await health(db, T0)).state.warnings).toEqual({ telegrams: 0, latest: {}, notCopiedToR2: 0, lastOk: null, fetchFailuresLastDay: 0, unkeptKochi: { count: 0, latest: null, recent: 0 }, outlook: { last30Days: [], lastOk: null, fetchFailuresLastDay: 0 } });
    expect((await health(db, T0)).tables.warning_unkept).toBeUndefined(); // 表がまだ無い（最初の回の前）：ほかの表と同じく出さず、health は壊れない
    await collectWarnings(db, T0, server(KOCHI).get);
    expect((await health(db, T0)).tables.warning_unkept).toEqual({ rows: 0, lastDay: 0 }); // 表はあるが 0 行
    await collectWarnings(db, T0 + 5 * MIN, server(KOCHI, { feedDown: true }).get);
    await copyTelegrams(db, bucket().b, T0 + 6 * MIN, 2);
    const h = await health(db, T0 + 10 * MIN);
    expect(h.state.warnings).toMatchObject({
      telegrams: KOCHI.length,
      latest: { VPHW50: "2026-11-17T13:42:00+09:00", VPWW53: "2026-11-17T13:49:00+09:00", VPWW58: "2026-11-17T10:05:00+09:00", VPWW59: "2026-11-11T04:29:00+09:00", VPWW61: "2026-11-17T13:49:00+09:00" },
      notCopiedToR2: KOCHI.length - 2,
      lastOk: new Date(T0).toISOString(),
      fetchFailuresLastDay: 1,
    });
    expect(h.waste.notCopiedToR2).toBe(KOCHI.length - 2);
    expect(h.tables.warning_telegrams).toEqual({ rows: KOCHI.length, lastDay: KOCHI.length });
  });
});

// 障害テスト（#299 P0）：D1 に書けない回・途中で切れた回のあとも、次の回で欠けずに取り戻し、重ならない。
import { faulty } from "./faults";
describe("警報・注意報の電文：障害のあと", () => {
  it("電文の保存が D1 に書けなかった回のあと、次の回で取り戻し、1通ずつ", async () => {
    const db = d1();
    const f = faulty(db, { failWrites: (q) => q.includes("INTO warning_telegrams"), times: 3 });
    const r = await collectWarnings(f.db, T0, server(KOCHI).get);
    expect(r).toMatchObject({ ok: false, added: KOCHI.length - 3 });
    expect(await collectWarnings(db, T0 + 5 * MIN, server(KOCHI).get)).toMatchObject({ ok: true, added: 3 });
    expect(db.raw.prepare("SELECT COUNT(*) AS n, COUNT(DISTINCT id) AS d FROM warning_telegrams").get()).toEqual({ n: KOCHI.length, d: KOCHI.length });
  });
  it("途中で切れた回（記録も書けない）のあと、次の回で残りを取り、1通ずつ", async () => {
    const db = d1();
    const f = faulty(db, { cutAfterWrites: 4 });
    await collectWarnings(f.db, T0, server(KOCHI).get).catch(() => {});
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM warning_telegrams").get()).toEqual({ n: 4 });
    // 切れた回は記録が無い：次の回は前の「うまくいった回」が無いので長い一覧から読む
    expect(await collectWarnings(db, T0 + 5 * MIN, server(KOCHI).get)).toMatchObject({ ok: true, added: KOCHI.length - 4, feed: FEED_LONG });
    expect(db.raw.prepare("SELECT COUNT(*) AS n, COUNT(DISTINCT id) AS d FROM warning_telegrams").get()).toEqual({ n: KOCHI.length, d: KOCHI.length });
  });
  it("定時処理が何回か抜けても（短い一覧の届く間なら）、次の回で取り戻す", async () => {
    const db = d1();
    await collectWarnings(db, T0, server(KOCHI.slice(0, 2)).get);
    // 1時間（12回）抜けた後
    expect(await collectWarnings(db, T0 + 65 * MIN, server(KOCHI).get)).toMatchObject({ ok: true, added: KOCHI.length - 2, feed: FEED_SHORT });
  });
});
