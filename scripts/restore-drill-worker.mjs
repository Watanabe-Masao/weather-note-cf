// 戻す練習の、Worker の側（scripts/restore-drill.mjs が手元で動かす。本番には置かない）。
// 受け取ったファイルを空の R2 に入れ、読み返して目録の大きさ・sha256 と比べ、アプリが使っている関数で開く。
import { gunzip, isPng, sha256 } from "../worker/src/r2Files";
import { radarFile } from "../worker/src/radarArchive";
import { isWholeTile } from "../worker/src/satelliteArchive";
import { wxchartFile } from "../worker/src/wxchartSaved";

const picture = async (r) => (r.status !== 200 ? `HTTP ${r.status}` : isPng(new Uint8Array(await r.arrayBuffer())) ? null : "PNG ではない");

/** 開けなければ、わけを返す。控えの種類（archive.mjs の KINDS）を足したら、ここで開けるようにする（足し忘れは test/archive-tool.test.ts が落とす）。 */
export async function opens({ key, kind }, data, bucket) {
  if (kind === "radar" || kind === "rain") return picture(await radarFile(`/api/radar-file/${key}`, bucket));
  if (kind === "chart" || kind === "chart-forecast") return picture(await wxchartFile(`/api/wxchart-file/${key}`, bucket));
  if (kind === "satellite") return isWholeTile(data) ? null : "256×256 の JPEG ではないか、途中で切れている";
  if (key.endsWith(".gz")) {
    const text = new TextDecoder().decode(await gunzip(data));
    if (key.endsWith(".xml.gz")) return /<Report[\s>]/.test(text) ? null : "電文の形ではない";
    JSON.parse(text);
    return null;
  }
  if (key.endsWith(".png")) return isPng(data) ? null : "PNG ではない";
  if (key.endsWith(".pdf")) return new TextDecoder().decode(data.slice(0, 5)) === "%PDF-" ? null : "PDF ではない";
  return "知らない種類";
}

async function one(f, data, bucket) {
  await bucket.put(f.key, data);
  const got = await bucket.get(f.key);
  if (!got) return "入れたのに無い";
  const back = new Uint8Array(await got.arrayBuffer());
  if (back.length !== f.bytes) return `大きさ ${back.length}／${f.bytes}`;
  if ((await sha256(back)) !== f.sha256 && !(f.key.endsWith(".gz") && (await sha256(await gunzip(back))) === f.sha256)) return "sha256 がちがう";
  return opens(f, back, bucket);
}

export default {
  async fetch(req, env) {
    if (req.method === "GET") {
      let n = 0;
      for (let cursor, more = true; more; ) {
        const l = await env.BUCKET.list({ cursor });
        n += l.objects.length;
        more = l.truncated;
        cursor = l.cursor;
      }
      return Response.json(n);
    }
    // 頭の4バイト＝目録（JSON）の長さ、目録、ファイルの中身を順に。
    const body = await req.arrayBuffer();
    const len = new DataView(body).getUint32(0);
    const files = JSON.parse(new TextDecoder().decode(new Uint8Array(body, 4, len)));
    let at = 4 + len;
    const bad = [];
    for (const f of files) {
      const data = new Uint8Array(body.slice(at, at + f.size));
      at += f.size;
      const why = await one(f, data, env.BUCKET).catch((e) => String(e));
      if (why) bad.push(`${f.key}：${why}`);
    }
    return Response.json(bad);
  },
};
