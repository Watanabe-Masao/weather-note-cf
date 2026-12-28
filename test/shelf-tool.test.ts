// 倉庫の棚の道具（scripts/shelf.mjs、docs/archive.md 5章）：毎晩の控えに触らないこと、取りすぎないこと、欠けた物を置かないこと。
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { githubSource, manifestOf } from "../scripts/archive.mjs";
// @ts-expect-error 型の無い .mjs
import { fetchPage, fill, fillAll, GAP_MS, load, patient, MODEL_FIELDS, monthsBetween, newest, run, SHELVES, shelfWriter, tagOf } from "../scripts/shelf.mjs";
// @ts-expect-error 型の無い .mjs
import { DOCS } from "../scripts/shelf-docs.mjs";

const NOW = Date.parse("2026-12-25T00:00:00Z");
const HOUR_HEAD = "<tr><th>時</th><th>降水量(mm)</th><th>気温(℃)</th></tr>";
/** 1時間ごとの頁の形（要る列だけ）。 */
const hourPage = (y: number, m: number, d: number, rows = 24, temp = "10.5") =>
  `<h3>高知 ${y}年${m}月${d}日</h3><table id="tablefix1" class="data2_s">${HOUR_HEAD}${Array.from({ length: rows }, (_, i) => `<tr><td>${i + 1}</td><td>${i ? "--" : "0.0"}</td><td>${temp}</td></tr>`).join("")}</table>`;
const pageOf = (url: string, rows = 24) => {
  const q = new URL(url).searchParams;
  return hourPage(+q.get("year")!, +q.get("month")!, +q.get("day")!, rows);
};

/** 倉庫の代わり（棚だけ）。 */
function store() {
  const shelves = new Map<string, { id: number; name: string; size: number; data: Buffer }[]>();
  const calls: string[] = [];
  /** 送る途中で切れた物。同じ名前では置けない。 */
  const halves: { id: number; name: string }[] = [];
  return {
    halves,
    shelves,
    calls,
    reader: {
      assets: async (tag: string) => shelves.get(tag)?.map(({ data: _, ...a }) => a) ?? null,
      halves: async (tag: string) => (tag === tagOf("obs-hourly") ? [...halves] : []),
      added: async (tag: string, name: string, count: number) => {
        const list = shelves.get(tag)!;
        expect(count, "置いた数").toBe(list.length);
        return list.find((a) => a.name === name) ?? null;
      },
      whole: async (a: { id: number }) => [...shelves.values()].flat().find((x) => x.id === a.id)!.data,
    },
    writer: {
      create: async (s: string) => void (calls.push(`create ${s}`), shelves.set(tagOf(s), [])),
      upload: async (s: string, name: string, data: Buffer) => {
        calls.push(`upload ${s} ${name}`);
        const list = shelves.get(tagOf(s))!;
        if (halves.some((h) => h.name === name)) throw new Error("同じ名前がある");
        expect(list.some((a) => a.name === name), "上書きしない").toBe(false);
        list.push({ id: calls.length, name, size: data.length, data });
      },
      discard: async (h: { id: number }) => void halves.splice(halves.findIndex((x) => x.id === h.id), 1),
    },
  };
}
function web(answer: (url: string) => Response) {
  const urls: string[] = [];
  const waits: number[] = [];
  return { urls, waits, get: async (u: string) => (urls.push(u), answer(u)), wait: async (ms: number) => void waits.push(ms) };
}
const good = () => web((u) => new Response(pageOf(u)));
const go = (s: ReturnType<typeof store>, w: ReturnType<typeof web>, o: object) => fill("obs-hourly", { from: "2026-02", to: "2026-03", ...o }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });

