import { describe, expect, it } from "vitest";
import type { XmlCircle, XmlTelegram, XmlTime } from "../shared/typhoonXml";
import { ensureSchema } from "../worker/src/accounts/schema";
import { ensureTyphoonSchema } from "../worker/src/typhoonArchive";
import { migrate } from "../worker/src/migrate";
import { checkTyphoonSettings, inHours, runTyphoonNotify, saveTyphoonSettings, TYPHOON_NOTIFY_MIGRATIONS, TYPHOON_NOTIFY_SCHEMA } from "../worker/src/typhoonNotify";
import type { Subscription } from "../worker/src/webpush";
import { d1 } from "./d1";

// 高知 (47893): 33°33.8′N 133°33.1′E.
const KOCHI = { lat: 33.563, lon: 133.552 };
const circle = (lat: number, lon: number, km: number): XmlCircle => ({ lat, lon, radius: { long: km, short: km, dir: null } });
const time = (validAt: string, hours: number, x: Partial<XmlTime>): XmlTime => ({
  part: hours ? "予報" : "実況",
  validAt,
  hours,
  typhoonClass: null,
  lat: null,
  lon: null,
  location: null,
  pressure: null,
  windKt: null,
  gustKt: null,
  storm: null,
  gale: null,
  warning: null,
  probability: null,
  ...x,
});
/** A 32号 announcement: now far to the south (or over 高知 with `galeHere`), and, with `warnHere`, a 暴風警戒域 over 高知 a day ahead. */
function telegram(issuedAt: string, { warnHere = false, galeHere = false, number = "2632" } = {}): XmlTelegram {
  const t0 = Date.parse(issuedAt);
  const iso = (h: number) => new Date(t0 + h * 3_600_000 + 9 * 3_600_000).toISOString().slice(0, 19) + "+09:00";
  return {
    kind: "VPTW60",
    issuedAt,
    targetAt: issuedAt,
    infoType: "発表",
    number,
    name: "CEMPAKA",
    nameKana: "チェンパカ",
    remark: null,
    problems: [],
    times: [
      time(iso(0), 0, galeHere ? { lat: 33, lon: 133.5, gale: circle(33, 133.5, 300), storm: circle(33, 133.5, 100) } : { lat: 25, lon: 131, gale: circle(25, 131, 300) }),
      time(iso(24), 24, { lat: 30, lon: 133, warning: warnHere ? circle(KOCHI.lat, KOCHI.lon, 150) : circle(28, 131, 150) }),
    ],
  };
}

async function setup() {
  const db = d1();
  await ensureSchema(db);
  await ensureTyphoonSchema(db);
  db.raw.prepare("INSERT INTO users (id, login_id, pw_hash, pw_salt, pw_iter, research_id, created_at) VALUES ('A', 'A', 'h', 's', 1, 'rA', 0)").run();
  db.raw.prepare("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://push.test/a', 'A', 'p', 'a', 0)").run();
  const settings = (from = "07:00", to = "22:00") =>
    db.raw.prepare("INSERT INTO typhoon_notify_settings (user_id, enabled, station, hours_from, hours_to, updated_at) VALUES ('A', 1, '47893', ?, ?, 0)").run(from, to);
  let n = 0;
  const announce = (t: XmlTelegram) =>
    db.raw
      .prepare("INSERT INTO typhoon_telegrams (id, kind, url, number, issued_at, target_at, fetched_at, hash, xml, parsed, parser) VALUES (?, 'VPTW60', 'u', ?, ?, ?, ?, 'h', '<x/>', ?, 1)")
      .run(`t${++n}`, t.number, t.issuedAt, t.targetAt, t.issuedAt, JSON.stringify(t));
  const sent: { title: string; body: string; url: string }[] = [];
  const send = async (_s: Subscription, m: unknown) => (sent.push(m as { title: string; body: string; url: string }), 201);
  const log = () => db.raw.prepare("SELECT kind, devices FROM typhoon_notify_found ORDER BY kind, user_id").all();
  return { db, settings, announce, send, sent, log };
}

