#!/usr/bin/env node
// 画面を写して確かめる道具（2026-12-26 渡辺さん）。手元でビルドしたアプリを開き、決めた画面を、幅と表示（明るい・暗い）ごとに PNG に撮る。
//
//   npm run shot -- [画面 ...] [--date 日付] [--width 390,320] [--theme dark,light] [--articles 記事の置き場] …
//
// くわしくは docs/screen-shots.md。値は、ふだんは作りもの（e2e と同じ e2e/made_up.py）。環境変数 WN_APP_URL を渡すと本番の値を読む
// （読むだけ。書き込みは送らない）。アプリの場所は、出力にも写しにも出さない。
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { wireFromRoot } from "./lookback-files.mjs";
import { DAYS_KEY, fileOf, hider, madeUpToday, PAGE_KEY, readArgs, SCREENS, THEME_KEY, VIEW_KEY } from "./shot-lib.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const DIST = join(ROOT, "dist", "client");
const HEIGHT = 844;
const MAX_HEIGHT = 8000; // これより縦に長い絵は、ブラウザが 1 枚に描けない
const AT_ONCE = 3; // 並べて写す数
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const HELP = `使い方：npm run shot -- [画面 ...] [指定]
画面：${Object.entries(SCREENS).map(([k, s]) => `${k}（${s.name}）`).join("、")}。書かなければ today
  --date 2026-12-08    見る日（単日・比べる・並べる・記事）
  --width 390,320      幅（書かなければ 390）
  --theme dark,light   表示（書かなければ両方。navy・warm・mist とも書ける）
  --articles <根>      記事の置き場の根。その日の記事と材料から作って写す
  --wire <ファイル>    画面の形にした記事の JSON（lookback-publish.mjs --out で作った物）
  --view               最初に見える分だけ（書かなければ、下まで全部を 1 枚に）
  --at "これからへ"    その文字の所まで動かして、見える分だけ
  --folds              畳んだ所を開いて写す
  --today 2026-12-09   今日とみなす日（作りものの値のとき）
  --out <所>           置く所（書かなければ一時の置き場）
  --no-build           ビルドし直さない`;

const opt = readArgs(process.argv.slice(2), process.env);
const hide = hider(process.env.WN_APP_URL);
const stop = (why) => {
  console.error(hide(why));
  process.exit(2);
};
if (opt.help) {
  console.log(HELP);
  process.exit(0);
}
if (opt.why) stop(`${opt.why}\n\n${HELP}`);

function loadPlaywright() {
  try {
    return createRequire(import.meta.url)("playwright");
  } catch {
    return stop("Playwright（Node）がありません。クラウドの作業場には入っています。手元では npm install -g playwright のあと、NODE_PATH=$(npm root -g) を付けて動かしてください。");
  }
}

/** 渡された記事を、画面に出す形で返す。 */
function articleOf() {
  if (opt.wire) {
    try {
      return JSON.parse(readFileSync(opt.wire, "utf8"));
    } catch (e) {
      return stop(`--wire のファイルが読めません：${e.message}`);
    }
  }
  if (!opt.articles) return null;
  const r = wireFromRoot(opt.articles, opt.date);
  return r.ok ? r.wire : stop(`${opt.date} の記事を画面の形に変えられません：${r.why}`);
}

/** 作りものの API を立てて、番号を返す。 */
const startMadeUp = (today) =>
  new Promise((ok) => {
    const py = spawn("python3", [join(ROOT, "e2e", "made_up_server.py")], { env: { ...process.env, WN_TODAY: today, PYTHONDONTWRITEBYTECODE: "1" }, stdio: ["pipe", "pipe", "inherit"] });
    py.on("error", (e) => stop(`作りものの API を立てられません（python3 が要ります）：${e.message}`));
    py.on("exit", (code) => code && stop("作りものの API が止まりました"));
    py.stdout.once("data", (d) => ok({ base: `http://127.0.0.1:${Number(String(d))}`, close: () => py.stdin.end() }));
  });

