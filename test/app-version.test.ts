// 端末で動いているアプリの版を見せる（段階4 工程2、12/4 渡辺さん「端末で最新のバージョンが保証される仕組み」の ③）。
// 版は、ビルドした本体のファイル名の印（/assets/index-<印>.js）。新しい版を探した時刻と、届いて待っているかも持つ。
import { describe, expect, it } from "vitest";
import { buildTag, pwaState, versionLine } from "../src/appVersion";

describe("アプリの版", () => {
  it("ビルドした本体のファイル名から版の印を取る", () => {
    expect(buildTag("https://example.test/assets/index-mWnH7DcM.js")).toBe("mWnH7DcM");
    expect(buildTag("http://127.0.0.1:8811/assets/index-B0_x-9aZ.js")).toBe("B0_x-9aZ");
  });

  it("ビルドしていない（開発のサーバー）なら「開発版」", () => {
    expect(buildTag("http://localhost:5173/src/appVersion.ts")).toBe("開発版");
    expect(buildTag("")).toBe("開発版");
  });

  it("見せる 1 行：版、新しい版を最後に探した時刻、届いて待っているか", () => {
    const at = Date.parse("2026-12-04T12:40:00Z"); // 21:40 JST
    expect(versionLine({ tag: "mWnH7DcM", lastCheck: null, pending: false })).toBe("mWnH7DcM（新しい版はまだ探していません）");
    expect(versionLine({ tag: "mWnH7DcM", lastCheck: at, pending: false })).toBe("mWnH7DcM（新しい版を探した 12/4 21:40）");
    expect(versionLine({ tag: "mWnH7DcM", lastCheck: at, pending: true })).toBe("mWnH7DcM（新しい版が届いています。アプリを裏に回すと切り替わります）");
  });

  it("状態は1か所（pwa.ts が書き、画面が読む）", () => {
    expect(pwaState).toMatchObject({ lastCheck: null, pending: false });
  });
});
