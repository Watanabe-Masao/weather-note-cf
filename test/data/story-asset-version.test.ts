// 満月の物語の素材の版（src/design/story/storyAssets.ts の STORY_ASSET_VERSION）。
// public/event/story/ の下の絵は「1 年取っておく、変わらない物」（public/_headers の /event/*）で、URL の版（?v=）でしか入れ替わらない。
// 絵の中身を変えて版を上げないと、前に開いた端末は古い絵を使い続ける（#525：#530 で A-11 を外側をぼかした版に替えたが版が 2 のままで、
// iPhone の 8P の幹に、古い A-11 の四角い縁が残った）。
// 絵を足す・差し替える・消すと、下の指紋が変わってこのテストが落ちる。そのときは STORY_ASSET_VERSION を 1 つ上げ、表に新しい版と指紋を足す
// （前の行は消さない・書き換えない）。字の書体（fonts/）は src/styles/03-event-story.css の @font-face に自分の版があるので、ここでは数えない。
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STORY_ASSET_VERSION, storyAsset } from "../../src/design/story/storyAssets";

const ROOT = "public/event/story";

/** 版ごとの、そのときの絵（webp）全部の指紋。版 2 までは、このテストの前（同じ版で中身が何度か変わった）。 */
const DIGESTS: Record<number, string> = {
  3: "09708e0571cbd97c0d6b8c6f21501d3e8aea69d9d8a1d16073227a89eb3a2952",
  // ウルフムーンの絵を足した（既刊の絵はそのまま）。
  4: "52482784543819a72f58f195c12472cf0ad7b17b4b1fdb3d970baf1058bbb399",
  // コールドムーンの、型抜き・ぼかし・色の重ね方を焼き込んだ絵を足した（既刊の絵はそのまま）。
  5: "834a437a9f971ef89e7e3716b241daa0f5014528ee9d753ce3a0925410b95059",
  // 使わなくなった絵を 26 枚消した（#526。使っている絵はそのまま）。
  6: "4f15e22a3f39ae0ff967517cce6f8fc26d1df971b41bc66c81b27604fe0357d7",
};

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/** 絵の名前と中身の指紋（場所の書き方は / にそろえ、名前の順に並べる）。 */
function digest(): string {
  const files = walk(ROOT)
    .map((f) => f.split("\\").join("/"))
    .filter((f) => f.endsWith(".webp"))
    .sort();
  const h = createHash("sha256");
  for (const f of files) {
    h.update(`${f}\n`);
    h.update(readFileSync(f));
  }
  return h.digest("hex");
}

describe("満月の物語の素材の版", () => {
  it("絵の中身が変わったら版も上がっている（今の版の指紋が、今の絵と同じ）", () => {
    expect(
      DIGESTS[STORY_ASSET_VERSION],
      `public/event/story/ の絵が変わった。STORY_ASSET_VERSION を ${STORY_ASSET_VERSION + 1} に上げ、表に ${STORY_ASSET_VERSION + 1}: "${digest()}" を足す`,
    ).toBe(digest());
  });

  it("表は版が上がるたびに足す（今の版がいちばん新しく、同じ指紋の版が2つない）", () => {
    const versions = Object.keys(DIGESTS).map(Number);
    expect(Math.max(...versions)).toBe(STORY_ASSET_VERSION);
    expect(new Set(Object.values(DIGESTS)).size).toBe(versions.length);
  });

  it("素材の URL に今の版が付く", () => {
    expect(storyAsset("cold", "hole-sleep")).toBe(`/event/story/cold/hole-sleep.webp?v=${STORY_ASSET_VERSION}`);
  });
});