/** 手元のサーバー：ビルドしたアプリと、/api/ の中継。記事を渡したら、その日の /api/lookback だけ差し替える。 */
const startApp = (apiBase, article) =>
  new Promise((ok) => {
    const send = (res, status, type, body) => {
      res.writeHead(status, { "content-type": type });
      res.end(body);
    };
    const server = createServer(async (req, res) => {
      const u = new URL(req.url, "http://127.0.0.1");
      if (u.pathname.startsWith("/api/")) {
        if (req.method !== "GET") return send(res, 503, "application/json", '{"error":"写す道具は書き込みを送らない"}');
        if (u.pathname === "/api/lookback" && (article || !opt.real)) {
          const hit = article && u.searchParams.get("date") === opt.date;
          return send(res, 200, "application/json", JSON.stringify({ article: hit ? article : null }));
        }
        try {
          const r = await fetch(apiBase + u.pathname + u.search, { signal: AbortSignal.timeout(60_000) });
          return send(res, r.status, r.headers.get("content-type") ?? "application/json", Buffer.from(await r.arrayBuffer()));
        } catch {
          return send(res, 502, "application/json", '{"error":"取れない"}');
        }
      }
      const file = resolve(DIST, `.${decodeURIComponent(u.pathname)}`);
      const found = file.startsWith(DIST + sep) && extname(file) && existsSync(file);
      if (!found && extname(file)) return send(res, 404, "text/plain", "none");
      const path = found ? file : join(DIST, "index.html");
      send(res, 200, TYPES[extname(path)] ?? "application/octet-stream", readFileSync(path));
    });
    server.listen(0, "127.0.0.1", () => ok({ base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
  });

const PIXEL = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");

/** 1 枚写す。気になること（注意）の一覧を返す。写せなければ投げる。 */
async function shoot(browser, app, { screen, theme, width, today, out }) {
  const s = SCREENS[screen];
  const date = s.page === "today" ? today : (opt.date ?? today);
  const notes = [];
  // colorScheme は「端末に合わせる」の人と、見出しなど端末の明暗を読む所のため。アプリの色を決めるのは THEME_KEY。
  const ctx = await browser.newContext({ viewport: { width, height: HEIGHT }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "ja-JP", timezoneId: "Asia/Tokyo", serviceWorkers: "block", colorScheme: theme === "navy" ? "dark" : "light" });
  try {
    if (!opt.real)
      await ctx.addInitScript((t) => {
        const Real = Date, off = Date.parse(`${t}T03:00:00Z`) - Real.now();
        globalThis.Date = class extends Real {
          constructor(...a) {
            super(...(a.length ? a : [Real.now() + off]));
          }
          static now() {
            return Real.now() + off;
          }
        };
      }, today);
    for (const f of ["calm.js", "overlaps.js", "spill.js", "hidden.js", "tall.js"]) await ctx.addInitScript({ path: join(ROOT, "e2e", f) });
    await ctx.addInitScript(
      ({ keys, theme, page, today, date, before }) => {
        localStorage.setItem(keys.THEME_KEY, theme);
        localStorage.setItem(keys.VIEW_KEY, JSON.stringify({ single: page === "single", ...(page === "lineup" && { lineup: { on: true, mode: "sameDate" } }) }));
        sessionStorage.setItem(keys.PAGE_KEY, page === "today" ? "today" : "board");
        sessionStorage.setItem(keys.DAYS_KEY, JSON.stringify({ today, target: date, compare: before }));
      },
      { keys: { THEME_KEY, VIEW_KEY, PAGE_KEY, DAYS_KEY }, theme, page: s.page, today, date, before: `${Number(date.slice(0, 4)) - 1}${date.slice(4).replace("-02-29", "-02-28")}` },
    );
    // 外の絵（天気図など）：作りもののときは 1 点の絵で代える。本番のときは、こちらで取って渡す。
    await ctx.route((u) => u.hostname !== "127.0.0.1", async (route) => {
      if (!opt.real) return /\.png$/.test(new URL(route.request().url()).pathname) ? route.fulfill({ contentType: "image/png", body: PIXEL }) : route.abort();
      try {
        const r = await fetch(route.request().url(), { signal: AbortSignal.timeout(30_000) });
        return route.fulfill({ status: r.status, contentType: r.headers.get("content-type") ?? undefined, body: Buffer.from(await r.arrayBuffer()) });
      } catch {
        return route.abort();
      }
    });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => notes.push(`画面のエラー：${e.message}`));
    page.on("response", (r) => {
      if (r.status() >= 500 && r.request().method() === "GET") notes.push(`値が取れていません：${new URL(r.url()).pathname}`);
    });
    const calm = () => page.evaluate(() => window.__calm(15_000, 400));
    await page.goto(app.base);
    await page.waitForSelector(".app-head");
    await calm();
    for (const [sel, text, maybe] of s.steps ?? []) {
      const at = page.locator(sel, text ? { hasText: text } : {}).first();
      if (maybe && !(await at.count())) continue;
      await at.click({ timeout: 15_000 }).catch(() => {
        throw new Error(`押す物が見つかりません：${text ?? sel}${s.article ? "（その日の記事が無いか、画面が受け取らない形です）" : ""}`);
      });
      await calm();
    }
    await page.waitForSelector(s.ready, { timeout: 15_000 }).catch(() => {
      throw new Error(`画面が出ません：${s.ready}`);
    });
    if (opt.folds) await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await calm();

    // 頼んだとおりの画面かを、写す前に確かめる（表示が効いていない写しを、気づかずに使わない）。
    const now = await page.evaluate((k) => ({ theme: document.documentElement.dataset.theme, target: JSON.parse(sessionStorage.getItem(k) ?? "{}").target }), DAYS_KEY);
    if (now.theme !== theme) throw new Error(`表示が ${theme} になっていません（今は ${now.theme}）`);
    if (now.target !== date) throw new Error(`見ている日が ${date} になっていません（今は ${now.target}）`);

    if (opt.at) {
      const found = await page.evaluate(({ at, sheet }) => {
        const root = (sheet && [...document.querySelectorAll(".msheet")].pop()) || document.body;
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        const flat = (e) => (e.textContent ?? "").replace(/[\u200b\u2060\s]/g, "");
        let hit = null;
        while (walk.nextNode()) if (flat(walk.currentNode).includes(at) && walk.currentNode.getClientRects().length) if (!hit || hit.contains(walk.currentNode)) hit = walk.currentNode;
        if (hit) hit.style.scrollMarginTop = "72px"; // シートの上の端のぼかしに隠れないように
        hit?.scrollIntoView({ block: "start" });
        return !!hit;
      }, { at: opt.at.replace(/\s/g, ""), sheet: s.sheet });
      if (!found) throw new Error(`「${opt.at}」が画面にありません`);
      await calm();
    } else if (!opt.view && !s.fixed) {
      // 中が動く入れ物が全部見えるまで、画面を縦に伸ばす（伸ばすと並びが変わることがあるので、何度か測る）。
      // シートは高さの上限が決まっている物があるので、中身の高さまで伸びるようにしてから、上の端が画面に入るまで伸ばす。
      if (s.sheet) await page.addStyleTag({ content: ".msheet { height: auto !important; max-height: none !important; }" });
      const hidden = () =>
        page.evaluate((sheet) => {
          const top = sheet && [...document.querySelectorAll(".msheet")].pop();
          if (!top) return Math.ceil(document.documentElement.scrollHeight - innerHeight);
          const body = top.querySelector(".msheet-body");
          return Math.max(0, Math.ceil((body ? body.scrollHeight - body.clientHeight : 0) + 24 - top.getBoundingClientRect().top));
        }, s.sheet);
      await calm();
      let height = HEIGHT;
      let more = await hidden();
      for (let i = 0; i < 6 && more > 1 && height < MAX_HEIGHT; i++) {
        height = Math.min(MAX_HEIGHT, height + more);
        await page.setViewportSize({ width, height });
        await calm();
        more = await hidden();
      }
      if (more > 1) notes.push(`全部は入っていません（あと ${more}px）。--at で続きを写してください`);
    }
    await page.evaluate(() => document.fonts.ready);
    const seen = await page.evaluate(() => {
      const text = document.body.innerText.replace(/[\u200b\u2060]/g, "");
      return { over: document.documentElement.scrollWidth - innerWidth, waiting: /読み込み中|読み込んでいます/.test(text), failed: /読み込めませんでした|取得できませんでした/.test(text) };
    });
    // 目で見落としやすい崩れ（2026-12-27、記事の面）：図の中の字の重なりと、札の右へのはみ出し。画面の試験 e2e と同じ見方。
    for (const w of await page.evaluate(() => window.__overlaps())) notes.push(`図の字が重なっています：${w}`);
    for (const w of await page.evaluate(() => window.__spills())) notes.push(`札の右へはみ出しています：${w}`);
    for (const w of await page.evaluate(() => window.__cuts())) notes.push(`図の端で字が切れています：${w}`);
    for (const w of await page.evaluate(() => window.__hidden())) notes.push(`記事の図に、見えない物があります：${w}`);
    // 札の高さの上限（決まりは幅 390 で測る）
    if (width === 390) for (const w of await page.evaluate(() => window.__tall())) notes.push(`札が1画面に収まりません：${w}`);
    if (seen.over > 1) notes.push(`横に ${seen.over}px はみ出しています`);
    if (seen.waiting) notes.push("「読み込み中」が残っています");
    if (seen.failed) notes.push("「読み込めませんでした」などの文が出ています");
    const file = join(out, fileOf({ screen, date, theme, width, view: opt.view || s.fixed }));
    await page.screenshot({ path: file, animations: "disabled" });
    return { file, notes };
  } finally {
    await ctx.close();
  }
}

const { chromium } = loadPlaywright();
const article = articleOf();
if (opt.build) {
  const r = spawnSync("npx", ["vite", "build"], { cwd: ROOT, encoding: "utf8" });
  if (r.status !== 0) stop(`ビルドできません\n${r.stdout}\n${r.stderr}`);
} else if (!existsSync(join(DIST, "index.html"))) stop("ビルドした物がありません（--no-build を外してください）");

const out = resolve(opt.out ?? join(tmpdir(), "wn-shot"));
mkdirSync(out, { recursive: true });
const today = opt.real ? new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) : madeUpToday(opt);
const api = opt.real ? { base: process.env.WN_APP_URL.replace(/\/+$/, ""), close: () => {} } : await startMadeUp(today);
const app = await startApp(api.base, article);
const browser = await chromium.launch(process.env.WN_CHROME ? { executablePath: process.env.WN_CHROME } : {});
console.log(`値：${opt.real ? "本番（読むだけ）" : `作りもの（今日＝${today}）`}`);
let failed = 0;
const jobs = opt.screens.flatMap((screen) => opt.widths.flatMap((width) => opt.themes.map((theme) => ({ screen, width, theme }))));
/** 1 枚分を写して、出す行を返す（並べて写すので、行はまとめて、頼んだ順に出す）。 */
async function lines(job) {
  const what = `${SCREENS[job.screen].name}・${job.theme}・幅${job.width}`;
  try {
    const { file, notes } = await shoot(browser, app, { ...job, today, out });
    return [`写した  ${what}  ${file}`, ...[...new Set(notes)].map((n) => `  注意：${n}`)];
  } catch (e) {
    failed++;
    return [`写せない  ${what}：${String(e.message).split("\n")[0]}`];
  }
}
for (let i = 0; i < jobs.length; i += AT_ONCE) for (const l of (await Promise.all(jobs.slice(i, i + AT_ONCE).map(lines))).flat()) console.log(hide(l));
await browser.close();
app.close();
api.close();
process.exit(failed ? 1 : 0);