describe("棚を埋める", () => {
  it("月ごとに1つの tar。目録に、どこから・いつ・決まり・出典が残る。1回ごとに間をあける", async () => {
    const s = store();
    const w = good();
    await go(s, w, {});
    expect(s.calls).toEqual(["create obs-hourly", "upload obs-hourly 2026-02.tar", "upload obs-hourly 2026-03.tar"]);
    expect(w.urls.length).toBe(28 + 31);
    expect(w.waits).toEqual(Array(28 + 31 - 1).fill(GAP_MS));
    const man = manifestOf(s.shelves.get("shelf-obs-hourly")![0].data);
    expect(man.terms).toContain("公共データ利用規約");
    expect(man.credit).toContain("気象庁");
    expect(man.files[0]).toMatchObject({ key: "obs-hourly/47893/2026-02/2026-02-01.html.gz", url: w.urls[0], takenAt: expect.stringMatching(/^\d{4}-.*Z$/) });
  });

  it("もうある月は取りに行かない。取り直しは _r2 を足し、前の物を残す", async () => {
    const s = store();
    await go(s, good(), {});
    const again = good();
    await go(s, again, {});
    expect(again.urls).toEqual([]);
    await go(s, good(), { to: "2026-02", again: true });
    const names = s.shelves.get("shelf-obs-hourly")!.map((a) => a.name);
    expect(names).toEqual(["2026-02.tar", "2026-03.tar", "2026-02_r2.tar"]);
    expect(newest(s.shelves.get("shelf-obs-hourly")!).map((a: { name: string }) => a.name)).toEqual(["2026-02_r2.tar", "2026-03.tar"]);
  });

  it("行の足りない日・ちがう日の頁があれば、その月は置かない。前の月は残る", async () => {
    for (const bad of [(u: string) => pageOf(u, 23), () => hourPage(2020, 1, 1)]) {
      const s = store();
      const w = web((u) => new Response(u.includes("month=3&day=9&") ? bad(u) : pageOf(u)));
      await expect(go(s, w, {})).rejects.toThrow("2026-03-09");
      expect(s.calls.at(-1)).toBe("upload obs-hourly 2026-02.tar");
      expect(w.urls.length).toBe(28 + 9);
    }
  });

  it("断られたらすぐ止まる。落ちているときだけ、待って2回までやり直す", async () => {
    const no = web(() => new Response("", { status: 429 }));
    await expect(fetchPage("https://x.example/a", no)).rejects.toThrow("HTTP 429");
    expect(no.urls.length).toBe(1);
    const down = web(() => new Response("", { status: 503 }));
    await expect(fetchPage("https://x.example/a", down)).rejects.toThrow("HTTP 503");
    expect(down.urls.length).toBe(3);
    expect(down.waits).toEqual([15_000, 60_000]);
  });

  it("終わったばかりの月・棚の始まりより前は断る", async () => {
    await expect(go(store(), good(), { to: "2026-12" })).rejects.toThrow("まだ早い");
    await expect(go(store(), good(), { from: "2015-12" })).rejects.toThrow("2016-01 から");
  });

  it("GitHub の回数の上限に当たったら、待って続きから置く。ほかの失敗では待たない", async () => {
    const s = store();
    const w = good();
    const upload = s.writer.upload;
    let refused = 0;
    s.writer.upload = async (...a) => {
      if (refused++ < 2) s.halves.push({ id: refused, name: a[1] }); // 途中で切れた物が残る（12/26 の 2026-03）
      if (refused <= 2) throw new Error("倉庫に置けない：HTTP 403: API rate limit exceeded for installation");
      return upload(...a);
    };
    await go(s, w, {});
    expect(s.shelves.get("shelf-obs-hourly")!.map((a) => a.name)).toEqual(["2026-02.tar", "2026-03.tar"]);
    expect(w.waits.filter((x) => x === 600_000).length).toBe(2);
    const waits: number[] = [];
    const wait = async (ms: number) => void waits.push(ms);
    await expect(patient(async () => { throw new Error("HTTP 404"); }, wait)).rejects.toThrow("404");
    expect(waits).toEqual([]);
    await expect(patient(async () => { throw new Error("rate limit"); }, wait, () => {})).rejects.toThrow("rate limit");
    expect(waits.length).toBe(7);
  });

  it("前の回で送る途中に切れた月は、名前を空けて置き直す。そろっている物は途中で切れた物に数えない", async () => {
    const s = store();
    s.halves.push({ id: 9, name: "2026-02.tar" });
    await go(s, good(), {});
    expect(s.halves).toEqual([]);
    expect(s.shelves.get("shelf-obs-hourly")!.map((a) => a.name)).toEqual(["2026-02.tar", "2026-03.tar"]);
    const src = githubSource(async (a: string[]) => JSON.stringify(a.at(-1)!.includes("/releases?") ? [{ id: 2, tag_name: "shelf-obs-hourly" }] : [{ id: 1, name: "2026-01.tar", state: "uploaded" }, { id: 9, name: "2026-02.tar", state: "starter" }]), "o/r");
    expect(await src.halves("shelf-obs-hourly")).toEqual([{ id: 9, name: "2026-02.tar" }]);
    const calls: string[][] = [];
    await shelfWriter("o/r", async (a: string[]) => void calls.push(a)).discard({ id: 9 });
    expect(calls).toEqual([["api", "-X", "DELETE", "repos/o/r/releases/assets/9"]]);
  });

  it("置いたかは、一覧の最後の頁だけで見る", async () => {
    const asked: string[] = [];
    const src = githubSource(async (a: string[]) => {
      asked.push(a.at(-1)!);
      return a.at(-1)!.includes("/tags/") ? JSON.stringify({ id: 7 }) : JSON.stringify([{ id: 1, name: "2026-02.tar", size: 1, state: "uploaded" }]);
    }, "o/r");
    expect((await src.added("shelf-obs-daily", "2026-02.tar", 201)).id).toBe(1);
    expect(await src.added("shelf-obs-daily", "2026-03.tar", 200)).toBeNull();
    expect(asked.filter((u) => u.includes("/assets"))).toEqual(["repos/o/r/releases/7/assets?per_page=100&page=3", "repos/o/r/releases/7/assets?per_page=100&page=2", "repos/o/r/releases/7/assets?per_page=100&page=3"]);
  });

  it("置いた物が読み戻せなければ止まる", async () => {
    const s = store();
    s.reader.whole = async () => Buffer.from("x");
    await expect(go(s, good(), {})).rejects.toThrow("読み戻せない");
  });
});

describe("毎晩の控えと混ざらない", () => {
  it("書く先は shelf- だけ。上書きの指定を付けない", async () => {
    const calls: string[][] = [];
    const w = shelfWriter("o/r", async (a: string[]) => void calls.push(a));
    await w.create("obs-hourly");
    await w.upload("obs-hourly", "2026-02.tar", Buffer.from("a"));
    expect(calls.map((c) => c.slice(0, 3))).toEqual([["release", "create", "shelf-obs-hourly"], ["release", "upload", "shelf-obs-hourly"]]);
    expect(calls.flat()).not.toContain("--clobber");
    expect(calls[0]).toContain("--latest=false");
    for (const bad of ["archive-2026-12", "../x", "toString"]) await expect(async () => w.create(bad)).rejects.toThrow("棚は次から");
    await expect(w.upload("obs-hourly", "2026-12-24.tar", Buffer.from("a"))).rejects.toThrow("名前がおかしい");
  });

  it("控えの一覧に棚は入らず、棚の一覧に控えは入らない", async () => {
    const src = githubSource(async (a: string[]) => {
      const p = a.at(-1)!;
      if (p.includes("/releases?")) return JSON.stringify([{ id: 1, tag_name: "archive-2026-11" }, { id: 2, tag_name: "shelf-obs-hourly" }]);
      return JSON.stringify([{ id: p.includes("/2/") ? 20 : 10, name: "x.tar", size: 1, state: "uploaded" }]);
    }, "o/r");
    expect((await src.assets()).map((a: { id: number }) => a.id)).toEqual([10]);
    expect((await src.assetsOf("shelf-obs-hourly")).map((a: { id: number }) => a.id)).toEqual([20]);
    expect(await src.assetsOf("shelf-model-prev")).toBeNull();
  });

  it("置くのは倉庫の Actions からだけ", async () => {
    const s = store();
    await expect(run(["fill", "obs-hourly", "--from", "2026-02", "--to", "2026-02"], { ...s, env: {} })).rejects.toThrow("Actions からだけ");
    expect(s.calls).toEqual([]);
  });
});

