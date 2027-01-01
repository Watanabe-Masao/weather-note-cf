// 画面を写す道具（shot.mjs）の部品：写せる画面の一覧、表示（テーマ）の名前、引数の読み方。使い方は docs/screen-shots.md。

/** 表示の名前。アプリの表示は端末の明暗ではなく、選んだテーマ（localStorage の THEME_KEY）で決まる。light・dark はその別名。 */
export const THEMES = { dark: "navy", light: "warm", navy: "navy", warm: "warm", mist: "mist" };
export const THEME_KEY = "weather-note-theme";
/** 開いたときの画面と日を決める、アプリの覚え書きの名前（src/App.tsx・src/state.ts）。変わったら test/shot-tool.test.ts が落ちる。 */
export const PAGE_KEY = "weather-note:page";
export const VIEW_KEY = "weather-note:view";
export const DAYS_KEY = "weather-note:view-days";

const top = (cls) => `.msheet.${cls}`;
/**
 * 写せる画面。page＝開くページ、steps＝開いてから押す物（順に。maybe は、あるときだけ押す：ログインしているときの「…」）、ready＝出たら写してよい物、
 * sheet＝上に開くシート（全体を写すとき、シートの中が全部見えるまで画面を縦に伸ばす。無ければページ全体）、
 * fixed＝縦に伸ばさない（下のシートの高さが画面の高さで決まる画面）、article＝記事が要る。
 */
export const SCREENS = {
  today: { name: "今日のページ", page: "today", ready: ".today-page .today-board .fact" },
  month: { name: "今月の概要", page: "today", steps: [[".today-lookback button", "月の概要"]], ready: ".month-review", sheet: true },
  year: { name: "今年の概要", page: "today", steps: [[".today-lookback button", "年の概要"]], ready: ".year-review", sheet: true },
  calendar: { name: "日を選ぶカレンダー", page: "single", steps: [[".date-button"]], ready: `${top("calendar")} .cal-max`, sheet: true },
  settings: { name: "設定", page: "today", steps: [[".head-menu .icon-btn", "", "maybe"], [".app-head button[aria-label='設定']"]], ready: top("settings"), sheet: true },
  compare: { name: "比べる", page: "compare", ready: ".sheet .sheet-body", fixed: true },
  lineup: { name: "並べる", page: "lineup", ready: ".lineup .strip-col.is-center .cell-date", fixed: true },
  day: { name: "単日（概要）", page: "single", ready: ".day-detail .fact" },
  issue: { name: "単日（発表と実績）", page: "single", steps: [[".day-detail .seg button", "発表と実績"]], ready: ".dd-issue" },
  stats: { name: "単日（統計）", page: "single", steps: [[".day-detail .seg button", "統計"]], ready: ".day-detail .seg button[aria-selected='true']:has-text('統計')" },
  lookback: { name: "きのうの振り返りの記事の面", page: "single", steps: [[".day-detail .dg-lead-btn"], [".day-text-sheet .dd-sum-line", "振り返り"]], ready: `${top("lb-sheet")} .lb-head`, sheet: true, article: true },
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (d) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
export const addDay = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const VALUED = ["--date", "--today", "--width", "--theme", "--articles", "--wire", "--at", "--out"];
const FLAGS = ["--view", "--folds", "--no-build", "--help"];

/** 引数を読む。読めなければ { why }（間違いを黙って既定に戻さない）。 */
export function readArgs(argv, env = {}) {
  const v = {}, flags = new Set(), screens = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUED.includes(a)) {
      const next = argv[++i];
      if (next === undefined || next.startsWith("--")) return { why: `${a} の値がありません` };
      v[a.slice(2)] = next;
    } else if (FLAGS.includes(a)) flags.add(a.slice(2));
    else if (a.startsWith("--")) return { why: `知らない指定です：${a}` };
    else screens.push(...a.split(",").filter(Boolean));
  }
  if (flags.has("help")) return { help: true };
  const list = [...new Set(screens.length ? screens : ["today"])];
  const bad = list.filter((s) => !Object.hasOwn(SCREENS, s));
  if (bad.length) return { why: `知らない画面です：${bad.join("・")}（${Object.keys(SCREENS).join("・")} から選ぶ）` };
  const widths = (v.width ?? "390").split(",").map(Number);
  if (widths.some((w) => !Number.isInteger(w) || w < 280 || w > 1600)) return { why: "幅（--width）は 280〜1600 の数で書いてください" };
  const names = (v.theme ?? "dark,light").split(",");
  const badTheme = names.filter((t) => !Object.hasOwn(THEMES, t));
  if (badTheme.length) return { why: `知らない表示です：${badTheme.join("・")}（${Object.keys(THEMES).join("・")} から選ぶ）` };
  for (const k of ["date", "today"]) if (v[k] && !isDay(v[k])) return { why: `--${k} は 2026-12-08 の形で書いてください` };
  if (v.articles && v.wire) return { why: "--articles と --wire は、どちらか1つにしてください" };
  if ((v.articles || v.wire) && !v.date) return { why: "記事を渡すときは、その日付（--date）も書いてください" };
  const real = !!env.WN_APP_URL;
  if (real && !/^https:\/\//.test(env.WN_APP_URL)) return { why: "WN_APP_URL は https:// から書いてください" };
  if (real && v.today) return { why: "本番の値で写すときは、今日（--today）を変えられません" };
  if (!real && list.some((s) => SCREENS[s].article) && !v.articles && !v.wire) return { why: "記事の面を写すには、--articles <記事の置き場の根> か --wire <画面の形の JSON> と、--date が要ります" };
  return { screens: list, widths, themes: [...new Set(names.map((t) => THEMES[t]))], date: v.date ?? null, today: v.today ?? null, articles: v.articles ?? null, wire: v.wire ?? null, at: v.at ?? null, out: v.out ?? null, view: flags.has("view") || !!v.at, folds: flags.has("folds"), build: !flags.has("no-build"), real };
}

/** 作りものの値で開くときの「今日」。記事は過ぎた日だけ出るので、日付があれば、その次の日より前にはしない。 */
export function madeUpToday({ today, date }) {
  if (today) return today;
  const base = "2026-11-10"; // 作りものの値の、もとの今日（e2e と同じ）
  return date && date >= base ? addDay(date, 1) : base;
}

export const fileOf = ({ screen, date, theme, width, view }) => `${[screen, date, theme, width, view ? "view" : null].filter(Boolean).join("-")}.png`;

/** 出力の文から、アプリの場所を消す（このリポジトリは公開。記録に残さない）。 */
export function hider(url) {
  const base = (url ?? "").replace(/\/+$/, "");
  const parts = base ? [base, base.replace(/^https:\/\//, "")] : [];
  return (s) => parts.reduce((t, p) => t.split(p).join("***"), String(s));
}
