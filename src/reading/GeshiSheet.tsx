// 空の読みもの「夏至」（第 5 話、下書き）のシート。冬至と同じ読みもののシートに、夏至の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import madogiwa from "./art/geshi-madogiwa.webp";
import { GESHI } from "./geshi";
import { BandsApartFig, GeshiTables, TiltedEarthFig, TwoBandsFig } from "./geshiFigs";
import { StickFig } from "./geshiStickFig";
import { SoraGo } from "./ReadingGo";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./geshi.css";

export const GESHI_READING: Reading = {
  a: GESHI,
  art: { "geshi-madogiwa": madogiwa },
  figs: {
    sunPath: { fig: <SunPathFig term="geshi" />, caption: SUN_PATH_CAPTION },
    twoBands: { fig: <TwoBandsFig />, caption: "2027 年の計算で、観測ではありません。左の端が日の出、右の端が日の入り。「北にある分だけ」「東にある分だけ」は、じっさいには無い帯なので、うすく描いています" },
    tiltedEarth: { fig: <TiltedEarthFig />, caption: "模式図です。自転軸の傾きは、夏至も冬至も同じ向きです。下の輪は、町が一日に回る輪を同じ大きさに描き直した物で、色の部分が昼です（2027 年の計算）" },
    stickShadow: { fig: <StickFig />, caption: "模式図です。上の図の角は、見やすいように大きく描いています。下の輪は、伝えられている大きさの角（円の五十分の一、7.2 度）を並べた物です。二つの町が南北に並び、日差しが平行に届くと考えたときの図です" },
    bandsApart: { fig: <BandsApartFig />, caption: "上の「二本の帯」と同じ図です" },
  },
  links: { sora: <SoraGo lead="曇り空と、町でちがう空の話は" /> },
  tables: <GeshiTables />,
  arcs: {
    label: "模式図：夏至の太陽は、一年でいちばん高い道を通る。冬至の道はそれよりずっと低い",
    main: { d: "M22 112 Q160 -40 298 112", name: "夏至の日の道", y: 58 },
    other: { d: "M74 112 Q160 58 246 112", name: "冬至の日の道", y: 102 },
    at: 0.5,
    end: { x: 160, y: 36 },
  },
};

export function GeshiSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={GESHI_READING} />;
}