describe("棚から読む", () => {
  it("表にする：アプリと同じ読み方で、「--」は 0、元の印は marks に。無い月は言う", async () => {
    const s = store();
    await go(s, good(), { to: "2026-02" });
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "h.csv");
    const said: string[] = [];
    await run(["csv", "obs-hourly", "--from", "2026-02-27", "--to", "2026-03-01", "--out", out], { ...s, log: (x: string) => said.push(x) });
    const [head, ...rows] = readFileSync(out, "utf8").trim().split("\n").map((l) => l.split(","));
    expect(rows.length).toBe(48);
    const at = (r: string[], k: string) => r[head.indexOf(k)];
    expect(rows.slice(0, 2).map((r) => [at(r, "date"), at(r, "time"), at(r, "temp"), at(r, "rain"), at(r, "marks")])).toEqual([["2026-02-27", "1", "10.5", "0", ""], ["2026-02-27", "2", "10.5", "0", "rain=--"]]);
    expect(at(rows[0], "dew")).toBe(""); // 列が無ければ空
    expect(said.join()).toContain("棚に無い月：2026-03");
    expect(said.join()).toContain("出典：気象庁");
  });

  it("10分ごとの表は、見出しが変わったら断る。準正常の「 )」は値も出し、印は marks に残す", async () => {
    const p = await load();
    const th = (l: string[]) => `<tr>${l.map((x) => `<th>${x}</th>`).join("")}</tr>`;
    const html = `data2_s${th(["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)"])}${th(["現地", "海面", "平均", "風向", "最大瞬間", "風向"])}${Array.from({ length: 144 }, (_, i) => `<tr><td>${String(Math.floor((i + 1) / 6)).padStart(2, "0")}:${(i + 1) % 6}0</td><td>1006.8</td><td>1007.4</td><td>--</td><td>28.2${i ? "" : " )"}</td><td>80</td><td>2.5</td><td>西</td><td>3.3</td><td>北西</td><td></td></tr>`).join("")}`;
    const s = SHELVES["obs-10min"];
    expect(s.rows(html, "2024-08-15", p)[0]).toEqual(["2024-08-15", "00:10", 1006.8, 1007.4, 0, 28.2, 80, 2.5, "西", 3.3, "北西", "", "rain=--;temp=28.2 )"]);
    expect(() => s.rows(html.replace("相対湿度", "露点"), "2024-08-15", p)).toThrow("見出しが変わった");
  });
});

describe("日ごとの観測の棚", () => {
  const page = (y: number, m: number, days: number) =>
    `<h3>高知 ${y}年${m}月（日ごとの値）</h3><table id="tablefix1"><tr><th>日</th><th>降水量(mm) 合計</th><th>気温(℃) 平均</th><th>気温(℃) 最高</th><th>天気概況 昼</th></tr>${Array.from({ length: days }, (_, i) => `<tr><td>${i + 1}</td><td>--</td><td>10.5</td><td>${i ? "15.0" : "14.2 )"}</td><td>晴</td></tr>`).join("")}</table>`;
  const put = async (body: string) => {
    const s = store();
    const w = web(() => new Response(body));
    await fill("obs-daily", { from: "1980-02", to: "1980-02" }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
    return { s, w };
  };
  it("1か月で1回。表は1日1行で、頼んだ日だけ。印は marks に", async () => {
    const { s, w } = await put(page(1980, 2, 29));
    expect(w.urls.length).toBe(1);
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "d.csv");
    await run(["csv", "obs-daily", "--from", "1980-02-01", "--to", "1980-02-02", "--out", out], { ...s, log: () => {} });
    const [head, ...rows] = readFileSync(out, "utf8").trim().split("\n").map((l) => l.split(","));
    const at = (r: string[], k: string) => r[head.indexOf(k)];
    expect(rows.map((r) => [at(r, "date"), at(r, "max"), at(r, "rain"), at(r, "dayWeather"), at(r, "marks")])).toEqual([["1980-02-01", "14.2", "0", "晴", "max=14.2);rain=--"], ["1980-02-02", "15", "0", "晴", "rain=--"]]);
  });
  it("日の足りない月・ちがう月の頁は置かない", async () => {
    await expect(put(page(1980, 2, 28))).rejects.toThrow("行が 28");
    await expect(put(page(1980, 12, 29))).rejects.toThrow("頁ではない");
  });
});

describe("過去の予報の棚", () => {
  const HEAD = "publishingOffice,reportDatetime,timeDefine,areaName,areaCode,weatherCode,weather,wind,wave,pop,temp,tempMin,tempMax,tempMinUpper,tempMaxUpper,tempMinLower,tempMaxLower,reliability";
  const csv = (day: string) => `${HEAD}\n高知地方気象台,${day}T17:00:00+09:00,${day}T17:00:00+09:00,中部,390010,100,晴れ,西の風,,,,,,,,,,\n`;
  /** 圧縮なしの zip（1つずつ並べ、終わりに目次）。 */
  const zip = (files: [string, string][]) => {
    const [body, dir]: Buffer[][] = [[], []];
    let at = 0;
    for (const [name, text] of files) {
      const [n, d] = [Buffer.from(name), Buffer.from(text)];
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(n.length, 26);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0);
      c.writeUInt32LE(d.length, 20);
      c.writeUInt16LE(n.length, 28);
      c.writeUInt32LE(at, 42);
      body.push(local, n, d);
      dir.push(c, n);
      at += 30 + n.length + d.length;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(at, 16);
    return Buffer.concat([...body, ...dir, end]);
  };
  const put = async (files: [string, string][]) => {
    const s = store();
    const w = web(() => new Response(new Uint8Array(zip(files))));
    await fill("forecast-past", { from: "2024-02", to: "2024-02" }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
    return s;
  };
  it("全国の zip から高知県の CSV だけを、字を変えずに置く。記録の無い日は目録に残す", async () => {
    const s = await put([["forecast_202402_380000.csv", "よその県"], ["forecast_202402_390000.csv", csv("2024-02-29")]]);
    const tar = s.shelves.get("shelf-forecast-past")![0].data;
    const [f, ...more] = manifestOf(tar).files;
    expect(more).toEqual([]);
    expect(f.empty.length).toBe(28);
    expect(f.empty).not.toContain("2024-02-29");
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "f");
    await run(["get", "forecast-past", "--from", "2024-02-01", "--to", "2024-02-29", "--out", out], { ...s, log: () => {} });
    expect(gunzipSync(readFileSync(join(out, f.key))).toString()).toBe(csv("2024-02-29"));
  });
  it("高知県の分が無い・ほかの月の記録なら置かない", async () => {
    await expect(put([["forecast_202402_380000.csv", "x"]])).rejects.toThrow("高知県の CSV が無い");
    await expect(put([["forecast_202402_390000.csv", csv("2024-03-01")]])).rejects.toThrow("発表が1つも無い");
  });
});

