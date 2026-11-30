// 開いたときにだけ描く大きい画面は、開くときに読む（#569 の保留、調査 R9・11/30）。最初の読み込み（1つの塊で約 1.5MB）を減らす。
// 1回目：満月の物語・設定・管理者の画面・β の根拠の画面（合わせて約 344kB、gzip 約 101kB）。
// Service Worker が assets を先に入れるので、2回目からは端末から読む。読んでいる間は何も出さない（シートの開く動きの間に終わる）。
import { lazy } from "react";

export const MoonStory = lazy(() => import("./MoonStory").then((m) => ({ default: m.MoonStory })));
export const Settings = lazy(() => import("./Settings").then((m) => ({ default: m.Settings })));
export const AdminPage = lazy(() => import("../account/AdminPage").then((m) => ({ default: m.AdminPage })));
export const BasisSheet = lazy(() => import("../beta/BasisSheet").then((m) => ({ default: m.BasisSheet })));
