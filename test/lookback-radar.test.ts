// 雨雲の絵の機械の読み（scripts/lookback-radar.mjs、docs/lookback.md 2-2章）：場所と段を画素から正しく出すこと、
// 絵が無いのと雨が無いのを分けること、人か AI の書いた行の読み違い・読み落としを言うこと。
import { readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { scopedNumbers } from "../scripts/lookback-check-lib.mjs";
// @ts-expect-error 型の無い .mjs
import { mapPlace, mapXY, radarSheet } from "../scripts/lookback-pictures.mjs";
// @ts-expect-error 型の無い .mjs
import { decodePng } from "../scripts/png.mjs";
// @ts-expect-error 型の無い .mjs
import { checkRadar, radarText, readRadar } from "../scripts/lookback-radar.mjs";
import { compassAt } from "../shared/ids/windDir";
import { radarTiles } from "../shared/radar";
import { RAIN_LEVELS } from "../shared/rainNow";
import { distanceBearing } from "../shared/typhoon";

const tiles = radarTiles();
const coast = JSON.parse(readFileSync("public/data/coast-japan.json", "utf8"));
const KOCHI = [33.567, 133.548] as const;
const chunk = (type: string, data: Buffer) => {
  const [n, crc, body] = [Buffer.alloc(4), Buffer.alloc(4), Buffer.concat([Buffer.from(type, "latin1"), data])];
  n.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([n, body, crc]);
};
/** 気象庁の雨雲の絵と同じ形（色番号と、透ける色）。番号 0 は透ける、1〜8 は段の色、9 は見込んでいない色。 */
function tilePng(px: Buffer) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(256, 0);
  head.writeUInt32BE(256, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const rows = Buffer.concat(Array.from({ length: 256 }, (_, y) => Buffer.concat([Buffer.alloc(1), px.subarray(y * 256, (y + 1) * 256)])));
  const colors = Buffer.from([0, 0, 0, ...RAIN_LEVELS.flatMap((l) => [...l.rgb]), 0, 255, 0]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", colors), chunk("tRNS", Buffer.from([0])), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
interface Spot { lat: number; lon: number; half: number; level: number }
/** 中心と半分の幅（画素）と段（8 は見込んでいない色）で、四角い雨の域を描いた 1 こま。 */
function frame(hour: number, spots: Spot[]) {
  return {
    hour,
    tiles: tiles.map((t) => {
      const px = Buffer.alloc(256 * 256);
      for (const s of spots) {
        const [cx, cy] = mapXY(s.lat, s.lon).map(Math.floor);
        for (let y = cy - s.half; y <= cy + s.half; y++) for (let x = cx - s.half; x <= cx + s.half; x++) {
          const [a, b] = [x - t.x * 256, y - t.y * 256];
          if (a >= 0 && b >= 0 && a < 256 && b < 256) px[b * 256 + a] = s.level + 1;
        }
      }
      return { ...t, body: tilePng(px) };
    }),
  };
}
const read = (frames: object[]) => readRadar(frames, tiles, coast, { distanceBearing, compassAt, RAIN_LEVELS });
let radar: { hours: any[]; bands: string[] };
beforeAll(() => {
  radar = read([
    frame(1, []),
    { hour: 2, tiles: [] },
    frame(3, [{ lat: KOCHI[0], lon: KOCHI[1], half: 5, level: 3 }]),
    // 東へ約 3km（輪の中）に、いちばん弱い段の小さな域。西へ約 50km に広い域
    frame(4, [{ lat: 33.567, lon: 133.585, half: 1, level: 0 }, { lat: 33.567, lon: 133.0, half: 12, level: 4 }]),
    // 四国の外（室戸岬の南の海上）だけ
    frame(5, [{ lat: 32.6, lon: 134.2, half: 6, level: 1 }]),
    frame(6, [{ lat: 33.567, lon: 133.35, half: 3, level: 1 }]),
  ]);
}, 30_000);
const at = (h: number) => radar.hours.find((r) => r.hour === h);

describe("画素から読む", () => {
  it("地図の画素と緯度経度は、行って戻る", () => {
    const [lat, lon] = mapPlace(...(mapXY(...KOCHI) as [number, number]));
    expect(lat).toBeCloseTo(KOCHI[0], 6);
    expect(lon).toBeCloseTo(KOCHI[1], 6);
  });
  it("絵が無い時刻と、雨の無い時刻を分ける", () => {
    expect(at(1)).toEqual({ hour: 1, at: -1, near: null, near1: null, unread: 0, share: 0, shikoku: [], small: 0 });
    expect(at(2)).toEqual({ hour: 2, none: true });
  });
  it("高知の地点の段。かからないときは、いちばん近い域と、1mm/h 以上のいちばん近い域を分けて出す", () => {
    expect(at(3).at).toBe(3);
    expect(at(4)).toMatchObject({ at: -1, near: { dir: "東", level: 0 }, near1: { dir: "西", level: 4 }, small: 1 });
    expect(at(4).near.km).toBeGreaterThan(2);
    expect(at(4).near.km).toBeLessThan(4);
    expect(at(4).near1.km).toBeGreaterThan(40);
  });
  it("四国の中の域だけを並べる。海の上の域は、いちばん近い域としてだけ出す", () => {
    expect(at(4).shikoku).toHaveLength(1);
    expect(at(4).shikoku[0]).toMatchObject({ dir: "西", level: 4, lon: [132.9, 133.1] });
    expect(at(5)).toMatchObject({ shikoku: [], small: 0, near: { dir: "南南東" } });
  });
  it("見込んでいない色は、雨なしにも、雨の域にもしない（いちばん近い域・広さにも入れない）", () => {
    const r = read([frame(1, [{ lat: KOCHI[0], lon: KOCHI[1], half: 6, level: 8 }])]);
    expect(r.hours[0]).toMatchObject({ at: null, unread: 169, near: null, share: 0, shikoku: [], small: 0 });
    expect(radarText(r)[1]).toContain("高知の地点に色が読めない");
    expect(radarText(r)[1]).toContain("色の読めない画素が169");
    const told = (s: string) => checkRadar(`雨雲（01時）：${s}`, r).wrong;
    expect(told("1時は高知の印にかかる")[0]).toContain("絵の中に雨の域が無い");
    expect(told("1時は高知の印にかかっていない")[0]).toContain("無いとは言えない");
  });
  it("段の色に近いだけの色は、段にしない", () => {
    const near = RAIN_LEVELS.map((l, i) => (i === 0 ? { ...l, rgb: [240, 242, 255] } : l));
    const r = readRadar([frame(1, [{ lat: KOCHI[0], lon: KOCHI[1], half: 0, level: 0 }])], tiles, coast, { distanceBearing, compassAt, RAIN_LEVELS: near });
    expect(r.hours[0].at).toBeNull();
  });
  it("絵が 1 枚でも足りないこまは、雨なしでなく「絵が無い」", () => {
    const f = frame(1, []);
    expect(read([{ hour: 1, tiles: f.tiles.slice(1) }]).hours[0]).toEqual({ hour: 1, none: true });
  });
  it("壊れた絵は読まない", () => {
    const f = frame(1, []);
    const body = Buffer.from(f.tiles[0]!.body);
    body[60] = body[60]! ^ 1;
    expect(() => decodePng(body)).toThrow("壊れている");
    expect(() => decodePng(body.subarray(0, 50))).toThrow("途中で切れている");
  });
  it("並べ絵に縮めても、1 画素の域が消えない", () => {
    // 縮め方で捨てられていた所（4 画素に 1 つ）を通るように、続く 4 か所で試す
    for (let k = 0; k < 4; k++) {
      const [lat, lon] = mapPlace(...((mapXY(33.7, 132.7) as [number, number]).map((v) => Math.floor(v) + k + 0.5) as [number, number]));
      const im = decodePng(radarSheet([frame(1, [{ lat, lon, half: 0, level: 5 }])], tiles, { rings: [] }));
      let n = 0;
      for (let i = 0; i < im.px.length; i += 4) if (im.px[i] === 255 && im.px[i + 1] === 153 && im.px[i + 2] === 0) n++;
      expect(n, `${k}`).toBe(1);
    }
  });
});

describe(".txt の行", () => {
  it("1 こま 1 行。人の書く行（「雨雲（」）とは、頭の字で分かれる", () => {
    const lines: string[] = radarText(radar);
    expect(lines[0]).toContain("絵が無い時刻 2時");
    expect(lines.find((l) => l.includes(" 03時"))).toContain("高知の地点にかかる（10〜20mm/h）");
    expect(lines.find((l) => l.includes(" 04時"))).toMatch(/高知の地点にかからないが、輪にはかかる。いちばん近い域は東へ\d\.\dkm（1mm\/h未満）、1mm\/h以上では西へ\d+km。四国の中（広さの約\d+%）：西に/);
    expect(lines.find((l) => l.includes(" 01時"))).toContain("絵の中に雨の域が無い。四国の中：雨の域が無い");
    expect(lines.some((l) => l.startsWith("雨雲（"))).toBe(false);
    expect(radarText(null)).toEqual([]);
  });
  it("機械の読みの数は、雨雲のことを書いた文だけが使える", () => {
    const have = scopedNumbers("気温 12.3\n雨雲の機械の読み 07時：いちばん近い域は西へ47km");
    expect(have("雨雲は西へ47km").has(47)).toBe(true);
    expect(have("湿度は47%").has(47)).toBe(false);
    expect(have("湿度は47%").has(12.3)).toBe(true);
  });
});

describe("書いた行を照らす", () => {
  const TOLD = "3時と4時は高知の印にかかる。";
  const check = (s: string): { wrong: string[]; unchecked: number[] } => checkRadar(`雨雲（03時）：${s}`, radar);
  const wrong = (s: string) => check(s).wrong;
  it("合っていれば何も言わない。行が無い日・機械の読みが無い日も言わない", () => {
    expect(wrong(TOLD)).toEqual([]);
    expect(wrong(`${TOLD}1時と5時は高知の近くに無く、四国の上にも無い。`)).toEqual([]);
    expect(checkRadar("天気図（09時）：前線", radar)).toEqual({ wrong: [], unchecked: [] });
    expect(checkRadar("雨雲（03時）：高知の印にかかっていない", null)).toEqual({ wrong: [], unchecked: [] });
  });
  it("かかるのに「かからない」、かからないのに「かかる」", () => {
    expect(wrong(`${TOLD}3時から5時は、高知の印にはかかっていない。`)).toHaveLength(2);
    expect(wrong(`${TOLD}6時は高知の印の西の縁にかかる。`)[0]).toContain("6時はいちばん近い域は西へ");
  });
  it("地点（真上）と輪を分ける：輪の中だけの域は「地点にかからず、印の輪にかかる」", () => {
    expect(wrong("3時は高知の地点にかかる。3時と4時は高知の印にかかる。4時は高知の地点にはかからない。")).toEqual([]);
    expect(wrong(`${TOLD}4時は高知の地点にかかる。`)[0]).toContain("4時はいちばん近い域は東へ");
    expect(wrong(`${TOLD}3時は高知の地点にはかからない。`)[0]).toContain("3時は高知の地点にかかる");
  });
  it("「〜ません」「〜ず」も「無い」と読む。四国の前線の話は、雨の域の話として読まない", () => {
    expect(wrong(`${TOLD}5時と6時は高知の印にかかっていません。`)).toEqual([]);
    expect(wrong(`${TOLD}5時と6時は高知の印にかからず、四国に前線も無い。`)).toEqual([]);
    expect(wrong(`${TOLD}4時は高知の印にかかりません。`)[0]).toContain("4時は");
  });
  it("四国の小さな域が 1 つでもあれば「四国に無い」と合わない", () => {
    const r = read([frame(1, [{ lat: 33.6, lon: 133.0, half: 0, level: 1 }])]);
    expect(r.hours[0]).toMatchObject({ shikoku: [], small: 1, share: 0 });
    expect(checkRadar("雨雲（01時）：1時は四国に無い", r).wrong[0]).toContain("小さな域が1つある");
    expect(checkRadar("雨雲（01時）：1時は四国に小さな域が1つだけ", r).wrong).toEqual([]);
    expect(radarText(r)[1]).toContain("小さな域1つ");
  });
  it("輪の線は、丸めた km で決めない（7.502km は輪の外）", () => {
    const r = { bands: [], hours: [{ hour: 1, at: -1, near: { km: 7.502, dir: "東", level: 0 }, near1: null, unread: 0, share: 0, shikoku: [], small: 0 }] };
    expect(checkRadar("雨雲（01時）：1時は高知の印にかかっていない", r).wrong).toEqual([]);
  });
  it("絵の無い時刻に「無い」と書けない。照らせなかった時刻は unchecked に出す", () => {
    expect(wrong(`${TOLD}2時は高知の印にかかっていない。`)[0]).toContain("2時は絵が無く");
    expect(wrong(`${TOLD}1時から2時は絵が無い時刻。`)).toEqual([expect.stringContaining("1時は絵がある")]);
    expect(check(`${TOLD}1時は雨の域が無い。`).unchecked).toEqual([1, 5, 6]);
    expect(check(`${TOLD}1時・5時・6時は高知の印にかかっていない。`)).toEqual({ wrong: [], unchecked: [] });
  });
  it("向きを付けた「無い」と、「ほかの時刻」は照らさない", () => {
    expect(wrong(`${TOLD}4時は印の西には域がほぼ無い。`)).toEqual([]);
    expect(wrong(`${TOLD}4時は四国に小さな域、ほかの時刻は四国に無い。`)).toEqual([]);
  });
  it("「近くに無い」「四国に無い」", () => {
    expect(wrong(`${TOLD}6時は、高知の近くに雨の域は無い。`)[0]).toContain("6時は");
    expect(wrong(`${TOLD}4時から5時は四国の上に雨の域が無い。`)).toHaveLength(1);
  });
  it("輪にかかる時刻を書いていなければ、読み落としと言う", () => {
    expect(wrong("1時は高知の近くに無い。3時は高知の印にかかる。")).toEqual([expect.stringMatching(/^4時は、高知の印の輪に/)]);
  });
  it("時刻は、同じ節・「どちらも」・前の文から引きつぐ。「4時30分」は毎正時として読まない", () => {
    expect(wrong(`${TOLD}4時は西に、5時は南の海上に域があり、どちらも高知の印にはかかっていない。`)[0]).toContain("4時は");
    expect(wrong(`${TOLD}4時は、西に広い域。高知の印にはかかっていない。`)[0]).toContain("4時は");
    expect(wrong(`${TOLD}1時は雨の域が無い。4時30分は高知の印にかかっていない。`)).toEqual([]);
  });
});