describe("モデルの計算の、1日ごとの棚", () => {
  /** temps：気温を入れる時刻の数（0時から）。 */
  const reply = (url: string, temps = 48) => {
    const q = new URL(url).searchParams;
    const time = [q.get("start_date"), q.get("end_date")].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
    return new Response(JSON.stringify({ hourly: { time, ...Object.fromEntries(q.get("hourly")!.split(",").map((k) => [k, time.map((_, i) => (i < temps ? i : null))])) } }));
  };
  const put = (s: ReturnType<typeof store>, w: ReturnType<typeof web>, o: object = {}) => fill("model-days", { from: "2026-12-20", to: "yesterday", ...o }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
  const names = (s: ReturnType<typeof store>) => s.shelves.get("shelf-model-days")!.map((a) => a.name);
  it("きのうまでを、1日1つ、1日4回の要求で。もうある日は聞かない", async () => {
    const s = store();
    const w = web((u) => reply(u));
    await put(s, w);
    expect(names(s)).toEqual(["20", "21", "22", "23", "24"].map((d) => `2026-12-${d}.tar`));
    expect(w.urls.length).toBe(20);
    const again = web((u) => reply(u));
    await put(s, again);
    expect(again.urls).toEqual([]);
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "d");
    const said: string[] = [];
    await run(["get", "model-days", "--from", "2026-12-24", "--to", "2026-12-25", "--out", out], { ...s, log: (x: string) => said.push(x) });
    expect(said.join()).toContain("4件");
    expect(said.join()).toContain("棚に無い日：2026-12-25");
  });
  it("そろわない日は次の回まで待ち、3日を過ぎたら、ある分だけで置く。ほかの日は止めない", async () => {
    const s = store();
    await put(s, web((u) => reply(u, /start_date=2026-12-2[13]/.test(u) ? 24 : 48)));
    expect(names(s)).toEqual(["20", "21", "22", "24"].map((d) => `2026-12-${d}.tar`));
    await put(s, web((u) => reply(u)));
    expect(names(s).at(-1)).toBe("2026-12-23.tar");
  });
  it("終わっていない日・始まりより前・月の名前は断る", async () => {
    const w = web((u) => reply(u));
    await expect(put(store(), w, { to: "2026-12-25" })).rejects.toThrow("まだ終わっていない");
    await expect(put(store(), w, { from: "2026-11-29" })).rejects.toThrow("2026-11-30 から");
    await expect(put(store(), w, { from: "2026-12" })).rejects.toThrow("の形で");
    await expect(shelfWriter("o/r", async () => {}).upload("model-days", "2026-12.tar", Buffer.from("a"))).rejects.toThrow("名前がおかしい");
    expect(w.urls).toEqual([]);
  });
});

describe("アンサンブルの平均と広がりの、1日ごとの棚", () => {
  it("1日3モデルで1回ずつ、平均と広がりの当日と1〜7日前を頼む。広がりがそろわない新しい日は待つ", async () => {
    const answer = (u: string, hours = 48) => {
      const q = new URL(u).searchParams;
      const time = [q.get("start_date"), q.get("end_date")].flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
      return new Response(JSON.stringify({ hourly: { time, ...Object.fromEntries(q.get("hourly")!.split(",").map((k) => [k, time.map((_, i) => (i < hours && !(k.endsWith("day7") && u.includes("icon")) ? 1 : null))])) } }));
    };
    const s = store();
    const w = web((u) => answer(u, u.includes("start_date=2026-12-24") ? 20 : 48));
    await fill("ensemble-spread", { from: "2026-12-23", to: "yesterday" }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
    const put = s.shelves.get("shelf-ensemble-spread")!;
    expect(put.map((a) => a.name)).toEqual(["2026-12-23.tar"]);
    const q = new URL(w.urls[0]).searchParams;
    expect([w.urls.length, q.get("start_date"), q.get("end_date")]).toEqual([6, "2026-12-23", "2026-12-24"]);
    const asked = q.get("hourly")!.split(",");
    expect(asked.length).toBe(80);
    expect(asked).toEqual(expect.arrayContaining(["temperature_2m", "temperature_2m_spread", "temperature_2m_previous_day7", "precipitation_spread_previous_day3"]));
    const files = manifestOf(put[0].data).files as { key: string; empty?: string[] }[];
    expect(files.map((f) => [f.key.split("/").at(-1), f.empty?.length ?? 0])).toEqual([["ecmwf_ifs025_ensemble_mean.json.gz", 0], ["ncep_gefs025_ensemble_mean.json.gz", 0], ["dwd_icon_eps_ensemble_mean_seamless.json.gz", 10]]);
    // 回数の数え方（10項目で1回分、2週間まで同じ）で、初めの約90日でも1分600回・1時間5,000回に届かない
    const weight = asked.length / 10;
    expect(weight * (60_000 / GAP_MS)).toBeLessThan(600);
    expect(weight * 3 * 93).toBeLessThan(5000);
  });
});

describe("海面水温の棚", () => {
  const DAY = 86_400_000;
  /** 出どころの表の形。last の日まで。skip の日を抜く。 */
  const table = (area: string, last = "2026-12-24", skip = "") => {
    const out = ["yyyy,mm,dd,areaNo.,flag,Temp."];
    for (let t = Date.parse("1982-01-01"); t <= Date.parse(last); t += DAY) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (d !== skip) out.push(`${d.replaceAll("-", ",")},${area},${d < "2026" ? "R" : "P"}, ${d === "2026-12-02" ? "-9999" : "21.46"}`);
    }
    return `${out.join("\n")}\n`;
  };
  const stat = (area: string) => ["yyyy,mm,dd,areaNo.,Norm.,Ave.,Max.,Min.", ...Array.from({ length: 366 }, (_, i) => `0000,${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(5, 10).replace("-", ",")},${area},19.22,18.92,19.72,18.54`)].join("\n");
  const answer = (u: string, data = table) => { const a = /area(\d+)/.exec(u)![1]; return new Response(u.includes("stat") ? stat(a) : data(a)); };
  const put = (s: ReturnType<typeof store>, w: ReturnType<typeof web>, now = NOW) => fill("sea-temp", { from: "1982-01", to: "latest" }, { ...s, get: w.get, wait: w.wait, now, log: () => {} });
  const names = (s: ReturnType<typeof store>) => s.shelves.get("shelf-sea-temp")!.map((a) => a.name);
  it("月に1回、6回の要求で、始まりからの全部を1つに置く。月が終わって7日たつまで、次は取らない", async () => {
    const s = store();
    const w = web((u) => answer(u));
    await put(s, w);
    expect(names(s)).toEqual(["2026-11.tar"]);
    expect(w.urls.map((u) => u.split("/").at(-1))).toEqual(["515", "516", "517"].flatMap((a) => [`area${a}.txt`, `area${a}-stat.txt`]));
    const later = web((u) => answer(u, (a) => table(a, "2027-01-07")));
    await put(s, later, Date.parse("2027-01-07T00:00:00Z"));
    expect(later.urls).toEqual([]);
    await put(s, later, Date.parse("2027-01-08T00:00:00Z"));
    expect(names(s)).toEqual(["2026-11.tar", "2026-12.tar"]);
  });
  it("表にする：いちばん新しい tar だけから、頼んだ日だけ。欠測は空、平年値の行は混ぜない", async () => {
    const s = store();
    await put(s, web((u) => answer(u)));
    await put(s, web((u) => answer(u, (a) => table(a, "2027-01-07"))), Date.parse("2027-01-08T00:00:00Z"));
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "s.csv");
    await run(["csv", "sea-temp", "--from", "2025-12-31", "--to", "2027-01-31", "--out", out], { ...s, log: () => {} });
    const lines = readFileSync(out, "utf8").trim().split("\n");
    expect(lines[0]).toBe("date,area,temp,flag");
    expect(lines.length - 1).toBe(3 * (1 + 365 + 7));
    expect(lines).toEqual(expect.arrayContaining(["2025-12-31,516,21.46,R", "2026-12-02,516,,P", "2027-01-07,517,21.46,P"]));
  });
  it("月の終わりまで無い・日が抜けている・ほかの海域の表なら置かない", async () => {
    await expect(put(store(), web((u) => answer(u, (a) => table(a, "2026-11-29"))))).rejects.toThrow("2026-11-29 まで");
    await expect(put(store(), web((u) => answer(u, (a) => table(a, "2026-12-24", "2001-05-05"))))).rejects.toThrow("続いていない");
    await expect(put(store(), web((u) => answer(u, () => table("512"))))).rejects.toThrow("始まりからの表ではない");
    await expect(put(store(), web(() => new Response("<html>404</html>")))).rejects.toThrow("始まりからの表ではない");
  });
});

