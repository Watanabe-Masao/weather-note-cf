// 端末に届く知らせの全文：送る道具（webpush.ts の sendPush）まで本物を通し、暗号をほどいて、題・本文・開く先・印を 1 字ずつ比べる。
// 出口のファイル（deliver.ts・payload.ts・webpush.ts）で文を足す・切る・替えると、ここで落ちる。文を変えるときは、ここの文も一緒に直す。
import { afterEach, describe, expect, it } from "vitest";
import type { TyphoonState } from "../shared/claims/typhoonNear";
import { clockOf, stationIdOf } from "../shared/facts";
import { stationNameOf } from "../shared/names";
import { say, readSaid } from "../shared/said";
import { stated } from "../shared/stated";
import stations from "../shared/stations.json";
import { SUN_BANDS } from "../shared/timeBands";
import { reportWords } from "../shared/words/notices";
import { ensureSchema } from "../worker/src/accounts/schema";
import { sendToUser, tellAdmins } from "../worker/src/deliver";
import { reportNotice, testNotice, typhoonDue, typhoonNotice } from "../worker/src/notices/person";
import type { PersonNotice } from "../worker/src/notify";
import { b64u } from "../worker/src/webpush";
import { d1 } from "./d1";
import { decrypt, subtle } from "./pushReader";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** 端末 1 台を持つ人へ送り、端末に届いた物を返す。 */
async function phone() {
  const ua = (await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const db = d1();
  await ensureSchema(db);
  db.raw.prepare("INSERT INTO users (id, login_id, pw_hash, pw_salt, pw_iter, research_id, created_at, role) VALUES ('A', 'A', 'h', 's', 1, 'rA', 0, 'admin')").run();
  db.raw.prepare("INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at) VALUES ('https://push.test/a', 'A', ?, ?, 0)").run(b64u(await subtle.exportKey("raw", ua.publicKey)), b64u(auth));
  const bodies: Uint8Array[] = [];
  globalThis.fetch = (async (_url: string, init: { body: ArrayBuffer }) => (bodies.push(new Uint8Array(init.body)), new Response(null, { status: 201 }))) as unknown as typeof fetch;
  const got = async () => JSON.parse(await decrypt(bodies.at(-1)!, ua, auth)) as unknown;
  return { db, bodies, got, send: async (n: PersonNotice) => (await sendToUser(db, "A", n, 0), got()) };
}

const REPORT_BODY = "Weather Note：感じ方を記録しましょう（数秒で終わります）";
const GUIDE = "Weather Note の目安です。警報・注意報は気象庁の発表で確かめてください。";
const AT = clockOf(Date.parse("2026-11-18T12:00:00+09:00"));
const kochi = stationNameOf("47893")!;
/** 2026-11-15 は日曜。 */
const at = (day: number, hour: number) => `2026-11-${day}T${String(hour).padStart(2, "0")}:00:00+09:00`;

describe("端末に届く知らせの全文", () => {
  it("感じ方の記録のすすめ（時間帯の名前の全部と、名前の無いとき）", async () => {
    const { send } = await phone();
    const rest = { body: REPORT_BODY, url: `/?report=1&n=${AT}`, tag: "weather-note-report" };
    expect(await send({ ...reportNotice(AT, null), ...reportWords(stated({ band: null })) })).toEqual({ title: "今、外はどう感じますか？", ...rest });
    const titles: Record<string, string> = {};
    for (const b of SUN_BANDS) {
      const { title, ...other } = (await send({ ...reportNotice(AT, null), ...reportWords(stated({ band: b.id })) })) as { title: string };
      expect(other).toEqual(rest);
      titles[b.id] = title;
    }
    expect(titles).toEqual({
      darkNight: "夜の感じ方は？",
      dusk: "宵の感じ方は？",
      evening: "夕方の感じ方は？",
      forenoon: "昼前の感じ方は？",
      morning: "朝の感じ方は？",
      nightEarly: "夜の感じ方は？",
      noon: "昼過ぎの感じ方は？",
      predawn: "明け方の感じ方は？",
    });
  });

  it("通知のテスト", async () => {
    const { send } = await phone();
    expect(await send(testNotice(AT))).toEqual({ title: "通知のテスト", body: "この通知を押すと、感じ方の記録が開きます。", url: `/?report=1&n=${AT}`, tag: "weather-note-report" });
  });

  it("台風の目安（暴風警戒域に入る予報・強風域・暴風域）", async () => {
    const { send } = await phone();
    for (const [i, w] of [..."日月火水木金土"].entries())
      expect(await send(typhoonNotice("2632", "warning", stated<TyphoonState>({ number: 32, station: stationIdOf("47893")!, kind: "warning", from: { month: 11, day: 15 + i, weekday: i as 0, hour: i } })))).toEqual({
        title: "台風32号：高知が暴風警戒域に入る予報",
        body: `11/${15 + i}（${w}）${i}時ごろから。${GUIDE}`,
        url: "/?typhoon=32",
        tag: "weather-note-typhoon-2632-warning",
      });
    for (let hour = 0; hour < 24; hour++)
      for (const area of ["gale", "storm"] as const)
        expect(await send(typhoonNotice("2632", "gale", typhoonDue({ number: "2632", kind: "gale", found_at: AT, detail: JSON.stringify({ kind: "gale", level: area === "storm" ? 2 : 1, at: at(18, hour) }) }, undefined, stationIdOf("47893")!, AT)!))).toEqual({
          title: `台風32号：高知が${area === "storm" ? "暴風域" : "強風域"}に入りました`,
          body: `${hour}時の解析。${GUIDE}`,
          url: "/?typhoon=32",
          tag: "weather-note-typhoon-2632-gale",
        });
  });

  it("言葉の層が作った文を、出口は 1 字も変えない（長い文・記号・別の言葉でも）", async () => {
    const { send } = await phone();
    const long = say`一行目${1}\n"二行目" ${kochi} <b>&amp; \\ 🌀 ${0.5}${say`おわり。`}`;
    expect(await send({ title: long, body: long, url: "/?a=1&b=2", tag: "t" })).toEqual({ title: readSaid(long), body: readSaid(long), url: "/?a=1&b=2", tag: "t" });
  });

  it("管理者への知らせも、渡した文のまま届く", async () => {
    const { db, got } = await phone();
    const n = { title: "監視：異常が1件あります", body: "・一\n・二", url: "/", tag: "x" } as const;
    expect(await tellAdmins(db, n, 0)).toBe(1);
    expect(await got()).toEqual(n);
  });
});

describe("文に差し込む名前", () => {
  it("地点の名前は、地点の表のとおり。表に無い番号は名前にならない", () => {
    for (const s of stations as { blockNo: string; name: string }[]) expect(readSaid(say`${stationNameOf(s.blockNo)!}`)).toBe(s.name);
    expect(stationNameOf("明日は冷え込みます")).toBeNull();
  });
});
