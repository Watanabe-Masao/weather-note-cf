// イベントの日の見出しの絵の台帳（2026-11-20 渡辺さん、docs/event-banner.md）：空のイベントの種類ごとに、配る絵
// （public/event/<種類>-<テーマ>.webp）の版・文字の入れ方・止めるかどうか。いつ出すかは shared/skyEvents.ts の計算。
// 絵を足す・差し替える・止めるのは、ここと public/event/ だけ（手順は docs/event-banner.md の E-01〜E-03。
// 月の場所がふつうと違う絵は、光の場所も src/styles/02-header.css と 03-event-story.css で教える）。
// 絵の無い種類・止めた種類・読めなかったときは、手描きの帯（src/design/eventLogo.ts）で出す。
import type { BrandTheme } from "./brand";
import type { SkyEvent, SkyEventKind } from "../../shared/skyEvents";

/** 絵の種類（ファイル名の英字）。満月は呼び名ごと、日食・月食は食の種類ごと。 */
export type EventArtKey =
  | "wolf"
  | "snow"
  | "worm"
  | "pink"
  | "flower"
  | "strawberry"
  | "buck"
  | "sturgeon"
  | "corn"
  | "harvest"
  | "hunter"
  | "beaver"
  | "cold"
  | "blue"
  | Exclude<SkyEventKind, "full">;

export interface EventArt {
  /** 版。絵を差し替えたら1つ上げる（URL に付くので、古い絵が端末に残らない）。 */
  rev: number;
  /**
   * 文字の入れ方。baked：絵に「Weather Note」が描いてある（11/20 の見本から切り抜いた仮の絵）。overlay：文字の無い絵に、
   * アプリの文字を右に重ねる（決まった形、docs/event-banner.md 3章）。
   */
  text: "baked" | "overlay";
  /** まちがいなどで止める（E-02）。止めると手描きの帯。 */
  off?: boolean;
  /**
   * 説明（EventSheet）の上に出す、文字の無い四角い絵の版（11/20 渡辺さん「ロゴ入りをそのまま使うのは下品」、
   * public/event/<種類>-icon.webp、テーマによらず1枚）。無ければ帯の絵の左（天体と主役）を四角く切り出して使う。
   */
  icon?: number;
}

/** 満月の呼び名 → 絵の種類（shared/fullMoonNames.ts の呼び名と一対一、test/data/event-assets.test.ts）。 */
export const FULL_MOON_ART: Record<string, EventArtKey> = {
  ウルフムーン: "wolf",
  スノームーン: "snow",
  ワームムーン: "worm",
  ピンクムーン: "pink",
  フラワームーン: "flower",
  ストロベリームーン: "strawberry",
  バックムーン: "buck",
  スタージョンムーン: "sturgeon",
  コーンムーン: "corn",
  ハーベストムーン: "harvest",
  ハンターズムーン: "hunter",
  ビーバームーン: "beaver",
  コールドムーン: "cold",
};

/**
 * 台帳。null は絵がまだ無い（手描きの帯で出る）。11/20：満月の多くは渡辺さんの見本から切り抜いた文字入りの仮の絵（baked。ウルフとスノーは文字なしの絵に替えた）、
 * コーンムーンと日食・月食はコードで描いた文字なしの絵（scripts/event-art-drawn.ts、overlay）。渡辺さんの絵が届いたら差し替える。
 */
export const EVENT_ART: Record<EventArtKey, EventArt | null> = {
  wolf: { rev: 2, text: "overlay", icon: 2 },
  snow: { rev: 2, text: "overlay", icon: 2 },
  worm: { rev: 1, text: "baked", icon: 1 },
  pink: { rev: 1, text: "baked", icon: 1 },
  flower: { rev: 1, text: "baked", icon: 1 },
  strawberry: { rev: 1, text: "baked", icon: 1 },
  buck: { rev: 1, text: "baked", icon: 1 },
  sturgeon: { rev: 1, text: "baked", icon: 1 },
  corn: { rev: 1, text: "overlay" },
  harvest: { rev: 1, text: "baked", icon: 1 },
  hunter: { rev: 1, text: "baked", icon: 1 },
  beaver: { rev: 1, text: "baked", icon: 1 },
  cold: { rev: 1, text: "baked", icon: 1 },
  blue: { rev: 1, text: "baked", icon: 1 },
  "lunar-total": { rev: 1, text: "overlay" },
  "lunar-partial": { rev: 1, text: "overlay" },
  "lunar-penumbral": { rev: 1, text: "overlay" },
  "solar-total": { rev: 1, text: "overlay" },
  "solar-annular": { rev: 1, text: "overlay" },
  "solar-partial": { rev: 1, text: "overlay" },
};

/** 説明の上の四角い絵の大きさ（画面の2倍より少し大きく）と重さの上限。 */
export const EVENT_ICON_SIZE = 256;
export const EVENT_ICON_MAX_BYTES = 40_000;

/** 説明の上の四角い絵の URL。無ければ null（帯の絵の左を切り出す）。 */
export function eventIcon(event: Pick<SkyEvent, "kind" | "name" | "blue">): string | null {
  const key = eventArtKey(event);
  const art = key ? EVENT_ART[key] : null;
  if (!key || !art || art.off || !art.icon) return null;
  return `/event/${key}-icon.webp?v=${art.icon}`;
}

/** 絵の形（横：縦）と、配る大きさ（画面の2倍）。 */
export const EVENT_ART_SIZE = { width: 640, height: 160 } as const;
/** 1枚の重さの上限（バイト）。 */
export const EVENT_ART_MAX_BYTES = 40_000;
export const EVENT_ART_THEMES: readonly BrandTheme[] = ["navy", "warm", "mist"];

/** そのイベントの絵の種類（満月で呼び名の分からないときは null）。 */
export function eventArtKey(event: Pick<SkyEvent, "kind" | "name" | "blue">): EventArtKey | null {
  if (event.kind !== "full") return event.kind;
  if (event.blue) return "blue";
  return (event.name && FULL_MOON_ART[event.name]) || null;
}

/** 配る絵の URL と文字の入れ方。絵が無い・止めているときは null（手描きの帯）。 */
export function eventArt(event: Pick<SkyEvent, "kind" | "name" | "blue">, theme: BrandTheme): { src: string; text: EventArt["text"] } | null {
  const key = eventArtKey(event);
  const art = key ? EVENT_ART[key] : null;
  if (!key || !art || art.off) return null;
  return { src: `/event/${key}-${theme}.webp?v=${art.rev}`, text: art.text };
}