describe("潮位と波の棚", () => {
  const days = (m: string) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(4), 0)).getUTCDate();
  const two = (n: number) => String(n).padStart(2, " ");
  /** 出どころの固定幅の形。3時は欠測。 */
  const tide = (u: string, n?: number) => {
    const [, kind, ym] = /(hry|dep)(\d{6})KC/.exec(u)!;
    const w = kind === "hry" ? 3 : 4;
    return Array.from({ length: n ?? days(ym) }, (_, i) => {
      const hours = Array.from({ length: 24 }, (_, h) => (h === 3 ? "" : String(kind === "hry" ? 100 + h : -h)).padStart(w, " ")).join("");
      return `${hours}${kind === "hry" ? ym.slice(2, 4) : ym.slice(0, 4)}${two(+ym.slice(4))}${two(i + 1)}KC${kind === "hry" ? " 147160".padEnd(56, "9") : ""}`;
    }).join("\n");
  };
  const put = async (shelf: string, o: object, w: ReturnType<typeof web>, s = store(), now = NOW) => {
    await fill(shelf, o, { ...s, get: w.get, wait: w.wait, now, log: () => {} });
    return s;
  };
  const csv = async (shelf: string, s: ReturnType<typeof store>, from: string, to: string) => {
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "t.csv");
    await run(["csv", shelf, "--from", from, "--to", to, "--out", out], { ...s, log: () => {} });
    return readFileSync(out, "utf8").trim().split("\n");
  };
  it("潮位：1か月2回。1999年と2000年の両方の年を読み、欠測は空。差のマイナスも読む", async () => {
    const w = web((u) => new Response(tide(u)));
    const s = await put("tide-kochi", { from: "1999-12", to: "2000-01" }, w);
    expect(w.urls.slice(0, 2).map((u) => u.split("genbo/")[1])).toEqual(["1999/199912/hry199912KC.txt", "1999/199912/dep199912KC.txt"]);
    const lines = await csv("tide-kochi", s, "1999-12-31", "2000-01-01");
    expect(lines.length - 1).toBe(2 * 24 * 2);
    expect(lines).toEqual(expect.arrayContaining(["1999-12-31,0,level,100", "2000-01-01,3,level,", "2000-01-01,23,departure,-23"]));
  });
  it("潮位：確定値が出るまで（25日）は取らない。日が足りなければ置かない", async () => {
    const w = web((u) => new Response(tide(u)));
    const early = await put("tide-kochi", { from: "2026-10", to: "latest" }, w, store(), Date.parse("2026-12-24T00:00:00Z"));
    expect(early.shelves.get("shelf-tide-kochi")!.map((a) => a.name)).toEqual(["2026-10.tar"]);
    const then = await put("tide-kochi", { from: "2026-10", to: "latest" }, w, store(), Date.parse("2026-12-26T00:00:00Z"));
    expect(then.shelves.get("shelf-tide-kochi")!.map((a) => a.name)).toEqual(["2026-10.tar", "2026-11.tar"]);
    await expect(put("tide-kochi", { from: "2026-10", to: "2026-10" }, web((u) => new Response(tide(u, 30))))).rejects.toThrow("そろっていない");
  });
  const wave = (n = 30) => Buffer.concat([Buffer.from([0x92, 0x6e, 0x93, 0x5f]), Buffer.from(`,x\n${["I", "J"].flatMap((p) => Array.from({ length: n * 2 }, (_, i) => `${p},${two((i >> 1) + 1)},${i % 2 ? "12" : "00"},${i ? "10,  1.9, 8" : "-9, -9.0,-9"}`)).join("\n")}\n`)]);
  it("波：Shift_JIS を UTF-8 で置き、土佐湾だけを日本時間の9時・21時の表にする。値なしは空", async () => {
    const w = web(() => new Response(new Uint8Array(wave())));
    const s = await put("wave-tosa", { from: "2026-06", to: "2026-06" }, w);
    expect(w.urls).toEqual(["https://www.data.jma.go.jp/kaiyou/data/db/wave/chart/wavepoint/txt/2026/gmdf2606.csv"]);
    const out = mkdtempSync(join(tmpdir(), "shelf-tool-"));
    await run(["get", "wave-tosa", "--from", "2026-06-01", "--to", "2026-06-30", "--out", join(out, "w")], { ...s, log: () => {} });
    expect(gunzipSync(readFileSync(join(out, "w/wave-tosa/2026-06/2026-06.csv.gz"))).toString()).toMatch(/^地点,/);
    expect(await csv("wave-tosa", s, "2026-06-01", "2026-06-02")).toEqual(["date,time,period,height,direction", "2026-06-01,9,,,", "2026-06-01,21,10,1.9,8", "2026-06-02,9,10,1.9,8", "2026-06-02,21,10,1.9,8"]);
    await expect(put("wave-tosa", { from: "2026-06", to: "2026-06" }, web(() => new Response(new Uint8Array(wave(29)))))).rejects.toThrow("58（60 のはず）");
  });
});

