// @vitest-environment jsdom
// 暦のページ（src/koyomi/KoyomiSheet.tsx・KoyomiRing.tsx、12/21）を描いて確かめる。決まりは docs/koyomi.md。
// 芯は知る楽しさ：上に今日の問いと一年の輪、奥（もっと知る）に物差し・ます・節気。暦の季節には「暦の上では」を付け、気温の数は出さない。
import { describe, expect, it, vi } from "vitest";
import { act, createElement, type ComponentType } from "react";
import { renderPart } from "../support/renderPart";

// 部品は .tsx なので、型の確かめ（tsc）が JSX を読まない試験の側からは後から読む（comparisons.test.ts と同じ）。
const KoyomiSheet = (await import(/* @vite-ignore */ `../../src/koyomi/${"KoyomiSheet"}.tsx`)).KoyomiSheet as never;
const SekkiAskPart = (await import(/* @vite-ignore */ `../../src/koyomi/${"SekkiAskPart"}.tsx`)).SekkiAskPart as ComponentType<{ term: string; today: string }>;
const { termsOfYear } = await import("../../src/koyomi/koyomiNow");
const { KoyomiPlace } = await import("../../src/koyomi/koyomiPlace");
const C = await import("../../src/reading/catalog");
// 読みものがある 8 つの節気の日と、その話の題・分
const READ_DAYS: [string, string, string, number][] = [
  ["2027-02-04", "立春", C.RISSHUN_TITLE, C.RISSHUN_MINUTES], ["2027-03-21", "春分", C.SHUNBUN_TITLE, C.SHUNBUN_MINUTES],
  ["2027-05-06", "立夏", C.RIKKA_TITLE, C.RIKKA_MINUTES], ["2027-06-21", "夏至", C.GESHI_TITLE, C.GESHI_MINUTES],
  ["2027-08-08", "立秋", C.RISSHU_TITLE, C.RISSHU_MINUTES], ["2027-09-23", "秋分", C.SHUBUN_TITLE, C.SHUBUN_MINUTES],
  ["2027-11-08", "立冬", C.RITTOU_TITLE, C.RITTOU_MINUTES], ["2026-12-22", "冬至", C.TOJI_TITLE, C.TOJI_MINUTES],
];
const noop = () => {};
const at = (today: string) => ({ today, station: "47893", placeName: "高知", onClose: noop });
const note = (body: HTMLElement) => body.querySelector(".float-note")?.textContent ?? "";

