// 端末で動いているアプリの版（段階4 工程2、12/4 渡辺さん「端末で最新のバージョンが保証される仕組み」の ③）。
// 版は、ビルドした本体のファイル名の印（/assets/index-<印>.js。中身が変われば印も変わる）。新しい版を探した時刻と、届いて
// 待っているか（pwa.ts が書く）と一緒に、設定の保存データと管理者ページの点検に出す。どの版のデータ・記録かを確かめるため。

import { jstStamp } from "./design/format";

/** ビルドした本体のファイル名から版の印を取る。ビルドしていない（開発のサーバー）なら「開発版」。 */
export function buildTag(url: string): string {
  return url.match(/\/assets\/index-([A-Za-z0-9_-]+)\.js(?:$|\?)/)?.[1] ?? "開発版";
}

/** この端末で動いている版。 */
export const APP_BUILD = buildTag(import.meta.url);

/** 新しい版を探した時刻（ms）と、届いて待っているか。pwa.ts だけが書く。 */
export const pwaState: { lastCheck: number | null; pending: boolean } = { lastCheck: null, pending: false };

/** 見せる 1 行。 */
export function versionLine(s: { tag: string; lastCheck: number | null; pending: boolean }): string {
  if (s.pending) return `${s.tag}（新しい版が届いています。アプリを裏に回すと切り替わります）`;
  if (s.lastCheck == null) return `${s.tag}（新しい版はまだ探していません）`;
  return `${s.tag}（新しい版を探した ${jstStamp(s.lastCheck)}）`;
}

/** 今の 1 行。 */
export const currentVersionLine = () => versionLine({ tag: APP_BUILD, ...pwaState });