describe("花粉の棚", () => {
  const JAN = Date.parse("2027-01-24T21:00:00Z"); // 日本時間 1/25 6:00
  /** 出どころの代わり。value が undefined を返す日は、まだ値が無い（404）。 */
  const site = (value: (day: string, hour: number) => number | undefined) =>
    web((url) => {
      const q = new URL(url).searchParams;
      const day = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
      const rows: string[] = [];
      for (let t = Date.parse(day(q.get("start")!)); t <= Date.parse(day(q.get("end")!)); t += 86_400_000)
        for (let h = 0; h < 24; h++) {
          const d = new Date(t).toISOString().slice(0, 10);
          const v = value(d, h);
          if (v === undefined) return new Response('{"errors":[{"message":"data does not exist"}]}', { status: 404 });
          rows.push(`39201,${d}T${String(h).padStart(2, "0")}:00:00+09:00,${v}`);
        }
      return new Response(`citycode,date,pollen\n${rows.join("\n")}\n`);
    });
  const days = (s: ReturnType<typeof store>, w: ReturnType<typeof web>, now = JAN) => fill("pollen-days", { from: "2027-01-10", to: "yesterday" }, { ...s, get: w.get, wait: w.wait, now, log: () => {} });
  const names = (s: ReturnType<typeof store>, shelf: string) => (s.shelves.get(`shelf-${shelf}`) ?? []).map((a) => a.name);

  it("始まる前は1回だけ頼んで終わる（値が無い・全部欠測のどちらでも）。ほかの 404 では止まる", async () => {
    for (const v of [undefined, -9999]) {
      const s = store();
      const w = site(() => v);
      await days(s, w);
      expect(w.urls).toEqual(["https://wxtech.weathernews.com/opendata/v1/pollen?citycode=39201&start=20270124&end=20270124"]);
      expect(names(s, "pollen-days")).toEqual([]);
    }
    const moved = web(() => new Response("Not Found", { status: 404 }));
    await expect(days(store(), moved)).rejects.toThrow("HTTP 404");
    // 同じ言葉が混ざっていても、「まだ無い」の形でなければ止まる
    for (const said of ["<html>data does not exist</html>", '{"errors":[{"message":"data does not exist"},{"message":"bad citycode"}]}', '{"errors":[{"message":"citycode data does not exist"}]}'])
      await expect(days(store(), web(() => new Response(said, { status: 404 })))).rejects.toThrow("HTTP 404");
  });
  it("始まったら、さかのぼって7日のうちの無い日を置く。間は10秒。次の朝は1回だけ", async () => {
    const s = store();
    const w = site((d) => (d >= "2027-01-18" ? 2 : undefined));
    await days(s, w);
    expect(names(s, "pollen-days")).toEqual(["24", "23", "22", "21", "20", "19", "18"].map((d) => `2027-01-${d}.tar`));
    expect(w.waits).toEqual(Array(6).fill(10_000));
    const m = manifestOf(s.shelves.get("shelf-pollen-days")![0].data);
    expect(m.credit).toContain("ポールンロボ");
    expect(m.about).toContain("個/cm²");
    expect(m.files[0].empty).toBeUndefined();
    const next = site(() => 1);
    await days(s, next, JAN + 86_400_000);
    expect(next.urls.length).toBe(1);
    expect(names(s, "pollen-days")).toContain("2027-01-25.tar");
  });
  it("始まったあとは、いちばん新しい日が全部欠測・まだ無い（404）でも、その先の日を置く", async () => {
    for (const v of [undefined, -9999]) {
      const s = store();
      await days(s, site((d) => (d === "2027-01-20" ? 3 : undefined)), Date.parse("2027-01-20T21:00:00Z"));
      expect(names(s, "pollen-days")).toEqual(["2027-01-20.tar"]);
      await days(s, site((d) => (d === "2027-01-24" ? v : 3)));
      expect(names(s, "pollen-days").sort()).toEqual(["18", "19", "20", "21", "22", "23"].map((d) => `2027-01-${d}.tar`));
    }
  });
  it("途中の時刻が欠けた日も3日まで待ち、過ぎたら、欠けた時刻を目録に残して置く。全部欠測の日も同じ", async () => {
    const s = store();
    const w = site((d, h) => (["2027-01-24", "2027-01-20"].includes(d) && h === 5 ? -9999 : ["2027-01-22", "2027-01-19"].includes(d) ? -9999 : 0));
    await days(s, w);
    expect(w.urls.length).toBe(7);
    expect(names(s, "pollen-days").sort()).toEqual(["18", "19", "20", "21", "23"].map((d) => `2027-01-${d}.tar`));
    const empty = (d: string) => manifestOf(s.shelves.get("shelf-pollen-days")!.find((a) => a.name === `2027-01-${d}.tar`)!.data).files[0].empty;
    expect(empty("20")).toEqual(["05時"]);
    expect(empty("19")?.length).toBe(24);
    expect(empty("21")).toBeUndefined();
  });
  it("取り直しを名指しで頼んだら、7日より前の日も取り直す", async () => {
    const s = store();
    const w = site(() => 1);
    await fill("pollen-days", { from: "2027-01-10", to: "2027-01-24", again: true }, { ...s, get: w.get, wait: w.wait, now: JAN, log: () => {} });
    expect(w.urls.length).toBe(15);
  });
  it("飛ぶ時期の外は、頼まない", async () => {
    const w = site(() => 0);
    await days(store(), w, Date.parse("2027-09-10T00:00:00Z"));
    expect(w.urls).toEqual([]);
    const months = monthsBetween("2022-02", "2026-12").filter((m: string) => SHELVES.pollen.pages(m).length);
    expect(months.length).toBe(37);
  });
  it("月の棚：まだ値の無い月は飛ばす。表では欠測を空にし、0 と混ぜない", async () => {
    const s = store();
    const w = site((d, h) => (d < "2027-02-01" ? undefined : h === 0 ? -9999 : h === 1 ? 0 : 5));
    await fill("pollen", { from: "2027-01", to: "latest" }, { ...s, get: w.get, wait: w.wait, now: Date.parse("2027-03-10T00:00:00Z"), log: () => {} });
    expect(names(s, "pollen")).toEqual(["2027-02.tar"]);
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "p.csv");
    await run(["csv", "pollen", "--from", "2027-02-28", "--to", "2027-02-28", "--out", out], { ...s, log: () => {} });
    expect(readFileSync(out, "utf8").split("\n").slice(0, 4)).toEqual(["date,time,pollen", "2027-02-28,0,", "2027-02-28,1,0", "2027-02-28,2,5"]);
  });
  it("行が足りない・知らないマイナスの値なら置かない", () => {
    const page = SHELVES.pollen.pages("2026-02")[0];
    expect(() => SHELVES.pollen.check("citycode,date,pollen\n39201,2026-02-01T00:00:00+09:00,0\n", page)).toThrow("行が 1（672 のはず）");
    const day = SHELVES["pollen-days"].pages("2027-02-01")[0];
    const body = `citycode,date,pollen\n${Array.from({ length: 24 }, (_, h) => `39201,2027-02-01T${String(h).padStart(2, "0")}:00:00+09:00,-1`).join("\n")}\n`;
    expect(() => SHELVES["pollen-days"].check(body, day)).toThrow("マイナス");
  });
});