describe("台風の目安の通知", () => {
  it("holds a warning found at night until the hours open, then sends it once", async () => {
    const { db, settings, announce, send, sent, log } = await setup();
    settings();
    announce(telegram("2026-11-17T01:45:00+09:00", { warnHere: true }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-17T02:00:00+09:00"), send)).toBe(0);
    expect(log()).toEqual([{ kind: "warning", devices: null }]); // found, waiting
    expect(await runTyphoonNotify(db, Date.parse("2026-11-17T07:00:00+09:00"), send)).toBe(1);
    expect(sent[0].title).toBe("台風32号：高知が暴風警戒域に入る予報");
    expect(sent[0].body).toMatch(/^11\/18（水）2時ごろから。Weather Note の目安です。/);
    expect(sent[0].url).toBe("/?typhoon=32");
    expect(await runTyphoonNotify(db, Date.parse("2026-11-17T07:05:00+09:00"), send)).toBe(0); // once
  });

  it("tells a gale entry once, and the 暴風域 by its name", async () => {
    const { db, settings, announce, send, sent } = await setup();
    settings();
    announce(telegram("2026-11-18T09:45:00+09:00", { galeHere: true }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T10:00:00+09:00"), send)).toBe(1);
    expect(sent[0].title).toBe("台風32号：高知が暴風域に入りました");
    expect(sent[0].body).toMatch(/^9時の解析。Weather Note の目安です。/);
    announce(telegram("2026-11-18T12:45:00+09:00", { galeHere: true }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T13:00:00+09:00"), send)).toBe(0);
  });

  it("drops what is no longer so when the hours open: a warning no longer forecast, a gale entry long past", async () => {
    const { db, settings, announce, send, sent, log } = await setup();
    settings("09:00", "10:00");
    announce(telegram("2026-11-17T18:45:00+09:00", { warnHere: true, galeHere: true }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-17T19:00:00+09:00"), send)).toBe(0);
    announce(telegram("2026-11-18T08:45:00+09:00")); // the forecast moved away
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T09:00:00+09:00"), send)).toBe(0);
    expect(sent).toEqual([]);
    expect(log()).toEqual([
      { kind: "gale", devices: -1 },
      { kind: "warning", devices: -1 },
    ]);
  });

  it("番号の読めない台風の知らせも、失わずに送る。番号は言わない", async () => {
    const { db, settings, announce, send, sent, log } = await setup();
    settings();
    announce(telegram("2026-11-18T09:45:00+09:00", { galeHere: true, number: "TC-A" }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T10:00:00+09:00"), send)).toBe(1);
    expect(sent.map((m) => m.title)).toEqual(["台風：高知が暴風域に入りました"]);
    expect(log()).toEqual([{ kind: "gale", devices: 1 }]);
  });

  it("文を作れない知らせは、送った印を付けずに残す。後ろの知らせは止めず、失敗は記録に残す", async () => {
    const { db, settings, announce, send, sent, log } = await setup();
    settings();
    db.raw.prepare("INSERT INTO users (id, login_id, pw_hash, pw_salt, pw_iter, research_id, created_at) VALUES ('B', 'B', 'h', 's', 1, 'rB', 0)").run();
    db.raw.prepare("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://push.test/b', 'B', 'p', 'a', 0)").run();
    db.raw.prepare("INSERT INTO typhoon_notify_settings (user_id, enabled, station, hours_from, hours_to, updated_at) VALUES ('B', 1, '47893', '07:00', '22:00', 0)").run();
    announce(telegram("2026-11-18T05:45:00+09:00", { galeHere: true }));
    await runTyphoonNotify(db, Date.parse("2026-11-18T06:00:00+09:00"), send); // 時間の外：見つけて待つだけ
    db.raw.prepare("UPDATE typhoon_notify_found SET detail = '{' WHERE user_id = 'A'").run(); // A の記録だけ読めなくする
    announce(telegram("2026-11-18T06:30:00+09:00")); // 新しい発表では、もう中にいない（見つけ直せない）
    await expect(runTyphoonNotify(db, Date.parse("2026-11-18T07:00:00+09:00"), send)).rejects.toThrow(TypeError);
    expect(sent).toHaveLength(1); // B には届く
    expect(log()).toEqual([
      { kind: "gale", devices: null },
      { kind: "gale", devices: 1 },
    ]);
    db.raw.prepare("UPDATE typhoon_notify_found SET detail = (SELECT detail FROM typhoon_notify_found WHERE user_id = 'B') WHERE user_id = 'A'").run();
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T07:05:00+09:00"), send)).toBe(1); // 次の回に A へ送る
  });

  it("形の違う記録は、いちばん新しい発表から見つけ直して知らせる。見つからなければ待ちのまま残し、失敗として記録に残す（「NaN時の解析」と送らない）", async () => {
    for (const detail of ["{}", "null", '{"kind":"gale"}', '{"kind":"gale","level":2}', '{"kind":"gale","level":2,"at":"きのう"}', '{"kind":"gale","level":3,"at":"2026-11-18T05:45:00+09:00"}', '{"kind":"storm","level":2,"at":"2026-11-18T05:45:00+09:00"}', '{"kind":"warning","first":0,"issuedAt":""}']) {
      const { db, settings, announce, send, sent, log } = await setup();
      settings();
      announce(telegram("2026-11-18T05:45:00+09:00", { galeHere: true }));
      await runTyphoonNotify(db, Date.parse("2026-11-18T06:00:00+09:00"), send); // 時間の外：見つけて待つだけ
      db.raw.prepare("UPDATE typhoon_notify_found SET detail = ?").run(detail);
      announce(telegram("2026-11-18T06:30:00+09:00")); // もう中にいない
      await expect(runTyphoonNotify(db, Date.parse("2026-11-18T07:00:00+09:00"), send), detail).rejects.toThrow(TypeError);
      expect(sent, detail).toEqual([]);
      expect(log(), detail).toEqual([{ kind: "gale", devices: null }]);
      const found = await setup(); // 正しい発表が後から来れば、失わずに知らせる
      found.settings();
      found.announce(telegram("2026-11-18T05:45:00+09:00", { galeHere: true }));
      await runTyphoonNotify(found.db, Date.parse("2026-11-18T06:00:00+09:00"), found.send);
      found.db.raw.prepare("UPDATE typhoon_notify_found SET detail = ?").run(detail);
      found.announce(telegram("2026-11-18T06:45:00+09:00", { galeHere: true }));
      expect(await runTyphoonNotify(found.db, Date.parse("2026-11-18T07:00:00+09:00"), found.send), detail).toBe(1);
      expect(found.sent.map((m) => [m.title, m.body.slice(0, 7)]), detail).toEqual([["台風32号：高知が暴風域に入りました", "6時の解析。W"]]);
      expect(found.log(), detail).toEqual([{ kind: "gale", devices: 1 }]);
      expect(await runTyphoonNotify(db, Date.parse("2026-11-18T18:05:00+09:00"), send), detail).toBe(0); // 12 時間を過ぎたら、読まずにやめる
      expect(log(), detail).toEqual([{ kind: "gale", devices: -1 }]);
    }
  });

  it("見つけてから 12 時間を過ぎた読めない記録でも、いまも中にいれば知らせる。発表そのものが 12 時間より古ければ知らせない", async () => {
    for (const [again, sentNow] of [["2026-11-18T17:45:00+09:00", 1], ["2026-11-18T05:50:00+09:00", 0]] as const) {
      const { db, settings, announce, send, log } = await setup();
      settings();
      announce(telegram("2026-11-18T05:45:00+09:00", { galeHere: true }));
      await runTyphoonNotify(db, Date.parse("2026-11-18T06:00:00+09:00"), send);
      db.raw.prepare("UPDATE typhoon_notify_found SET detail = '{}'").run();
      announce(telegram(again, { galeHere: true }));
      expect(await runTyphoonNotify(db, Date.parse("2026-11-18T18:05:00+09:00"), send)).toBe(sentNow);
      expect(log()).toEqual([{ kind: "gale", devices: sentNow || -1 }]);
    }
  });

  it("実況の時刻が読めない発表からは、記録を作らない。次の正しい発表で知らせる", async () => {
    const { db, settings, announce, send, sent, log } = await setup();
    settings();
    const broken = telegram("2026-11-18T09:45:00+09:00", { galeHere: true });
    broken.times[0]!.validAt = "きのう";
    announce(broken);
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T10:00:00+09:00"), send)).toBe(0);
    expect(log()).toEqual([]);
    announce(telegram("2026-11-18T12:45:00+09:00", { galeHere: true }));
    expect(await runTyphoonNotify(db, Date.parse("2026-11-18T13:00:00+09:00"), send)).toBe(1);
    expect(sent.map((m) => m.body.slice(0, 7))).toEqual(["12時の解析。"]);
  });

  describe("観測地点を変えたとき", () => {
    const TOKYO = "47662";
    const day = (h: string, d = 18) => `2026-11-${d}T${h}:00+09:00`;
    /** 夜（6:00）に高知で見つけて待っている人。 */
    const waiting = async (first: XmlTelegram) => {
      const p = await setup();
      p.settings();
      p.announce(first);
      await runTyphoonNotify(p.db, Date.parse(day("06:00")), p.send);
      const move = (station: string) => saveTyphoonSettings(p.db, "A", { enabled: true, station, from: "07:00", to: "22:00" }, 0);
      /** その時刻の回に届いた題。 */
      const run = async (h: string) => {
        p.sent.length = 0;
        await runTyphoonNotify(p.db, Date.parse(day(h)), p.send);
        return p.sent.map((m) => m.title).sort();
      };
      return { ...p, move, run };
    };
    const inTokyo = (at: string, warning = false) => {
      const t = telegram(at);
      if (warning) t.times[1] = { ...t.times[1]!, warning: circle(35.69, 139.75, 150) };
      else t.times[0] = { ...t.times[0]!, gale: circle(35.69, 139.75, 100), lat: 35.69, lon: 139.75 };
      return t;
    };

    it("前の地点で待っている分は、新しい地点の名前で届かない。地点を戻せば届く", async () => {
      const p = await waiting(telegram(day("05:45"), { galeHere: true, warnHere: true }));
      await p.move(TOKYO);
      expect(await p.run("07:00")).toEqual([]); // 前は「東京が暴風域に入りました」と届いた
      await p.move("47893");
      expect(await p.run("07:05")).toEqual(["台風32号：高知が暴風域に入りました", "台風32号：高知が暴風警戒域に入る予報"]);
    });
    it("前の地点で受け取っていても、新しい地点に来れば届く。見る地点を行き来しても、同じ地点の分は重ねて届かない", async () => {
      const p = await waiting(telegram(day("05:45"), { galeHere: true }));
      expect(await p.run("07:00")).toEqual(["台風32号：高知が暴風域に入りました"]);
      p.announce(inTokyo(day("08:45")));
      await p.move(TOKYO);
      expect(await p.run("09:00")).toEqual(["台風32号：東京が強風域に入りました"]);
      p.announce(telegram(day("11:45"), { galeHere: true }));
      await p.move("47893");
      expect(await p.run("12:00")).toEqual([]);
      p.announce(inTokyo(day("14:45")));
      await p.move(TOKYO);
      expect(await p.run("15:00")).toEqual([]);
    });
    it("前の地点の予報が消えて送らなかったあとでも、新しい地点の予報は届く", async () => {
      const p = await waiting(telegram(day("05:45"), { warnHere: true }));
      p.announce(telegram(day("06:45")));
      expect(await p.run("07:00")).toEqual([]);
      expect(p.log()).toEqual([{ kind: "warning", devices: -1 }]);
      p.announce(inTokyo(day("08:45"), true));
      await p.move(TOKYO);
      expect(await p.run("09:00")).toEqual(["台風32号：東京が暴風警戒域に入る予報"]);
    });
    it("前の表に残っている分は、いまの地点の物として 1 回だけ写す（送った分は重ねて届かず、待っている分は届く）", async () => {
      const db = d1();
      for (const q of TYPHOON_NOTIFY_SCHEMA) await db.prepare(q).run();
      db.raw.prepare("INSERT INTO typhoon_notify_settings (user_id, enabled, station, hours_from, hours_to, updated_at) VALUES ('A', 1, '47893', '07:00', '22:00', 0)").run();
      db.raw.prepare("INSERT INTO typhoon_notify_log (user_id, number, kind, found_at, detail, sent_at, devices) VALUES ('A', '2632', 'gale', 1, 'd', 2, 1), ('A', '2632', 'warning', 3, 'e', NULL, NULL), ('Z', '2632', 'gale', 1, 'd', NULL, NULL)").run();
      expect(await migrate(db, "typhoon_notify", TYPHOON_NOTIFY_MIGRATIONS)).toEqual([1]);
      expect(await migrate(db, "typhoon_notify", TYPHOON_NOTIFY_MIGRATIONS)).toEqual([]);
      expect(db.raw.prepare("SELECT kind, station, found_at, detail, sent_at, devices FROM typhoon_notify_found ORDER BY kind").all()).toEqual([
        { kind: "gale", station: "47893", found_at: 1, detail: "d", sent_at: 2, devices: 1 },
        { kind: "warning", station: "47893", found_at: 3, detail: "e", sent_at: null, devices: null },
      ]);
    });
  });

  it("reads 通知の時間帯 across midnight, and refuses a switch with no station", () => {
    const at = (h: string) => Date.parse(`2026-11-17T${h}:00+09:00`);
    expect(inHours({ from: "07:00", to: "22:00" }, at("06:59"))).toBe(false);
    expect(inHours({ from: "07:00", to: "22:00" }, at("07:00"))).toBe(true);
    expect(inHours({ from: "22:00", to: "06:00" }, at("23:30"))).toBe(true);
    expect(inHours({ from: "22:00", to: "06:00" }, at("12:00"))).toBe(false);
    expect(() => checkTyphoonSettings({ enabled: true, station: null, from: "07:00", to: "22:00" })).toThrow();
    expect(checkTyphoonSettings({ enabled: true, station: "47893", from: "07:00", to: "22:00" }).station).toBe("47893");
  });
});
