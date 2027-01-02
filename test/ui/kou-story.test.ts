// @vitest-environment jsdom
// 暦の本（src/koyomi/KouStory.tsx・KouBook.tsx）：候のページから節気の扉へ上がり、扉から七十二候の糸へ、糸から候へ（12/22 UI 担当の見本）。
// 上の帯（12/22）：題の上の「〇〇の n つめの候 ›」で扉へ、その上の細い糸（.koyomi-bar）で七十二候の糸へ。左上の「‹ 戻る先」で 1 つ戻る。
import { describe, expect, it } from "vitest";
import { flushSync } from "react-dom";
import { renderPart } from "../support/renderPart";
import { KOU_NOTES } from "../../src/koyomi/kouNotes";
import { SEKKI_NOTES } from "../../src/koyomi/sekkiNotes";
import { EQUINOX_DAYS_TITLE, GESHI_TITLE, RIKKA_TITLE, RISSHU_TITLE, RISSHUN_TITLE, RITTOU_TITLE, SHUBUN_TITLE, SHUNBUN_TITLE, TOJI_TITLE } from "../../src/reading/catalog";

const { KouStory, storiesOf } = (await import(/* @vite-ignore */ `../../src/koyomi/${"KouStory"}.tsx`)) as { KouStory: never; storiesOf: (f: (name: string) => unknown) => unknown[] };
const stories = storiesOf((name: string) => (KOU_NOTES[name] ? { name, note: KOU_NOTES[name] } : null));
const props = { stories, sekki: SEKKI_NOTES, start: "霜始降", today: "2026-10-25", onClose: () => {} };
const click = (body: HTMLElement, sel: string, text?: RegExp): void => {
  // 1 つの操作の中で続けて押すので、押すたびに描き直す（act は外側でまとめて描くため）。
  flushSync(() => {
    ([...body.querySelectorAll(sel)].find((b) => !text || text.test(b.textContent ?? "")) as HTMLElement).click();
  });
};

// 扉の上の糸（二十四節気の初候の位置）から七十二候の糸へ。どの糸も選ばずに開く
const toIndex = (b: HTMLElement) => {
  click(b, ".koyomi-story-up");
  click(b, ".koyomi-bar");
};
const backTo = (b: HTMLElement) => b.querySelector(".koyomi-back")?.textContent ?? null;