describe("始まりの前と、棚どうしの独立", () => {
  const at = (jst: string) => Date.parse(`${jst}+09:00`);
  it("始めた日は、きのうがまだ始まりに届かない。止まらず、何も頼まずに待つ（2026-12-27 に止まった形）", async () => {
    const s = store();
    const w = web(() => new Response("", { status: 500 }));
    const go = (shelf: string, o: object, now: number) => fill(shelf, o, { ...s, get: w.get, wait: w.wait, now, log: () => {} });
    for (const t of ["2026-12-27T20:38:00", "2026-12-27T23:59:59", "2026-12-28T00:00:00", "2027-01-10T23:59:59"]) expect(await go("pollen-days", { from: "2026-12-27", to: "yesterday" }, at(t))).toEqual({ put: 0, took: 0 });
    expect(await go("model-days", { from: "2026-12-28", to: "yesterday" }, at("2026-12-28T06:00:00"))).toEqual({ put: 0, took: 0 });
    expect(await go("tide-kochi", { from: "2026-12", to: "latest" }, at("2026-12-28T06:00:00"))).toEqual({ put: 0, took: 0 });
    expect(w.urls).toEqual([]);
    // 書きまちがいは、これまでどおり止まる
    const now = at("2026-12-28T06:00:00");
    await expect(go("model-days", { from: "2026-12-20", to: "2026-12-10" }, now)).rejects.toThrow("の形で");
    await expect(go("model-days", { from: "2062-12-20", to: "yesterday" }, now)).rejects.toThrow("の形で");
    await expect(go("model-days", { from: "2026-02-30", to: "yesterday" }, now)).rejects.toThrow("の形で");
    await expect(go("model-days", { from: "2026-11-01", to: "yesterday" }, now)).rejects.toThrow("から");
  });

  const pdf = Buffer.from("%PDF-1.7\n\n%%EOF\n");
  const all = async (text: string, w: ReturnType<typeof web>, s = store()) => ({ s, stopped: await fillAll(text, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} }) });
  it("1つの棚が止まっても、後ろの棚は続ける。止まった棚とわけを返す", async () => {
    const w = web((u) => (u.includes("hibiten") ? new Response("", { status: 404 }) : new Response(new Uint8Array(pdf))));
    const { s, stopped } = await all("# 注\n\nnazo 2025-11 2025-11\ncharts 2025-11 2025-11\nkochi-geppo 2025-11\nkochi-geppo 2025-11 2025-11\n", w);
    expect(s.shelves.get("shelf-kochi-geppo")!.map((a) => a.name)).toEqual(["2025-11.tar"]);
    expect(stopped.map((l: string) => /^止まった棚：(\S+?)（/.exec(l)?.[1])).toEqual(["nazo", "charts", "kochi-geppo"]);
    expect(stopped[1]).toContain("HTTP 404");
  });
  it("断られた出どころには、同じ回でもう頼まない。ほかの出どころは続ける", async () => {
    const w = web((u) => (u.includes("jma.go.jp") ? new Response("", { status: 429 }) : new Response('{"errors":[{"message":"data does not exist"}]}', { status: 404 })));
    const { stopped } = await all("charts 2025-11 2025-11\nkochi-geppo 2025-11 2025-11\npollen 2026-08 2026-08\n", w);
    expect(w.urls.map((u) => new URL(u).hostname)).toEqual(["www.data.jma.go.jp", "wxtech.weathernews.com"]);
    expect(stopped.length).toBe(2);
    expect(stopped[1]).toContain("もう頼まない");
  });
  it("GitHub の回数の上限が戻らなければ、そこで終わり、見ていない棚も知らせる", async () => {
    const s = store();
    const w = web(() => new Response(new Uint8Array(pdf)));
    const full = { ...s, reader: { ...s.reader, assets: () => Promise.reject(new Error("API rate limit exceeded")) } };
    const { stopped } = await all("charts 2025-11 2025-11\nkochi-geppo 2025-11 2025-11\n", w, full);
    expect(stopped.at(-1)).toBe("見ていない棚：kochi-geppo");
    expect(w.urls).toEqual([]);
  });
  it("all は、倉庫の Actions からだけ動き、止まった棚があれば失敗で終わる（一覧は出す）", async () => {
    const list = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "shelf.txt");
    writeFileSync(list, "nazo 2025-11 2025-11\n");
    await expect(run(["all", list], { ...store(), env: {}, log: () => {} })).rejects.toThrow("Actions からだけ");
    const said: string[] = [];
    await expect(run(["all", list], { ...store(), env: { GITHUB_ACTIONS: "true", GITHUB_REPOSITORY: "a/b" }, log: (l: string) => said.push(l) })).rejects.toThrow("止まった棚：nazo");
    expect(said.some((l) => l.startsWith("charts "))).toBe(true);
  });
});

