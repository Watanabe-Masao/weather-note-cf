// 暦の「もっと知る」の終わりに並べる、空の読みもの（下書き。開発の画面だけ）。1/2 渡辺さん、札で「暦のページと話の終わりの両方」。
// 1 行めはいまの季節の話（8 つの節気のうち、いちばん近い過ぎたもの）、次に季節の空、終わりに 8 話をつなぐ共通ページ。
// 本番は今までどおり冬至の 1 行だけ（KoyomiSheet）。公開するときは、絵を小さくした物（toji-thumb.webp の形）に替える。
import { type ComponentType, useState } from "react";
import { SOLAR_TERMS } from "../../shared/solarTerms";
import geshi from "../reading/art/geshi-madogiwa.webp";
import monosashi from "../reading/art/monosashi-hashira.webp";
import rikka from "../reading/art/rikka-yunomi.webp";
import risshu from "../reading/art/risshu-fuurin.webp";
import risshun from "../reading/art/risshun-mame.webp";
import rittou from "../reading/art/rittou-kotatsu.webp";
import shubun from "../reading/art/shubun-kage.webp";
import shunbun from "../reading/art/shunbun-botamochi.webp";
import sora from "../reading/art/sora-cumulus.webp";
import toji from "../reading/art/toji-thumb.webp";
import {
  GESHI_MINUTES, GESHI_TITLE, MONOSASHI_MINUTES, MONOSASHI_TITLE, RIKKA_MINUTES, RIKKA_TITLE, RISSHU_MINUTES, RISSHU_TITLE, RISSHUN_MINUTES, RISSHUN_TITLE,
  RITTOU_MINUTES, RITTOU_TITLE, SHUBUN_MINUTES, SHUBUN_TITLE, SHUNBUN_MINUTES, SHUNBUN_TITLE, SORA_MINUTES, SORA_TITLE, TOJI_MINUTES, TOJI_TITLE,
} from "../reading/catalog";
import { ReadEntry } from "../reading/ReadEntry";
import { GeshiSheet, MonosashiSheet, ReadingSheet, RikkaSheet, RisshuSheet, RisshunSheet, RittouSheet, ShubunSheet, ShunbunSheet, SoraSheet } from "../ui/lazyScreens";
import { koyomiNow } from "./koyomiNow";

interface Item {
  kicker: string;
  title: string;
  minutes: number;
  art: string;
  Sheet: ComponentType<{ onClose: () => void }> | null;
}
/** 8 話と、その節気の太陽の黄経（ここから次の話までが、その話の季節）。 */
const STORIES: readonly (Omit<Item, "kicker"> & { term: string; from: number })[] = [
  { from: 0, term: "春分", title: SHUNBUN_TITLE, minutes: SHUNBUN_MINUTES, art: shunbun, Sheet: ShunbunSheet },
  { from: 45, term: "立夏", title: RIKKA_TITLE, minutes: RIKKA_MINUTES, art: rikka, Sheet: RikkaSheet },
  { from: 90, term: "夏至", title: GESHI_TITLE, minutes: GESHI_MINUTES, art: geshi, Sheet: GeshiSheet },
  { from: 135, term: "立秋", title: RISSHU_TITLE, minutes: RISSHU_MINUTES, art: risshu, Sheet: RisshuSheet },
  { from: 180, term: "秋分", title: SHUBUN_TITLE, minutes: SHUBUN_MINUTES, art: shubun, Sheet: ShubunSheet },
  { from: 225, term: "立冬", title: RITTOU_TITLE, minutes: RITTOU_MINUTES, art: rittou, Sheet: RittouSheet },
  { from: 270, term: "冬至", title: TOJI_TITLE, minutes: TOJI_MINUTES, art: toji, Sheet: ReadingSheet },
  { from: 315, term: "立春", title: RISSHUN_TITLE, minutes: RISSHUN_MINUTES, art: risshun, Sheet: RisshunSheet },
];

/** その日に並べる読みもの。節気を言えない日は、季節の話を出さない。 */
function itemsOf(today: string): Item[] {
  const now = koyomiNow(today);
  const lon = now.kind === "ok" ? SOLAR_TERMS.find((t) => t.ja === now.term.ja)?.lon : undefined;
  const story = lon == null ? undefined : STORIES.findLast((s) => s.from <= lon);
  return [
    ...(story ? [{ ...story, kicker: `いまの季節の話　${story.term}` }] : []),
    { kicker: "季節の空", title: SORA_TITLE, minutes: SORA_MINUTES, art: sora, Sheet: SoraSheet },
    { kicker: "八つの話をつなぐページ", title: MONOSASHI_TITLE, minutes: MONOSASHI_MINUTES, art: monosashi, Sheet: MonosashiSheet },
  ].filter((x) => x.Sheet); // 開けない話は並べない
}

export function ReadingShelf({ today }: { today: string }) {
  const [open, setOpen] = useState<Item | null>(null);
  return (
    <>
      <h3 className="koyomi-sec">空の話を、もう少し？</h3>
      {itemsOf(today).map((x) => (
        <ReadEntry key={x.title} kicker={x.kicker} title={x.title} minutes={x.minutes} art={x.art} className="koyomi-read" onClick={() => setOpen(x)} />
      ))}
      {open?.Sheet && <open.Sheet onClose={() => setOpen(null)} />}
    </>
  );
}