describe("暦のページ", () => {
  it("上は今日の問いと一年の輪：節気・七十二候・次の節気、昼の延び縮みは言葉で。気温の数は出さない", () => {
    const t = renderPart(KoyomiSheet, at("2026-12-21"));
    expect(t).toContain("今日の問い");
    expect(t).toMatch(/一年でいちばん早い夕暮れは、\s*冬至の日？/);
    expect(t).toMatch(/12\/21（月）\s*二十四節気\s*大雪\s*末候\s*鱖魚群\s*さけのうおむらがる\s*明日は冬至/);
    expect(t).toContain("昼の長さは、ほとんど変わらない");
    expect(t).toContain("太陽を動かして確かめる"); // 押す所はボタン 1 つ（見直し 1）
    expect(t.replace(/\s/g, "")).toMatch(/昼が延びる[\s\S]*昼が縮む/); // 光の帯の名前（見直し 4、1 字ずつ積む）
    expect(t).toMatch(/日の入り \d+:\d\d/);
    expect(t).not.toMatch(/℃/);
    expect(t).not.toContain("食い違");
  });
  it("問いを押すと答え（その地点の日の入りがいちばん早い日）。冬至のあとは朝の問い", () => {
    const t = renderPart(KoyomiSheet, at("2026-12-21"), (body) => (body.querySelector(".koyomi-ask-go") as HTMLElement).click());
    // 答えは一文ごとに行を送る（言葉の途中や 1 語だけの行で折らない。12/24 実機の立春の扉）
    expect(t).toMatch(/いいえ。\s*12\/5 ごろ、冬至より前です。/);
    expect(t).toMatch(/12\/5（土）\s*16 日前/); // 太陽がその日へ動く
    expect(t).toContain("今日へ戻す"); // 答えの横に戻す（見直し 2）
    expect(t).toMatch(/日の入り \d+:\d\d（今日は \d+:\d\d）/); // 根拠の時刻を 2 つ（見直し 3）
    // 冬至の節気の間（12/22〜1/4）は節気の問い
    expect(renderPart(KoyomiSheet, at("2026-12-22"))).toMatch(/冬至を迎えたのに、\s*朝はまだ遅くなる？/);
    expect(renderPart(KoyomiSheet, at("2027-01-04"))).toMatch(/冬至を迎えたのに、\s*朝はまだ遅くなる？/);
    expect(renderPart(KoyomiSheet, at("2026-03-10"))).toMatch(/昼が延びたり縮んだりする速さは、\s*一年じゅう同じ？/); // 啓蟄
    // 水と空気の問い：押しても太陽は動かず、答えと「答えを閉じる」だけ。日の出入りの数は出さない
    const well = renderPart(KoyomiSheet, at("2027-01-05"));
    expect(well).toMatch(/冬の井戸の水は、\s*夏より冷たい？\s*答えを見る/);
    const opened = renderPart(KoyomiSheet, at("2027-01-05"), (body) => (body.querySelector(".koyomi-ask-go") as HTMLElement).click());
    expect(opened).toMatch(/そうとは限りません。[\s\S]*答えを閉じる/);
    expect(opened).not.toMatch(/今日へ戻す|日後|日の出 \d/);
    // 小満：残る明るさの時刻は、押してから
    const dusk = (b?: (body: HTMLElement) => void) => renderPart(KoyomiSheet, at("2026-06-05"), b);
    expect(dusk()).not.toContain("明るさが残るのは");
    expect(dusk((body) => (body.querySelector(".koyomi-ask-go") as HTMLElement).click())).toMatch(/28 分ほど。[\s\S]*日の入り 19:13\s明るさが残るのは 19:42 ごろまで/); // その日（6/5）の時刻。節気の日（5/21）の 19:03 ではない
    // 大寒：朝と夕方の両方の時刻を並べる
    expect(renderPart(KoyomiSheet, at("2027-01-20"), (body) => (body.querySelector(".koyomi-ask-go") as HTMLElement).click())).toMatch(/日の出 \d+:\d\d（大寒の日は \d+:\d\d）\s*日の入り \d+:\d\d（大寒の日は \d+:\d\d）/);
  });
  it("輪の節気の弧は、どの節気の日も一周しない（節気の瞬間が午後の日は、太陽がまだ目盛りの手前）", () => {
    const d = (today: string) => renderPart(KoyomiSheet, at(today), undefined, (b) => b.querySelector(".koyomi-ring-now")?.getAttribute("d") ?? "");
    for (const t of termsOfYear(2027)!) expect(d(t.date), t.ja).not.toMatch(/ 0 1 1 /);
    expect(d("2027-01-05")).toBe("");
    expect(d("2027-01-08")).toMatch(/^M/);
  });
  it("節気ごとの問い：答えを言ってしまう数は、確かめるを押してから。立夏は 90 日の金の弧、夏至は北と南の町、秋分は春分の日の入りと並べる", () => {
    const go = (body: HTMLElement) => (body.querySelector(".koyomi-ask-go") as HTMLElement).click();
    const k0 = renderPart(KoyomiSheet, at("2026-05-10"));
    expect(k0).toMatch(/一年でいちばん昼の長い 90 日間は、\s*いつ始まる？/);
    expect(k0).not.toContain("昼の長い 90 日　");
    const k1 = renderPart(KoyomiSheet, at("2026-05-10"), go, (body) => `${body.querySelectorAll(".koyomi-ring-span").length} ${body.textContent}`);
    expect(k1).toMatch(/^1 /);
    expect(k1).toMatch(/昼の長い 90 日　5\/\d+〜8\/\d+/);
    const g0 = renderPart(KoyomiSheet, at("2026-06-25"));
    expect(g0).toMatch(/札幌と那覇の昼を比べる/);
    expect(g0).not.toMatch(/札幌 \d+時間/);
    expect(renderPart(KoyomiSheet, at("2026-06-25"), go)).toMatch(/札幌 15時間\d+分 那覇 13時間\d+分/);
    expect(renderPart(KoyomiSheet, at("2026-08-10"), go)).toMatch(/夏至から \d+ 分縮んだ（秋分までに \d+ 分）/);
    const f = renderPart(KoyomiSheet, at("2026-09-25"), go);
    expect(f).toMatch(/秋分のほうが 1[56] 分ほど早く沈みます/);
    expect(f).toMatch(/日の入り \d+:\d\d（秋分の日は \d+:\d\d）/);
    expect(renderPart(KoyomiSheet, at("2027-02-10"), go)).toMatch(/立春の日の昼 10時間\d+分/);
  });
  it("奥の段の見出しは問い、答えが先。季節の始まりの比べは 3〜4 週間、2 本の帯を斜めにつなぎ、始まる日は帯の端・日数は斜めの線の横（表と凡例は無い）", () => {
    const t = renderPart(KoyomiSheet, at("2026-12-21"));
    expect(t).toMatch(/もっと知る[\s\S]*暦の春と、気象の春。始まる日は同じ？\s*暦のほうが、3〜4 週間早く次の季節に入ります/);
    expect(t).toMatch(/25日\s*2\/4 立春\s*3\/1/);
    expect(t).not.toMatch(/早さ/); // 表は無くした（12/22 渡辺さん決定「試し C」）
    // 段の頭は「問い（小さく）→ 答え（大きく）→ 根拠」（見直し 9）。365 日のますはやめ、帯をなぞる（12/22 渡辺さん「A」）
    expect(t).not.toContain("この日は、暦と気象で何の季節？");
    expect(t).toMatch(/二十四節気は、何を刻む？\s*太陽の一年の通り道を、24 に分けた節目です/);
    expect(t).toMatch(/七十二候の糸\s*一年の 72 の候を、9 本の糸でたどる/);
  });
  it("読みものの行：本番でも、並びの 3 行だけ（冬至は 1 回だけ。押した先は test/data/reading-entries.test.ts）", async () => {
    vi.stubEnv("DEV", false);
    vi.resetModules();
    try {
      const Live = (await import(/* @vite-ignore */ `../../src/koyomi/${"KoyomiSheet"}.tsx`)).KoyomiSheet as never;
      const read = (body: HTMLElement) => [...body.querySelectorAll(".nw-read-kicker")].map((r) => r.textContent!.replaceAll("\u200b", "")).join("／");
      await vi.waitFor(() => expect(renderPart(Live, at("2026-12-22"), undefined, read)).toBe("いまの季節の話　冬至／季節の空／八つの話をつなぐページ"), { timeout: 15000 });
      const row = (d: string) => renderPart(Live, at(d), undefined, (body) => body.querySelector(".koyomi-sekki-row")?.textContent ?? "").replace(/[\s\u200b]/g, "");
      // 本番でも、8 つの節気の行に、その話の題と分が出る（想定する故障：表から 1 話が抜ける・題を取り違える）
      for (const [d, term, title, minutes] of READ_DAYS) expect(row(d), term).toMatch(new RegExp(`^二十四節気${term}.+${title}約${minutes}分の読みもの$`));
      expect(row("2027-01-20")).not.toContain("読みもの"); // 読みものが無い節気（大寒）
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
  it("帯の下にはいつも、なぞった日の 2 つの季節（はじめは今日）。2/10 なら一言・同じ粒の 2 つの季節・立春の意味・初春の読み違えの注意", () => {
    const day = (body: HTMLElement) => body.querySelector(".koyomi-band-day")?.textContent ?? "";
    expect(renderPart(KoyomiSheet, at("2026-12-21"), (b) => b, day)).toMatch(/^12\/21（月）\s*帯をなぞると、ほかの日が出ます\s*暦も気象の季節も冬。/);
    const t = renderPart(KoyomiSheet, at("2026-02-10"), (b) => b, day);
    expect(t).toContain("2/10（火）");
    expect(t).toContain("暦は春を迎え、気象の季節はまだ冬。");
    expect(t).toMatch(/暦の季節\s*春\s*暦の上では初春\s*2\/4 立春から/);
    expect(t).toMatch(/気象の季節\s*冬\s*2\/28まで/);
    expect(t).toContain("立春は暖かくなった日ではなく、太陽の一年の動きをもとに");
    expect(t).toContain("新年の「はつはる」とは別");
    // 矢印で 1 日、PageDown で 7 日進む（ここでは PageDown）（帯は今年の 1 本）
    const moved = renderPart(KoyomiSheet, at("2026-02-10"), (b) => {
      const svg = b.querySelector(".koyomi-band svg") as SVGElement;
      act(() => void svg.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", bubbles: true })));
    }, day);
    expect(moved).toContain("2/17（火）");
  });
  it("節気を押すと、その節気の扉が開く（見直し 12）。過ぎた節気は 70% の薄さ（css）", () => {
    const door = renderPart(KoyomiSheet, at("2026-12-21"), (body) => {
      const b = [...body.querySelectorAll(".koyomi-term-btn")].find((x) => x.querySelector("span")?.textContent === "小寒");
      (b as HTMLElement).click();
    }, (body) => body.querySelector(".koyomi-door")?.textContent ?? "");
    expect(door).toMatch(/二十四節気　1 番目\s*小寒/);
    expect(door.replaceAll("\u200b", "")).toMatch(/小寒の問い\s*冬の井戸の水は、夏より冷たい？/);
    const risshun = renderPart(KoyomiSheet, at("2026-12-21"), (body) => {
      const b = [...body.querySelectorAll(".koyomi-term-btn")].find((x) => x.querySelector("span")?.textContent === "立春");
      (b as HTMLElement).click();
    }, (body) => body.querySelector(".koyomi-door-ask")?.textContent ?? "");
    expect(risshun).toMatch(/立春の問い\s*立春とほぼ同じ長さの昼は、前にいつあった？\s*答えを見る/);
    const idx = renderPart(KoyomiSheet, at("2026-12-21"), (body) => (body.querySelector(".koyomi-to-threads") as HTMLElement).click(), (body) => body.querySelector(".koyomi-story-sheet")?.textContent ?? "");
    expect(idx).toContain("七十二候の糸");
  });
  it("最初の画面の節気の行：候の行の上。8 つの節目は大きく読みものの題も、ほかの 16 は扉の見出しだけ。押すとその節気の扉（1/2 渡辺さん「入口と問いを整える」）", () => {
    const rows = (body: HTMLElement) =>
      [...body.querySelectorAll(".koyomi-sekki-row, .koyomi-kou-row")].map((r) => `${r.classList.contains("is-main") ? "大" : ""}${r.textContent}`.replace(/[\s\u200b]/g, "")).join("／");
    const same = (body: HTMLElement) => body;
    expect(renderPart(KoyomiSheet, at("2026-12-22"), same, rows)).toMatch(/^大二十四節気冬至真昼の、奥の壁冬至の前から、夕暮れが遅くなり始めるのはなぜ？約7分の読みもの／冬至初候/);
    expect(renderPart(KoyomiSheet, at("2027-02-24"), same, rows)).toMatch(/^二十四節気雨水袖に落ちた、ひと粒／雨水次候/);
    // どの節気の日も行が出て、大きいのは 8 つだけ
    const main = termsOfYear(2027)!.filter((t) => {
      const r = renderPart(KoyomiSheet, at(t.date), same, rows);
      expect(r, t.ja).toContain(`二十四節気${t.ja}`);
      return r.startsWith("大");
    });
    expect(main.map((t) => t.ja)).toEqual(["立春", "春分", "立夏", "夏至", "立秋", "秋分", "立冬", "冬至"]);
    const door = renderPart(KoyomiSheet, at("2027-02-24"), (body) => (body.querySelector(".koyomi-sekki-row") as HTMLElement).click(), (body) => body.querySelector(".koyomi-door")?.textContent ?? "");
    expect(door).toMatch(/二十四節気　4 番目\s*雨水/);
  });
  it("候の話：話のある候（12/22 乃東生）は輪の下の行から読みもののページが開く（題・挿絵・一行目・段・暦の小さな話・次の候）。前の節気の候（12/21 鱖魚群）も挿絵つきで話が出る", () => {
    const story = (body: HTMLElement) => body.querySelector(".koyomi-story")?.textContent ?? "";
    const row = (body: HTMLElement) => body.querySelector(".koyomi-kou-row") as HTMLElement | null;
    expect(renderPart(KoyomiSheet, at("2026-12-22"), (body) => body, (body) => row(body)?.textContent ?? "")).toMatch(/冬至 初候\s*12\/22〜\s*乃東生\s*なつかれくさしょうず/);
    const t = renderPart(KoyomiSheet, at("2026-12-22"), (body) => row(body)?.click(), story);
    expect(t).toMatch(/^冬至の1つめの候\s*乃東生\s*なつかれくさしょうず\s*12\/22\s*今日\s*12\/26\s*昼がいちばん短いころ、芽吹く草\s*夏枯草（うつぼぐさ）という小さな草が、芽を出すころ。/);
    // 節は小見出しのあとに本文。文化・歴史のあとに暦の小さな話（由来の囲み）
    // 夏に枯れて見える話は 37 乃東枯で気づかせる（12/22 第 6 回レビュー）ので、冬至のページでは先に明かさない
    expect(t).toMatch(/矢を入れる道具の名前\s*「うつぼ」は、/);
    // 本文では明かさない。下の糸の枠は一年をひと回りするので、端から巡った先（半夏生・夏至）の名前だけは出る（12/22）
    expect(t.split("芽と草の糸")[0]).not.toMatch(/夏至/);
    expect(t).toMatch(/生薬にもされてきました。[\s\S]*暦の小さな話\s*もともと中国の暦では、ここはミミズの候（蚯蚓結）でした。[\s\S]*芽と草の糸[\s\S]*半夏生\s*夏至\s*乃東生\s*冬至\s*芹乃栄\s*小寒/);
    // ページの終わり：暦の小さな話 → 糸の枠 → 次の候 → 挿絵の名前。資料と注記は「資料 N 件と注記」にたたむ（12/22 UI 担当の見本）
    expect(t).toMatch(/次の候　12\/27から\s*麋角解\s*冬至 次候　さわしかのつのおつる\s*挿絵：ChatGPT（AI 生成）\s*資料 4 件と注記\s*暮らし歳時記[\s\S]*はじめの景色は、候の名前の意味をもとに描いたものです。$/);
    // この候の日々：5 日の点、今日（12/22）は 1 日目。12/24 に開くと 3 日目
    const days = (d: string) => renderPart(KoyomiSheet, at(d), (body) => row(body)?.click(), (body) => {
      const p = body.querySelector(".koyomi-story-days");
      return `${p?.getAttribute("aria-label")} ${[...(p?.querySelectorAll("i") ?? [])].map((i) => i.dataset.when).join(",")}`;
    });
    expect(days("2026-12-22")).toBe("この候の1日目（5日のうち） today,ahead,ahead,ahead,ahead");
    expect(days("2026-12-24")).toBe("この候の3日目（5日のうち） past,past,today,ahead,ahead");
    expect(t).not.toMatch(/情景|発見/); // 段の名前は作る側の印
    expect(t).not.toMatch(/℃/);
    // 次の候を押すとめくれる（題が替わり、最後の話には次の札が無い）
    const t2 = renderPart(KoyomiSheet, at("2026-12-22"), (body) => row(body)?.click(), (body) => {
      const next = () => act(() => (body.querySelector(".koyomi-story-next") as HTMLElement).click());
      next();
      next();
      return story(body);
    });
    expect(t2).toMatch(/^冬至の3つめの候\s*雪下出麦/);
    expect(t2).toContain("麦踏み");
    expect(t2).toMatch(/次の候　1\/5から\s*芹乃栄\s*小寒 初候　せりすなわちさかう\s*挿絵：/); // 一年は巡る：冬至の終わりの次は小寒の初め
    // 前の節気の候（12/21 鱖魚群）も行と話が出る。12/22 で 72 候すべてに挿絵が入った（行の丸とページの絵）
    const t3 = renderPart(KoyomiSheet, at("2026-12-21"), (body) => row(body)?.click(), (body) => `${body.querySelector(".koyomi-kou-row-art") ? "丸" : ""}|${body.querySelector(".koyomi-story-art") ? "絵" : ""}|${story(body)}`);
    expect(t3).toMatch(/^丸\|絵\|大雪の3つめの候\s*鱖魚群\s*さけのうおむらがる\s*12\/17\s*今日\s*12\/21\s*北の川を上る、鮭の群れ\s*鮭が群がって、川を上るころ。/);
  });
  it("節気の扉の中でも、その節気の問いと答えが見られる（12/23 渡辺さん）。答えは次の回の、この地点の日", () => {
    const at2 = (term: string, today: string) => ({ term, today });
    const Door = ({ term, today }: { term: string; today: string }) =>
      createElement(KoyomiPlace.Provider, { value: { station: "47893", placeName: "高知" } }, createElement(SekkiAskPart, { term, today }));
    const go = (body: HTMLElement) => (body.querySelector(".koyomi-door-ask .koyomi-ask-go") as HTMLElement).click();
    // 12/21（大雪）から見た立春は 2027/2/4 の回。前の秋でいちばん近い日は立冬のころ
    expect(renderPart(Door, at2("立春", "2026-12-21"), go)).toMatch(/1[01]\/\d+、立冬のころです。[\s\S]*高知で数えています。\s*立春のあいだは、暦のトップの輪で確かめられます。/);
    // 一文ごとに塊にする：答え 2 文・注 2 文（言葉の途中で割れない。12/24 実機で「確かめら／れます」と割れていた）
    const spans = renderPart(Door, at2("立春", "2026-12-21"), go, (b) =>
      [...b.querySelectorAll(".koyomi-door-ask .koyomi-ask-a > span, .koyomi-door-ask .koyomi-ask-a small > span")].map((e) => e.textContent?.replaceAll("\u200B", "")).join("|"),
    );
    expect(spans).toMatch(/^1[01]\/\d+、立冬のころです。\|同じくらいの昼を、今度は春へ向かって通ります。\|高知で数えています。\|立春のあいだは、暦のトップの輪で確かめられます。$/);
    // いま続いている節気は、その回。輪で確かめられると言う
    expect(renderPart(Door, at2("冬至", "2026-12-23"), go)).toMatch(/日の出がいちばん遅くなるのは 1\/\d+ ごろ[\s\S]*暦のトップの輪で、太陽を動かして確かめられます。/);
    // 夏至は札幌と那覇の話なので、地点の断りは付けない
    const g = renderPart(Door, at2("夏至", "2026-12-23"), go);
    expect(g).toContain("札幌です。");
    expect(g).not.toContain("高知で数えています");
    // 水と空気の問いは、扉の上の話へつなぐ（地点も輪も言わない）
    const s = renderPart(Door, at2("小寒", "2026-12-23"), go);
    expect(s).toMatch(/そうとは限りません。[\s\S]*くわしい話は、上の話の続きにあります。/);
    expect(s).not.toMatch(/高知|輪/);
  });
});
