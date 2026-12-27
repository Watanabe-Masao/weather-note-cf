// 試験のための、雨雲・解析雨量のタイルの作り物。
import { crc32, deflateSync } from "node:zlib";
import { RAIN_LEVELS } from "../../shared/rainNow";

const chunk = (type: string, data: Buffer) => {
  const [n, crc, body] = [Buffer.alloc(4), Buffer.alloc(4), Buffer.concat([Buffer.from(type, "latin1"), data])];
  n.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([n, body, crc]);
};
/** 気象庁の雨雲の絵と同じ形（色番号と、透ける色）。番号 0 は透ける、1〜8 は段の色、9 は見込んでいない色。 */
export function tilePng(px: Buffer) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(256, 0);
  head.writeUInt32BE(256, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const rows = Buffer.concat(Array.from({ length: 256 }, (_, y) => Buffer.concat([Buffer.alloc(1), px.subarray(y * 256, (y + 1) * 256)])));
  const colors = Buffer.from([0, 0, 0, ...RAIN_LEVELS.flatMap((l) => [...l.rgb]), 0, 255, 0]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", colors), chunk("tRNS", Buffer.from([0])), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}
