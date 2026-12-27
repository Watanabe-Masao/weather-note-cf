// 雨の量の絵（解析雨量）の読みと、ひまわりの雲の画像を並べる所、そのための JPEG の部品（docs/lookback.md 2-2章）。
// 気象庁の画像は git に入れないので、絵はどれも作り物。
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { decodeJpeg } from "../scripts/jpeg.mjs";
// @ts-expect-error 型の無い .mjs
import { cloudsOf, radarOf } from "../scripts/lookback-around.mjs";
// @ts-expect-error 型の無い .mjs
import { mapXY } from "../scripts/lookback-pictures.mjs";
// @ts-expect-error 型の無い .mjs
import { amountText } from "../scripts/lookback-radar.mjs";
// @ts-expect-error 型の無い .mjs
import { decodePng } from "../scripts/png.mjs";
// @ts-expect-error 型の無い .mjs
import { load } from "../scripts/shelf.mjs";
import { tilePng } from "./support/rainTile";

/** 20×18、左上 (220,40,120)・右上 (30,40,120)・左下 (220,200,120)・右下 (30,200,120)。色は縦横半分に間引いた形（4:2:0）。 */
const FOUR = Buffer.from("/9j/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAASABQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDzyvDfiT/yOuo/9sf/AEUlfqd/wr7wF/0JGgf+C2H/AOJrw34k/D7wF/wmuo/8URoH/LH/AJhsP/PJP9mo4b4+w31qX7mXwvqu6PsfGrxNwn9gUf3Ev40eq/kqH5+0V9uf8K+8Bf8AQkaB/wCC2H/4mivtf9fsN/z5l96P5h/4ibhP+fEvvR9b14b8Sf8AkddR/wC2P/opKKK/nrhv/epf4X+aPu/Gr/kQUf8Ar9H/ANIqHM0UUV9sfzCf/9k=", "base64");
/** 256×256 の、(200,60,60) の 1 色。 */
const RED = Buffer.from(`/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAEAAQADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAQG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AngIWo${"A".repeat(510)}f/9k=`, "base64");
const at = (im: { w: number; px: Buffer }, x: number, y: number) => [...im.px.subarray((y * im.w + x) * 4, (y * im.w + x) * 4 + 3)];
const near = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))) <= 12;
const coast = JSON.parse(readFileSync("public/data/coast-japan.json", "utf8"));
const D = "2026-12-25";
let p: any;
beforeAll(async () => { p = await load(new URL("../scripts/lookback-material-parts.mjs", import.meta.url)); }, 60_000);

describe("JPEG の部品", () => {
  it("大きさが 8 の倍数でない、色を間引いた絵も、場所と色が合う", () => {
    const im = decodeJpeg(FOUR);
    expect([im.w, im.h]).toEqual([20, 18]);
    expect([at(im, 2, 2), at(im, 17, 2), at(im, 2, 15), at(im, 17, 15)].map((c, i) => near(c, [[220, 40, 120], [30, 40, 120], [220, 200, 120], [30, 200, 120]][i]))).toEqual([true, true, true, true]);
  });
  it("途中で切れた物・ほかの形は、読まずに断る", () => {
    expect(() => decodeJpeg(FOUR.subarray(0, FOUR.length - 30))).toThrow("JPEG");
    expect(() => decodeJpeg(Buffer.from("PNG"))).toThrow("JPEG ではない");
    const progressive = Buffer.from(FOUR);
    progressive[progressive.indexOf(Buffer.from([0xff, 0xc0])) + 1] = 0xc2;
    expect(() => decodeJpeg(progressive)).toThrow("読めない形");
  });
});

describe("ひまわりの雲の画像", () => {
  const files = (hours: number[], skip = "") => new Map(hours.flatMap((h) => p.SAT_TILES.map((c: { z: number; x: number; y: number }) => [p.satKey({ ms: Date.parse(`${D}T00:00:00+09:00`) + h * 3_600_000, product: "ir" }, c.z, c.x, c.y), RED])).filter(([k]) => k !== skip) as [string, Buffer][]);
  it("そろった時刻だけを使い、1 枚でも欠けた時刻は × にして、わけを残す", () => {
    const skip = p.satKey({ ms: Date.parse(`${D}T01:00:00+09:00`), product: "ir" }, 6, 55, 25);
    const notes: string[] = [];
    const dir = mkdtempSync(join(tmpdir(), "kumo-"));
    expect(cloudsOf(files([0, 1, 9], skip), D, dir, { p, coast, note: (s: string) => notes.push(s) })).toEqual([0, 9]);
    expect(notes[0]).toMatch(/^赤外 1・2・3・.*、色つき 8・9・/);
    const im = decodePng(readFileSync(join(dir, "kumo-00-07.png")));
    expect(near(at(im, 60, 300), [200, 60, 60]), "0 時は絵").toBe(true);
    expect(near(at(im, 520 + 60, 300), [40, 40, 40]), "1 時は絵が無い").toBe(true);
    // 高知の印は、地図の高知の所（段階 8 の画素から、段階 6 のタイル・3 分の 2 の大きさへ）
    const [x, y] = mapXY(33.567, 133.548).map((v: number, i: number) => Math.round((v / 4 - [54, 25][i] * 256) * (2 / 3)));
    expect(at(im, x + 12, y)).toEqual([230, 0, 0]);
  });
  it("1 つもそろわなければ、投げる（「雲が無い」と取り違えない）", () => {
    expect(() => cloudsOf(new Map(), D, "/nowhere", { p, coast, note: () => {} })).toThrow("そろった時刻が無い");
  });
});

it("雨の量の絵：高知の地点の段と、四国でいちばん多い所。雨雲の絵とは別の置き場から取る", async () => {
  const [kx, ky] = mapXY(33.567, 133.548);
  const asked: string[] = [];
  const page = async (u: string) => {
    asked.push(new URL(u).pathname);
    const [, x, y] = u.match(/8\/(\d+)\/(\d+)\.png$/)!.map(Number);
    const px = Buffer.alloc(256 * 256);
    const put = (X: number, Y: number, level: number) => { if (Math.floor(X / 256) === x && Math.floor(Y / 256) === y) px[(Math.floor(Y) & 255) * 256 + (Math.floor(X) & 255)] = level + 1; };
    if (u.includes("20261224160000")) put(kx, ky, 1), put(kx, ky - 40, 4); // 1 時
    if (u.includes("20261224170000")) throw new Error("HTTP 404"); // 2 時
    return tilePng(px);
  };
  const got = await radarOf(D, mkdtempSync(join(tmpdir(), "ame-")), { p, appUrl: "https://app.example", page, coast, note: () => {}, kind: "rain" });
  expect(asked[0]).toMatch(/^\/api\/radar-file\/radar\/rasrf\/2026-12\/20261224160000\/none\/8\//);
  const [here, land] = amountText(got.read);
  expect(here).toContain("1時 1〜5mm／3時 無し／");
  expect(here).toContain("絵が無い時刻 2時");
  expect(land).toMatch(/いちばん多い段は20〜30mmで、1時（高知から北へ2\dkm）$/);
  expect(amountText({ ...got.read, hours: got.read.hours.slice(3) })[1]).toContain("雨の量が出た所は無い");
});