describe("PDF の棚（天気図・月報）", () => {
  it("PDF をそのまま置く。途中で切れた PDF なら置かない", async () => {
    const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.from([0xff, 0xfe, 0x80]), Buffer.from("\n%%EOF\n")]);
    const put = async (body: Buffer) => {
      const s = store();
      const w = web(() => new Response(new Uint8Array(body)));
      await fill("charts", { from: "2025-11", to: "2025-11" }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
      return { s, w };
    };
    const { s, w } = await put(pdf);
    expect(w.urls).toEqual(["https://www.data.jma.go.jp/yoho/data/hibiten/2025/202511.pdf"]);
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "c");
    await run(["get", "charts", "--from", "2025-11-18", "--to", "2025-11-18", "--out", out], { ...s, log: () => {} });
    expect(readFileSync(join(out, "charts/2025-11/2025-11.pdf")).equals(pdf)).toBe(true);
    await expect(put(pdf.subarray(0, 12))).rejects.toThrow("そろっていない");
    // 高知県の気象（月報）も同じ形
    const g = web(() => new Response(new Uint8Array(pdf)));
    const t = store();
    await fill("kochi-geppo", { from: "2025-11", to: "2025-11" }, { ...t, get: g.get, wait: g.wait, now: NOW, log: () => {} });
    expect(g.urls).toEqual(["https://www.data.jma.go.jp/kochi/kochinokishou/202511.pdf"]);
    expect(t.shelves.get("shelf-kochi-geppo")!.map((a) => a.name)).toEqual(["2025-11.tar"]);
  });
});

describe("予報の考え方を学ぶ資料の棚", () => {
  const pdf = Buffer.from("%PDF-1.7\nx\n%%EOF\n");
  it("一覧の月は形が正しく、棚の中の名前が重ならず、始まりは棚の始まり", () => {
    const keys = [...new Set(DOCS.map((d: { month: string }) => d.month))].flatMap((m) => SHELVES["yohoshi-shiryo"].pages(m).map((p: { key: string }) => p.key));
    expect(keys.length).toBe(DOCS.length);
    expect(new Set(keys).size).toBe(DOCS.length);
    for (const d of DOCS) expect(d.month, d.title).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(DOCS.map((d: { month: string }) => d.month).sort()[0]).toBe(SHELVES["yohoshi-shiryo"].first);
  });
  it("資料のある月だけ置き、名前と種類を目録に残す。取り出すとき、資料の無い月を「棚に無い」と言わない", async () => {
    const s = store();
    const w = web((url: string) => new Response(new Uint8Array(url.endsWith(".pdf") ? pdf : Buffer.from("<html>x</html>\n"))));
    await fill("yohoshi-shiryo", { from: "2018-06", to: "2019-03" }, { ...s, get: w.get, wait: w.wait, now: NOW, log: () => {} });
    const tars = s.shelves.get("shelf-yohoshi-shiryo")!;
    expect(tars.map((a) => a.name)).toEqual(["2018-07.tar", "2019-03.tar"]);
    const out = join(mkdtempSync(join(tmpdir(), "shelf-tool-")), "d");
    const said: string[] = [];
    await run(["get", "yohoshi-shiryo", "--from", "2018-06-01", "--to", "2019-03-31", "--out", out], { ...s, log: (x: string) => said.push(x) });
    expect(readFileSync(join(out, "yohoshi-shiryo/2019-03/24_chapter1.pdf")).equals(pdf)).toBe(true);
    expect(said.join()).not.toContain("棚に無い月");
    const { files } = manifestOf(tars[0].data);
    expect(files.map((f: { title: string; group: string }) => [f.title, f.group])).toEqual([["平成30年7月豪雨", "case"]]);
  });
  it("途中で切れた頁なら置かない", async () => {
    const w = web(() => new Response("<html>x"));
    await expect(fill("yohoshi-shiryo", { from: "2018-07", to: "2018-07" }, { ...store(), get: w.get, wait: w.wait, now: NOW, log: () => {} })).rejects.toThrow("そろっていない");
  });
});

describe("モデルの棚の頼み方", () => {
  it("1か月・1モデルで1回。回数の数え方（10項目・2週間ごと）で、1分600回に届かない", async () => {
    const p = await load();
    const pages = SHELVES["model-prev"].pages("2026-08", p);
    expect(pages.length).toBe(4);
    const weight = ((MODEL_FIELDS.length * 3) / 10) * (31 / 14);
    expect(weight * (60_000 / GAP_MS)).toBeLessThan(600);
    expect(weight * 4 * monthsBetween("2024-02", "2026-11").length).toBeLessThan(5000);
    const q = new URL(pages[0].url).searchParams;
    expect([q.get("start_date"), q.get("end_date"), q.get("models")]).toEqual(["2026-08-01", "2026-08-31", "jma_gsm"]);
  });
  it("時刻の数がちがう・気温が無い返事は断る。値の無い欄は目録に残す", () => {
    const s = SHELVES["model-prev"];
    const body = (n: number, t: number | null) => JSON.stringify({ hourly: { time: Array(n).fill("t"), temperature_2m_previous_day1: Array(n).fill(t), shortwave_radiation_previous_day1: Array(n).fill(null) } });
    expect(() => s.check(body(27 * 24, 1), { date: "2026-02" })).toThrow("時刻");
    expect(() => s.check(body(28 * 24, null), { date: "2026-02" })).toThrow("気温");
    s.check(body(28 * 24, 1), { date: "2026-02" });
    expect(s.empty(body(28 * 24, 1))).toEqual(["shortwave_radiation_previous_day1"]);
  });
});
