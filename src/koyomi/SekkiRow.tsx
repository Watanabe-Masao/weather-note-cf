// 暦を開いた最初の画面の、いまの節気の行（1/2 渡辺さん、札で「入口と問いを整える」。決まり：docs/koyomi.md 3h）。押すと節気の扉。
// 候の行（KouStory.tsx の KouRow）の上に置き、候より一段大きく。二至二分・四立の 8 つは挿絵を大きくし、読みものの題と分も出す。
// 輪をなぞると、輪の中の節気と一緒に替わる。その日の天気に読めないように、頭に「二十四節気」と言う（docs/koyomi.md 2 章）。
import { SOLAR_TERMS } from "../../shared/solarTerms";
import {
  GESHI_MINUTES, GESHI_TITLE, RIKKA_MINUTES, RIKKA_TITLE, RISSHU_MINUTES, RISSHU_TITLE, RISSHUN_MINUTES, RISSHUN_TITLE, RITTOU_MINUTES, RITTOU_TITLE,
  SHUBUN_MINUTES, SHUBUN_TITLE, SHUNBUN_MINUTES, SHUNBUN_TITLE, TOJI_MINUTES, TOJI_PUBLISHED, TOJI_TITLE,
} from "../reading/catalog";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { SEKKI_LIGHT } from "./sekkiLight";

const ART_FILES = import.meta.glob<string>("./art/sekki-*.webp", { eager: true, import: "default" });

type Read = { title: string; minutes: number };
/** 下書きの読みもの。本番の build では題ごと消える（SekkiLightPart.tsx の DRAFTS と同じ。scripts/reading-drafts.mjs が見張る）。公開するときは、その話を readOf へ移す。 */
const DRAFTS = import.meta.env.DEV
  ? new Map<string, Read>([
      ["立春", { title: RISSHUN_TITLE, minutes: RISSHUN_MINUTES }],
      ["春分", { title: SHUNBUN_TITLE, minutes: SHUNBUN_MINUTES }],
      ["立夏", { title: RIKKA_TITLE, minutes: RIKKA_MINUTES }],
      ["夏至", { title: GESHI_TITLE, minutes: GESHI_MINUTES }],
      ["立秋", { title: RISSHU_TITLE, minutes: RISSHU_MINUTES }],
      ["秋分", { title: SHUBUN_TITLE, minutes: SHUBUN_MINUTES }],
      ["立冬", { title: RITTOU_TITLE, minutes: RITTOU_MINUTES }],
    ])
  : null;
const readOf = (term: string): Read | undefined => (term === "冬至" && TOJI_PUBLISHED ? { title: TOJI_TITLE, minutes: TOJI_MINUTES } : DRAFTS?.get(term));

export function SekkiRow({ term, onOpen }: { term: string; onOpen: () => void }) {
  const light = SEKKI_LIGHT[term];
  if (!light) return null;
  const main = (SOLAR_TERMS.find((t) => t.ja === term)?.lon ?? 1) % 45 === 0;
  const read = readOf(term);
  return (
    <Button kind="quiet" className={main ? "koyomi-sekki-row is-main" : "koyomi-sekki-row"} onClick={onOpen} aria-label={`二十四節気 ${term}の扉を開く${read ? `。読みもの「${read.title}」がある` : ""}`}>
      <img className="koyomi-sekki-row-art" src={ART_FILES[`./art/${light.art.file}.webp`]} alt="" width={960} height={640} decoding="async" />
      <span className="koyomi-sekki-row-text">
        <small>二十四節気</small>
        <b>{term}</b>
        <span>{light.head}</span>
        {read && (
          <span className="koyomi-sekki-row-read">
            {read.title}
            <small>約 {read.minutes} 分の読みもの</small>
          </span>
        )}
      </span>
      <ChevronIcon dir="right" />
    </Button>
  );
}
