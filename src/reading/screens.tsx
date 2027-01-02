// 冬至のほかの読みもの（2027-01-03 に公開）と、その入口。開いたときだけ読む。最初の画面からは読まない（ここを最初に読む JS から読むと、上限を 4kB 超える。scripts/bundle-budget.mjs）。
// 記事ごとに一年ぶんの計算を持つので、手が空いたときの先読み（preloadSheets）にも入れない：ここは暦や読みものを読んだあとに初めて読まれ、先読みの一覧が配り終わったあとで登録される。
import { suspended } from "../ui/lazyScreens";

// 次の話を下書きで足すときは、import.meta.env.DEV ? … : null の字にする（別のファイルの定数だと build が記事の塊を作る。src/reading/catalog.ts の頭）。
export const RisshunSheet = suspended("空の読みもの", () => import("./RisshunSheet").then((m) => m.RisshunSheet));
export const ShunbunSheet = suspended("空の読みもの", () => import("./ShunbunSheet").then((m) => m.ShunbunSheet));
export const RikkaSheet = suspended("空の読みもの", () => import("./RikkaSheet").then((m) => m.RikkaSheet));
export const GeshiSheet = suspended("空の読みもの", () => import("./GeshiSheet").then((m) => m.GeshiSheet));
export const RisshuSheet = suspended("空の読みもの", () => import("./RisshuSheet").then((m) => m.RisshuSheet));
export const ShubunSheet = suspended("空の読みもの", () => import("./ShubunSheet").then((m) => m.ShubunSheet));
export const RittouSheet = suspended("空の読みもの", () => import("./RittouSheet").then((m) => m.RittouSheet));
export const SoraSheet = suspended("空の読みもの", () => import("./SoraSheet").then((m) => m.SoraSheet));
export const MonosashiSheet = suspended("空の読みもの", () => import("./MonosashiSheet").then((m) => m.MonosashiSheet));
/** 暦の豆知識「春分の日と秋分の日は、どう決まる？」。 */
export const EquinoxDaysSheet = suspended("暦の豆知識", () => import("./EquinoxDaysSheet").then((m) => m.EquinoxDaysSheet));
// 読みものへの入口：暦の「もっと知る」の並びと、話の終わりから共通ページへの 1 行。
export const ReadingShelf = suspended("空の読みもの", () => import("../koyomi/ReadingShelf").then((m) => m.ReadingShelf), true);
export const MonosashiGo = suspended("空の読みもの", () => import("./ReadingGo").then((m) => m.MonosashiGo), true);