describe("暦の本", () => {
  it("候のページ：題・見出し・糸の枠・資料。前の候からの一行は糸の枠に", () => {
    const t = renderPart(KouStory, { ...props, start: "蟋蟀在戸" }, null, (b) => b.querySelector(".koyomi-story")?.textContent ?? "");
    expect(t).toMatch(/^寒露の3つめの候\s*蟋蟀在戸/);
    expect(t).toMatch(/壁から、戸口へ/);
    // 糸の端の候は、反対の端へ巡る（糸の画面と同じく、一年をひと回りする糸。12/22）
    expect(t).toMatch(/声と音の糸\s*水辺のせきれいから、夜の戸口のこおろぎへ。[\s\S]*鶺鴒鳴[\s\S]*蟋蟀在戸\s*寒露[\s\S]*雉始雊/);
    expect(t).not.toMatch(/糸はここまで/);
  });
  it("「霜降の1つめの候 ›」で節気の扉：節気の話（霜は霜始降から移した）と 3 つの候", () => {
    const t = renderPart(KouStory, props, (b) => click(b, ".koyomi-story-up", /^霜降の1つめの候/), (b) => b.querySelector(".koyomi-door")?.textContent ?? "");
    expect(t).toMatch(/二十四節気　20 番目\s*霜降\s*そうこう/);
    expect(t).toMatch(/同じ屋根の、朝[\s\S]*氷の張る朝は、もう少し先です。[\s\S]*続きを読む/);
    expect(t).toMatch(/ある土地の一場面です。/);
    // 仕組みの話は「続きを読む」のうしろ
    expect(t).not.toMatch(/気温が零度より上でも、葉は凍る/);
    const more = renderPart(KouStory, props, (b) => {
      click(b, ".koyomi-story-up", /^霜降の1つめの候/);
      click(b, ".koyomi-door-more");
    }, (b) => b.querySelector(".koyomi-door")?.textContent ?? "");
    expect(more).toMatch(/気温が零度より上でも、葉は凍る[\s\S]*降っては止む、初時雨/);
    expect(t).toMatch(/霜降の 3 つの候[\s\S]*霜始降[\s\S]*霎時施[\s\S]*楓蔦黄/);
  });
  it("光の一瞬の節気の扉：挿絵・情景・発見・次へ渡す一行・注記。読みものへの入口は、読みものがある節気だけ", () => {
    const door = (start: string, term: RegExp): { t: string; art: number; read: number } => JSON.parse(renderPart(KouStory, { ...props, start }, (b) => click(b, ".koyomi-story-up", term), (b) => JSON.stringify({ t: b.querySelector(".koyomi-door")?.textContent ?? "", art: b.querySelectorAll(".koyomi-door .koyomi-story-art img").length, read: b.querySelectorAll('.koyomi-door [aria-label="読みものへ"]').length })));
    const toji = door("乃東生", /冬至/);
    expect(toji.t).toMatch(/真昼の、奥の壁[\s\S]*奥の壁に当たっています。[\s\S]*日はここから少しずつ、窓の方へ帰っていきます。[\s\S]*空の読みもの　冬至[\s\S]*冬至の 3 つの候[\s\S]*注記/);
    expect(toji.t).not.toMatch(/情景|発見/);
    expect([toji.art, toji.read]).toEqual([1, 1]);
    const geshi = door("乃東枯", /夏至/);
    expect(geshi.t).toMatch(/越えていた影です。/);
    expect([geshi.art, geshi.read]).toEqual([1, 1]);
    const taisho = door("桐始結花", /大暑/);
    expect([taisho.art, taisho.read]).toEqual([1, 0]);
  });
  // 想定する故障：扉の入口の表から 1 話が抜ける・題を取り違える、春分と秋分の豆知識の入口が消える（読みものの側に同じ字が残るので、dist の見張りでは気づけない）
  it("読みものがある 8 つの節気の扉に、その話の題の入口がある。豆知識の入口は春分と秋分だけ", () => {
    const doors: [string, string, string][] = [
      ["東風解凍", "立春", RISSHUN_TITLE], ["雀始巣", "春分", SHUNBUN_TITLE], ["蛙始鳴", "立夏", RIKKA_TITLE], ["乃東枯", "夏至", GESHI_TITLE],
      ["涼風至", "立秋", RISSHU_TITLE], ["雷乃収声", "秋分", SHUBUN_TITLE], ["山茶始開", "立冬", RITTOU_TITLE], ["乃東生", "冬至", TOJI_TITLE],
    ];
    for (const [start, term, title] of doors) {
      const got = renderPart(KouStory, { ...props, start }, (b) => click(b, ".koyomi-story-up", new RegExp(`^${term}`)), (b) =>
        JSON.stringify(["読みものへ", "暦の豆知識へ"].map((l) => b.querySelector(`.koyomi-door [aria-label="${l}"] button`)?.textContent ?? null)));
      expect(JSON.parse(got), term).toEqual([`空の読みもの　${term}${title}`, term === "春分" || term === "秋分" ? `暦の豆知識${EQUINOX_DAYS_TITLE}` : null]);
    }
  });
  it("七十二候の糸：糸の頭を押すとその糸がほどけ、その糸の候だけが明るく残る。候を押すとそのページへ", () => {
    const lit = (b: HTMLElement) => [...b.querySelectorAll(".koyomi-index-kou:not([data-dim])")].map((x) => x.querySelector(".koyomi-index-name b")?.textContent).join(",");
    const dim = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, '.koyomi-index-knot[aria-label="声と音の糸"]');
    }, (b) => JSON.stringify({ lit: lit(b), say: b.querySelector(".koyomi-index-lead")?.textContent }));
    expect(JSON.parse(dim)).toEqual({ lit: "雉始雊,黄鶯睍睆,蛙始鳴,寒蝉鳴,鶺鴒鳴,蟋蟀在戸", say: "声と音6 の候　小寒から寒露まで" });
    // もう一度押すと束に戻る（どの候も暗くならない）
    const back = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, '.koyomi-index-knot[aria-label="声と音の糸"]');
      click(b, '.koyomi-index-knot[aria-label="声と音の糸"]');
    }, (b) => String(b.querySelectorAll(".koyomi-index-kou[data-dim]").length));
    expect(back).toBe("0");
    const t = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, ".koyomi-index-kou", /虹始見/);
    }, (b) => b.querySelector(".koyomi-story-head h2")?.textContent ?? "");
    expect(t).toBe("虹始見");
  });
  it("七十二候の糸：行の左の糸の所を押すと、その候を通る糸がほどけ、ページは開かない。年をまたぐ糸は画面の順で言う", () => {
    const got = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, '.koyomi-index-kou[data-name="熊蟄穴"] .koyomi-index-hit');
    }, (b) => JSON.stringify({ say: b.querySelector(".koyomi-index-lead")?.textContent, page: b.querySelector(".koyomi-story-head h2")?.textContent ?? null }));
    expect(JSON.parse(got)).toEqual({ say: "獣と魚3 の候　大雪から冬至まで", page: null });
  });
  it("候と節気の行き来：候のページの終わりに、移した仕組みの話（節気）への入口。扉の話からは元の候へ戻れる", () => {
    const link = renderPart(KouStory, { ...props, start: "虹始見" }, null, (b) => b.querySelector(".koyomi-sekki-link")?.textContent ?? "");
    expect(link).toMatch(/^清明の話\s*虹は、太陽を背にして$/);
    const door = renderPart(KouStory, { ...props, start: "虹始見" }, (b) => click(b, ".koyomi-sekki-link button", /太陽を背に/), (b) => b.querySelector(".koyomi-door h2")?.textContent ?? "");
    expect(door).toBe("清明");
    const back = renderPart(KouStory, { ...props, start: "虹始見" }, (b) => {
      click(b, ".koyomi-sekki-link button", /太陽を背に/);
      click(b, ".koyomi-door-from", /虹始見/);
    }, (b) => b.querySelector(".koyomi-story-head h2")?.textContent ?? "");
    expect(back).toBe("虹始見");
    // 扉の「〇〇の候 ›」が一つ前にいた候を指すときは、戻るとして動く（戻る先を積み重ねない、12/22）
    expect(renderPart(KouStory, { ...props, start: "虹始見" }, (b) => {
      click(b, ".koyomi-sekki-link button", /太陽を背に/);
      click(b, ".koyomi-door-from", /虹始見/);
    }, (b) => String(backTo(b)))).toBe("null");
    // 光の一瞬のある扉は、仕組みの話を「続きを読む」に置く。候の入口から来たときは、選んだ話が初めから出ている
    const text = (b: HTMLElement) => b.querySelector(".koyomi-door")?.textContent ?? "";
    const quiet = renderPart(KouStory, { ...props, start: "雷乃発声" }, (b) => click(b, ".koyomi-story-up", /春分/), text);
    expect(quiet).toMatch(/道の先の、日[\s\S]*続きを読む/);
    expect(quiet).not.toMatch(/もぐりこむ寒冷前線/);
    expect(renderPart(KouStory, { ...props, start: "雷乃発声" }, (b) => click(b, ".koyomi-sekki-link button", /寒冷前線/), text)).toMatch(/もぐりこむ寒冷前線/);
    expect(renderPart(KouStory, { ...props, start: "雷乃収声" }, (b) => click(b, ".koyomi-sekki-link button", /雷/), text)).toMatch(/大雪[\s\S]*冬の日本海の雷/);
    // 節気へ移した話の無い候には、入口を出さない
    expect(renderPart(KouStory, { ...props, start: "蟋蟀在戸" }, null, (b) => String(b.querySelector(".koyomi-sekki-link")))).toBe("null");
  });
  it("戻る道：候・扉・糸のあいだを移るたび、左上に「‹ 戻る先」。戻ると、選んでいた糸もそのまま。最初のページと左右にめくった先には出ない", () => {
    expect(renderPart(KouStory, props, null, (b) => String(backTo(b)))).toBe("null");
    // 候のページの上の糸から開くと、その候の糸がほどけている
    const fromPage = renderPart(KouStory, { ...props, start: "蟋蟀在戸" }, (b) => click(b, ".koyomi-head .koyomi-bar"), (b) => JSON.stringify({ back: backTo(b), say: b.querySelector(".koyomi-index-lead")?.textContent }));
    expect(JSON.parse(fromPage)).toEqual({ back: "蟋蟀在戸", say: "声と音6 の候　小寒から寒露まで" });
    const trip = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, '.koyomi-index-kou[data-name="熊蟄穴"] .koyomi-index-hit');
      click(b, ".koyomi-index-kou", /虹始見/);
    }, (b) => JSON.stringify({ page: b.querySelector(".koyomi-story-head h2")?.textContent, back: backTo(b) }));
    expect(JSON.parse(trip)).toEqual({ page: "虹始見", back: "七十二候の糸" });
    const steps = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, '.koyomi-index-kou[data-name="熊蟄穴"] .koyomi-index-hit');
      click(b, ".koyomi-index-kou", /虹始見/);
      click(b, ".koyomi-back");
    }, (b) => JSON.stringify({ back: backTo(b), say: b.querySelector(".koyomi-index-lead")?.textContent }));
    expect(JSON.parse(steps)).toEqual({ back: "霜降", say: "獣と魚3 の候　大雪から冬至まで" });
    const home = renderPart(KouStory, props, (b) => {
      toIndex(b);
      click(b, ".koyomi-back");
      click(b, ".koyomi-back");
    }, (b) => JSON.stringify({ page: b.querySelector(".koyomi-story-head h2")?.textContent, back: backTo(b) }));
    expect(JSON.parse(home)).toEqual({ page: "霜始降", back: null });
    // 左右にめくって隣の候へ移るのは、同じ読みの続き（戻る先に積まない）
    expect(renderPart(KouStory, props, (b) => click(b, ".koyomi-story-next"), (b) => String(backTo(b)))).toBe("null");
  });
});
