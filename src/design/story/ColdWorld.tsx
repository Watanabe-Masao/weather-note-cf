// コールドムーンの絵本の世界（Project「コールドムーン_絵コンテと本文」、第3次品質改善 2026-11-27 承認）。
// 一枚の続いた雪の森を、絵本の1ページごとに場面（コマ）として見せる：
//   1 世界との出会い（広く引く）→ 2 小さな生命 → 3 種をしまう営み（接写）→ 4 昼の終わり → 5 小さな住みか →
//   6 広い世界と月（いちばん遠い）→ 7 天へ向かう視線（見上げる）→ 8 生命の静けさ（いちばん近い）→ 9 世界へ戻る。
// 美術の決まり（第3次）：遠くなるほど情報が減る（遠景は形と色の平たい面、中景は彩度と鮮明さを抑えた描き込み、主景の
// シラカバとコガラがいちばん情報が多い）。光は空中の帯やもやではなく、光を受けた樹皮・雪面・羽毛で描く。暖色は命と
// 光を受ける所だけ。夜は地上を紺に沈め、月の色は高さで変える（昇る月＝淡い金 → 高い月＝象牙 → 朝の月＝白）。
// 色はここ（デザインの層）にだけ書く。素材の元は weather-note-art-src の story/cold/pack/。
// 描く負荷（2026-12-25、iPhone で視点が動く間 1 秒に 1〜5 回しか描けず、軽くした）：毎コマの型抜き（mask）・色の重ね方（mix-blend-mode）・
// filter を使わない。ぼかしや型抜きは先に絵へ焼き込み（pack/light/、scripts/story-cold-light.py）、夜の沈めと樹皮の光は、木の輪郭の線
// （coldTrunk.ts）をそのまま塗る。地面は木より後ろでまとめて沈めるので、幹を抜かなくてよい。
import type { ReactElement } from "react";
import { storyAsset } from "./storyAssets";
import { SLEEP_TIMES } from "./coldDirection";
import { TRUNK_OUTLINE } from "./coldTrunk";
import {
  cssSky,
  MoonDefs,
  pine,
  rand,
  SkyGradient as Sky,
  STORY_H as H,
  STORY_W as W,
  StoryMoon,
} from "./parts";

/** 物語の一文の数（場面の数）。 */
export const COLD_BEATS = 9;
/** ページの区間が整数の拍より前に始まる幅（1 − MoonStory の BEAT_REST 0.78。テストで同じ値か確かめる）。 */
export const COLD_LEAD = 0.22;

/**
 * 言葉の合図：動きを合わせる言葉。物語の画面がその言葉の最初の字が出る拍を計算して、buildColdScene に渡す（cueAt）。
 * 同じページの言葉は、本文の前から順に探す。
 *   1「なが」より先に幹の長い影。2「ちょん」「ちょん」で跳ねる。
 *   3「すきま」で顔を近づけ、「小さな種」で運び、「。」（ひとつ。）でしまい終え、「もうひとつ」「べつの」で 2 つ目を運び、「。」でしまう。
 *   4「ひゅう」で枝が揺れる。5「ふっくら」で羽をふくらませる。
 *   6「雪の野原」で雪面がほのかに明るむ、「ほのか」のあと月の縁、「山のむこう」で昇る、「まあるい」で昇りきる。7「高く」で月がぐっと昇る。
 *   9「フィーチー」で飛び出す →「もう、朝」は止まった絵で →「西の空」の前に西へ向く →「コールドムーン」の前に空がもう一段明るむ。
 */
export const COLD_CUES: Record<number, string[]> = {
  0: ["なが"],
  1: ["ちょん", "ちょん"],
  2: ["すきま", "小さな種", "。", "もうひとつ", "べつの", "。"],
  3: ["ひゅう"],
  4: ["ふっくら"],
  5: ["雪の野原", "ほのか", "山のむこう", "まあるい"],
  6: ["高く"],
  8: ["フィーチー", "もう、朝", "西の空", "コールドムーン"],
};

/** 渡辺さんの素材（src/design/story/storyAssets.ts の cold）。 */
const A = (name: string) => storyAsset("cold", name);

const SKY = {
  /** 昼の冬の空（1〜3ページ）：低い日の、淡い青と雪の白。 */
  day: ["#7f9fcf", "#a9c1e2", "#d6e1ef", "#efe9e2"],
  /** 夜（6〜8ページ）：ビーバームーンの夜と同じ色。 */
  night: ["#060d26", "#0c1a42", "#16295a", "#223a6e"],
  /** はやい夕暮れ（4・5ページ）：4P はまだ夕方（上は青紫でも少し明るく、下は残照）。5P は夜の色を重ねて深い藍へ。 */
  dusk: ["#34467e", "#56609c", "#9b86ad", "#e2ae96"],
  /** 夜明け（9ページ）。 */
  dawn: ["#2f4a86", "#7891c4", "#dcb8b0", "#f2d3b6"],
};
/** 平たい面の色（昼の色。夕方・夜は .cw-shade を重ねて沈める）。 */
const C = {
  ridge: "#8796c4",
  ridgeSnow: "#e4e8f4",
  hill: "#a9b6da",
  pines: "#41527f",
  pineSnow: "#eef1f8",
  birchFar: "#d9dfec",
  birchMark: "#3a3f52",
  snow: ["#f4f6fb", "#dfe6f2", "#c8d3e8"] as const,
  shadow: "#b6c3de",
  /** 第3次 C2：稜線の内側の縁を寄せる色（空と山の間）。 */
  ridgeSoft: "#b3bfdf",
  bark: "#f3e9e4",
};

// 置く位置（世界の座標 400×860）。主役のシラカバは右寄りに一本。素材の目印は weather-note-art-src の story/cold/pack/anchors.json。
/** 主役のシラカバ：根元の中心、幅。太い幹は描き込んだ素材（下から c05b → c05d の二股）で、二股の枝は画面の外まで伸ばす。 */
const BIRCH = { x: 215, base: 690, w: 64 };
/** 二股の幹（c05d、上下の端をぼかして枝と穴のない幹へつなぐ版）。 */
const FORK_IMG = { x: 98, y: 20, w: 206, h: 410 };
/** 上へのびる二本の枝（樹皮の絵を枝の形に切った版）。二股の絵の上の端へつながる。 */
const LIMB_IMG = { x: 36, y: -300, w: 280, h: 370 };
/** 主役の幹の下地（絵の後ろの平たい面）。 */
const TRUNK_D = `M${BIRCH.x - BIRCH.w / 2} ${BIRCH.base} L${BIRCH.x - 29} 420 L${BIRCH.x + 29} 420 L${BIRCH.x + BIRCH.w / 2} ${BIRCH.base} Z`;
/** 第3次 段階2：控えめな星（明るい星 b は少し）。月の通り道（6P の昇る所・7P の高い所）のまわりは空ける。 */
const STARS3 = (() => {
  const r = rand(313);
  const away = (x: number, y: number) =>
    Math.hypot(x - 110, y - 420) > 150 && Math.hypot(x - 128, y - 230) > 130 && Math.hypot(x - 194, y + 26) > 130;
  const out: { x: number; y: number; r: number; o: number; b: boolean }[] = [];
  while (out.length < 34) {
    const x = -360 + r() * 1120, y = -440 + r() * 900;
    if (!away(x, y)) continue;
    const b = out.length < 7;
    out.push({ x: Math.round(x), y: Math.round(y), r: b ? 1.1 + r() * 0.5 : 0.45 + r() * 0.5, o: b ? 0.9 : 0.45 + r() * 0.35, b });
  }
  return out;
})();
/** 木の穴（キツツキの古い穴）。描き込んだ幹（c05）の穴の口に合わせる。 */
const HOLE = { x: BIRCH.x + 2, y: 548, rx: 13, ry: 14 };
/** 第3次：穴の縁の霜（角度・縁からの距離・半径・月の側か）。上の縁に寄せ、間隔も大きさもそろえない。 */
const FROST3: [number, number, number, boolean][] = (() => {
  const r = rand(71);
  return Array.from({ length: 11 }, (_, i) => {
    const a = Math.PI * (1.05 + r() * 0.95); // 左（π）から上（1.5π）を通って右上（2π）まで
    const lit = a < Math.PI * 1.55 || r() < 0.25;
    return [a, 1.5 + r() * 3.2, 0.25 + r() * (i % 4 === 0 ? 0.6 : 0.3), lit] as [number, number, number, boolean];
  });
})();
/** 穴のあたりの幹（c05、上下の端をぼかして穴のない幹へつなぐ版）。 */
const HOLE_IMG = { x: 176, y: 482, w: 86, h: 160 };
/** 描き込んだ穴のない幹（c05b、1024×1536。幹は画像の x 347〜678）：根元から、二股の下まで。絵は幹のある所（x 296〜720）だけ。 */
const PLAIN_IMG = (() => {
  const s = BIRCH.w / 331;
  return { x: BIRCH.x - (512 - 296) * s, y: BIRCH.base - 1536 * s, w: 424 * s, h: 1536 * s };
})();
/** 夜明けの光を受けた穴のない幹（c05c、1024×1536。幹は画像の x 500〜830）：穴のない幹と同じ所に重ねる。絵は幹のある所（x 438〜886）だけ。 */
const DAWN_IMG = (() => {
  const s = BIRCH.w / 330;
  return { x: BIRCH.x - (667 - 438) * s, y: BIRCH.base - 1536 * s, w: 448 * s, h: 1536 * s };
})();
/** 左上の雪の枝（c09、1774×887。左の端が幹）。ビーバームーンの紅葉の枝と同じ、1・2ページの額縁。 */
const BRANCH = { x: -46, y: 92, w: 310, h: (310 * 887) / 1774 };
/** いちばん手前の雪と枯れ草（c08-near、2172×724。上の縁は画像の y≈260〜570）。 */
const NEAR = { x: -110, y: 700, w: 620, h: (620 * 724) / 2172 };
/** 雪の枝（c09c、1536×1024。右の端 x≈1500 が幹に付く切り口、切り口の木の真ん中は画像の y≈640）：幹の左の縁から左へ。
 * 切り口は幹の絵の後ろに隠す。 */
const BOUGH = (() => {
  const s = 118 / 1457;
  return { x: BIRCH.x - BIRCH.w / 2 + 8 - 1500 * s, y: 600 - 640 * s, w: 1536 * s, h: 1024 * s };
})();
/** 枝のコガラ（c01、1536×1024。足が枝に触れる点は画像の (965, 975)）。足は雪の枝の上の雪（画像の x≈900、上の縁 y≈545）。 */
const PERCH = { w: 76, foot: [965, 975] as const, at: [BOUGH.x + 900 * (BOUGH.w / 1536), BOUGH.y + 547 * (BOUGH.w / 1536)] as const };
/** 枝のコガラの絵の置き場所（世界の座標）。 */
const PERCH_IMG = {
  x: PERCH.at[0] - (PERCH.w * PERCH.foot[0]) / 1536,
  y: PERCH.at[1] - ((PERCH.w * 1024) / 1536) * (PERCH.foot[1] / 1024),
  w: PERCH.w,
  h: (PERCH.w * 1024) / 1536,
};
/** 幹にしがみついて種をくわえるコガラ（c03c、1024×1536、幹なし）：つめ（画像の x≈940）を幹の左の縁に、下の足（y≈1000）を枝の下に。 */
const CLING = (() => {
  const s = 0.07;
  return { x: BIRCH.x - BIRCH.w / 2 + 2 - 940 * s, y: 650 - 1000 * s, w: 1024 * s, h: 1536 * s };
})();
/** 隠す種（c04、1536×1024。種の真ん中は画像の (787, 517)、長さは約 1075）：くちばしの種（c03c の (900, 355)）の所から、幹のすきまへ。 */
const SEED = (() => {
  const s = 11 / 1075;
  const at = [CLING.x + 900 * 0.07, CLING.y + 355 * 0.07] as const;
  return { x: at[0] - 787 * s, y: at[1] - 517 * s, w: 1536 * s, h: 1024 * s, at };
})();
/** 段階3：2つ目の種をしまう「べつのすきま」（1つ目のすきまからのずれ、世界の座標）。 */
const CRACK2 = [1.5, 7] as const;
/** 穴から飛び出すコガラ（c11、1536×1024。鳥の真ん中は画像の (885, 577)）：穴の口から、さえずる枝へ。 */
const FLY = (() => {
  const s = 64 / 1536;
  return { x: HOLE.x - 885 * s, y: HOLE.y - 577 * s, w: 64, h: 1024 * s };
})();
/** 穴の中のふくらんだコガラ（c06、1536×1024。鳥の幅は画像の約 6 割）。 */
const FLUFF = { w: 46, h: (46 * 1024) / 1536 };
/** 夜明けの枝でさえずるコガラ（c07、1536×1024、枝つき）。 */
const SONG = { w: 92, h: (92 * 1024) / 1536, x: 140 - (292 - BIRCH.x), y: 546 };

/** 場面の最初の空（本のページの窓から場面へつなぐ色。CSS の背景）。 */
export const COLD_SKY = cssSky(SKY.day);

/**
 * カメラ（.cw-camera、拡大の中心は世界の (200, 430) ＝画面の真ん中。svgOrigin で決める）：世界の点 (px, py) を画面の真ん中に、倍率 s で。
 */
const cam = (px: number, py: number, s: number) => ({ scale: s, x: -s * (px - 200), y: -s * (py - 430) });

/** 雪をかぶった針葉樹（平たい面。白い帽子を重ねる）。 */
function snowPine(x: number, y: number, h: number, key: string): ReactElement {
  const w = h * 0.42;
  return (
    <g key={key}>
      {pine(x, y, h, C.pines, `${key}p`)}
      <path d={`M${x} ${y - h} L${x + w * 0.42} ${y - h + h * 0.24} L${x - w * 0.42} ${y - h + h * 0.24} Z`} fill={C.pineSnow} />
      <path d={`M${x - w * 0.62} ${y - h * 0.38} q ${w * 0.62} -${h * 0.08} ${w * 1.24} 0`} stroke={C.pineSnow} strokeWidth={2} fill="none" />
    </g>
  );
}

/** 主役のシラカバ：太い幹は描き込んだ素材（c05b、穴のあたりは c05）、上で分かれる細い枝は平たい面。左へ伸びる雪の枝。 */
function MainBirch(): ReactElement {
  return (
    <g>
      <path className="cw-trunk" d={TRUNK_D} fill={C.bark} />
      <image href={A("limbs")} x={LIMB_IMG.x} y={LIMB_IMG.y} width={LIMB_IMG.w} height={LIMB_IMG.h} />
      {/* 雪の枝（切り口は幹の絵の後ろ）と、夕方・夜に沈めた色（同じ形の一色の絵。枝と一緒に揺れる）。 */}
      <image className="cw-sway" href={A("bough")} x={BOUGH.x} y={BOUGH.y} width={BOUGH.w} height={BOUGH.h} />
      {(["dusk", "night"] as const).map((k) => (
        <g key={k} className={`cw-shade-${k}`} opacity={0}>
          <image className="cw-sway" href={A(`bough-${k}`)} x={BOUGH.x} y={BOUGH.y} width={BOUGH.w} height={BOUGH.h} />
        </g>
      ))}
      {/* 描き込んだ幹：穴のない幹（夜明けは光を受けた幹に入れ替える）、二股、穴のあたり */}
      <image href={A("trunk-plain-c")} x={PLAIN_IMG.x} y={PLAIN_IMG.y} width={PLAIN_IMG.w} height={PLAIN_IMG.h} />
      <image className="cw-trunk-dawn" href={A("trunk-dawn-c")} x={DAWN_IMG.x} y={DAWN_IMG.y} width={DAWN_IMG.w} height={DAWN_IMG.h} opacity={0} />
      <image href={A("trunk-fork-c")} x={FORK_IMG.x} y={FORK_IMG.y} width={FORK_IMG.w} height={FORK_IMG.h} />
      <image href={A("trunk-hole-c")} x={HOLE_IMG.x} y={HOLE_IMG.y} width={HOLE_IMG.w} height={HOLE_IMG.h} />
    </g>
  );
}

/** 2回目（11/26 22:36「規則性を少し崩す、稜の明暗に強弱、わずかに斜め、遠景は明暗差を抑える、夜は描かない所を残す」）：
 * 起伏ごとの強さ（面。稜の月明かりは pack/light/crest に焼き込んだ）。 */
const DRIFT_FILL_O = [0.45, 0.9, 0.7, 1, 0.65];
/** 第3次 段階2（11/26 21:41「雪原の水平な色の帯を、緩やかな起伏と連続した陰影へ」）：雪原の起伏の稜（上の縁）。
 * 帯を全幅の水平線にしない（高さと長さを変え、端は下がって地面に溶ける）。面は上が明るく、下へ透けて下地の連続した陰影へ。 */
const DRIFTS_BACK = [
  "M-300 676 C -220 668 -150 666 -70 672 C 0 677 50 669 120 666 C 180 663 230 670 270 676 C 330 684 380 674 450 670 C 540 665 620 672 700 668",
  "M-300 716 C -230 706 -170 700 -110 705 C -50 710 -10 718 40 716 C 90 714 120 705 160 708",
  "M250 738 C 300 724 350 717 410 719 C 480 722 520 729 580 725 C 630 721 670 713 700 707",
];
const DRIFTS_FRONT = [
  "M-300 788 C -220 772 -140 763 -60 767 C 0 770 60 778 130 773 C 200 768 250 756 330 757 C 420 759 520 762 700 744",
  "M-300 852 C -200 846 -100 836 0 838 C 100 840 180 834 260 825 C 360 814 480 812 700 798",
];
const driftFill = (d: string, depth: number) => `${d} L 700 ${depth} L -300 ${depth} Z`;

/** 雪原（第3次 段階2：緩やかな起伏と連続した陰影）。手前の雪と枯れ草、幹の影も、ここで木の後ろにまとめて描き、沈めと月明かりをかける
 * （手前の雪は根元より下にあり、木と重ならない）。 */
function SnowField(): ReactElement {
  return (
    <g>
      <path d={SNOW_D} fill="url(#cw-snowbase-g)" />
      {DRIFTS_BACK.map((d, i) => (
        <path key={i} d={driftFill(d, i === 0 ? 760 : 800)} fill="url(#cw-drift-g)" opacity={DRIFT_FILL_O[i]} />
      ))}
      {/* 1ページの「木のかげが、ながくのびます。」のための、幹の長い影（低い日。縁をぼかした絵）。 */}
      <image className="cw-longshadow" href={A("longshadow")} x={180} y={650} width={480} height={150} opacity={0} />
      {/* 第3次 2回目：幹の根元の接触影（雪のくぼみ）。 */}
      <ellipse cx={BIRCH.x + 5} cy={BIRCH.base + 1} rx={38} ry={5.5} fill="url(#cw-contact-g)" />
      {/* 第3次 2回目（11/26 18:52「木が雪の中に立っている感覚」）：根元の手前に雪を少し重ねる（幹の下の切り口を隠す。世界の座標なので、カメラが動いても接地はそのまま）。
          幹にかかる分は MainBirch の上の mound（同じ形を幹の形で切った絵）。 */}
        <g>
          {/* 3回目（11/26 20:19「低く、左右非対称に、周囲の雪原へ溶け込ませる」）：左は短く、右（陰の側）へ長くなだらかに。縁は薄い雪を一枚外に重ねてぼかす。 */}
          <path d={`M${BIRCH.x - 52} 703 C ${BIRCH.x - 40} 700 ${BIRCH.x - 30} 692 ${BIRCH.x - 18} 690 C ${BIRCH.x - 8} 688 ${BIRCH.x + 4} 687 ${BIRCH.x + 14} 689 C ${BIRCH.x + 26} 691 ${BIRCH.x + 34} 695 ${BIRCH.x + 52} 698 C ${BIRCH.x + 72} 701 ${BIRCH.x + 96} 702 ${BIRCH.x + 120} 704 L ${BIRCH.x - 52} 712 Z`} fill="url(#cw-drift-g)" opacity={0.7} transform="translate(0 -1.6)" />
          <path d={`M${BIRCH.x - 44} 704 C ${BIRCH.x - 34} 701 ${BIRCH.x - 27} 694 ${BIRCH.x - 17} 691.5 C ${BIRCH.x - 6} 689 ${BIRCH.x + 3} 688.5 ${BIRCH.x + 13} 690.5 C ${BIRCH.x + 22} 692 ${BIRCH.x + 31} 695.5 ${BIRCH.x + 46} 698.5 C ${BIRCH.x + 66} 701.5 ${BIRCH.x + 88} 702.5 ${BIRCH.x + 112} 705 L ${BIRCH.x - 44} 712 Z`} fill="url(#cw-drift-g)" />
          <path d={`M${BIRCH.x + 16} 691 C ${BIRCH.x + 24} 693 ${BIRCH.x + 30} 695.5 ${BIRCH.x + 38} 697`} stroke={C.shadow} strokeWidth={1.2} strokeLinecap="round" fill="none" opacity={0.4} />
        </g>
      {/* 地面をはう朝もや（c12c）：9ページの雪原の表面を低く流れる薄い層。コガラの足元・樹皮・月にはかけない（11/23 レビュー）。 */}
      <image className="cw-mist" href={A("mist-over")} x={-160} y={650} width={720} height={200} preserveAspectRatio="none" opacity={0} style={{ visibility: "hidden" }} />
      {DRIFTS_FRONT.map((d, i) => (
        <path key={i} d={driftFill(d, 1300)} fill="url(#cw-drift-g)" opacity={DRIFT_FILL_O[3 + i]} />
      ))}
      {/* いちばん手前の雪と枯れ草（下の端と左右の端を雪へぼかした版。引いた構図でも切り口を見せない）。倒木の下に薄い接触影。 */}
      <ellipse cx={NEAR.x + NEAR.w * 0.72} cy={NEAR.y + NEAR.h * 0.86} rx={NEAR.w * 0.2} ry={7} fill="url(#cw-contact-g)" opacity={0.6} />
      <image href={A("near-c3")} x={NEAR.x} y={NEAR.y} width={NEAR.w} height={NEAR.h} />
      <Shade d={SNOW_D} />
      {/* 雪の上の月明かり（6〜8ページ。夜明けで消える）：起伏の稜ほど、月の側（左）ほど光る（第3次 段階2「スポットライト状ではなく、
          雪面の起伏による反射」）。その上に、雪が映す月明かりと、9P の朝の薄桃（東＝右ほど）。 */}
      <image className="cw-snowlit" href={A("crest")} x={-300} y={660} width={1000} height={340} opacity={0} />
      <path className="cw-snowlit" d={SNOW_D} fill="url(#cw-snowlit-g)" opacity={0} />
      <path className="cw-snowpink" d={SNOW_D} fill="url(#cw-snowpink-g)" opacity={0} />
    </g>
  );
}

/** 遠景と中景（第3次の背景 C2、11/26 採用）：遠景（山の稜線・丘）は形と色で描く平たい面、中景の林は描き込んだ絵
 * （c08-middle の彩度・明暗差・鮮明さを抑えた c08-middle-c2）。遠くなるほど情報が減る。 */
const BG_MID = { x: -110, y: 496, w: 620, h: (620 * 724) / 2172 };
const RIDGE_D = "M-300 560 L -200 500 L -120 540 L -20 470 L 60 520 L 130 462 L 210 516 L 290 474 L 370 522 L 450 482 L 540 530 L 700 500 L 700 660 L -300 660 Z";
const HILL_D = "M-300 600 C -120 572 40 590 200 578 C 360 566 480 584 700 574 L 700 660 L -300 660 Z";

/** 地上の形（山の稜線から下。いちばん引いた 6P より広く）。 */
const LAND_D = `M-700 560 L -200 500 L -120 540 L -20 470 L 60 520 L 130 462 L 210 516 L 290 474 L 370 522 L 450 482 L 540 530 L 1100 500 L 1100 660 L -700 660 Z`;
/** 雪原の形。 */
const SNOW_D = "M-300 640 C -100 628 60 642 200 636 C 340 630 480 640 700 632 L 700 1300 L -300 1300 Z";
/** 夕方・夜に沈める色。物ごとに、その形をそのまま塗る（場面が .cw-shade-dusk・.cw-shade-night をまとめて動かす）。 */
const SHADE = { dusk: "#2a3876", night: "#071131" } as const;
function Shade({ d }: { d: string }): ReactElement {
  return (
    <>
      <path className="cw-shade-dusk" d={d} fill={SHADE.dusk} opacity={0} />
      <path className="cw-shade-night" d={d} fill={SHADE.night} opacity={0} />
    </>
  );
}

function Distance(): ReactElement {
  return (
    <g>
      <path d={RIDGE_D} fill={C.ridge} />
      {/* 尾根の雪 */}
      <path d="M-20 470 L 10 492 L -8 490 L -30 478 Z M130 462 L 162 486 L 140 484 L 118 472 Z M290 474 L 318 496 L 298 494 L 278 484 Z" fill={C.ridgeSnow} />
      <path d={HILL_D} fill={C.hill} />
      {/* 稜線の内側の縁だけ、空の色へ少し寄せて輪郭と明暗の境界を柔らかく。 */}
      <g clipPath="url(#cw-ridge-clip)" fill="none" stroke={C.ridgeSoft}>
        <path d={RIDGE_D} strokeWidth={9} opacity={0.22} />
        <path d={RIDGE_D} strokeWidth={4} opacity={0.3} />
        <path d={HILL_D} strokeWidth={6} opacity={0.18} />
      </g>
      <image href={A("middle-c2")} x={BG_MID.x} y={BG_MID.y} width={BG_MID.w} height={BG_MID.h} />
      <Shade d={LAND_D} />
      {/* 中景の林のうち、稜線より上に出る所だけを、同じ形の一色の絵で沈める。 */}
      {(["dusk", "night"] as const).map((k) => (
        <image key={k} className={`cw-shade-${k}`} href={A(`middle-top-${k}`)} x={BG_MID.x} y={BG_MID.y} width={BG_MID.w} height={64} opacity={0} />
      ))}
    </g>
  );
}

/** 表紙の真ん中の絵：大きな満月、雪の丘とシラカバの林、雪の枝にとまるコガラ。文字は表紙の側（HTML）で重ねる。 */
export function ColdCoverArt(): ReactElement {
  const r = rand(19);
  return (
    <svg className="bca" viewBox="0 0 300 260" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <MoonDefs p="cca" />
        <radialGradient id="cca-fade" cx="0.5" cy="0.5" r="0.62">
          <stop offset="0.72" stopColor="#ffffff" />
          <stop offset="1" stopColor="#000000" />
        </radialGradient>
        <mask id="cca-mask">
          <rect width={300} height={260} fill="url(#cca-fade)" />
        </mask>
      </defs>
      <g mask="url(#cca-mask)">
        <circle cx={150} cy={96} r={150} fill="url(#cca-moon-glow)" />
        <image href={A("moon")} x={92} y={38} width={116} height={116} />
        <path d="M-10 172 L 30 140 L 64 160 L 108 128 L 150 158 L 196 130 L 240 158 L 274 136 L 310 160 L 310 200 L -10 200 Z" fill="#2a3a6e" />
        <path d="M-10 182 C 50 166 110 178 160 170 C 210 162 260 174 310 168 L 310 210 L -10 210 Z" fill="#22305e" />
        {Array.from({ length: 20 }, (_, i) => pine(i * 16 + r() * 6 - 8, 192 + r() * 4, 16 + r() * 14, "#16224a", `cp${i}`))}
        <path d="M-10 196 C 60 190 130 200 200 194 C 250 190 280 196 310 194 L 310 270 L -10 270 Z" fill="#8f9fc8" />
        <path d="M-10 214 C 70 208 150 218 230 212 C 270 208 290 212 310 210 L 310 270 L -10 270 Z" fill="#b4c1e0" />
        {/* 雪の枝と、とまるコガラ（表紙の主役） */}
        <path d="M310 196 C 270 190 230 192 176 200" stroke="#6b5240" strokeWidth={3.4} strokeLinecap="round" fill="none" />
        <path d="M310 192 C 270 186 230 188 180 196 L 182 192 C 230 184 270 182 310 188 Z" fill="#eef1f8" stroke="#eef1f8" strokeWidth={2} strokeLinejoin="round" />
        <image href={A("perch")} x={170} y={128} width={110} height={73} />
      </g>
    </svg>
  );
}

/** 紙のページの下の淡い絵（セピアの一色の濃淡）：名前の由来は雪の丘と林、自然との関係は木の穴で眠るコガラ。 */
export function ColdPaperArt({ kind }: { kind: "origin" | "nature" }): ReactElement {
  const r = rand(kind === "nature" ? 37 : 23);
  const ink = "#6b4a2a";
  const pines = Array.from({ length: 16 }, (_, i) => pine(i * 26 + r() * 8, 108 + r() * 3, 14 + r() * 12, ink, `pp${i}`));
  return (
    <svg className="bpa" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="cpa-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" />
          <stop offset="0.4" stopColor="#ffffff" />
        </linearGradient>
        <mask id="cpa-mask">
          <rect width={400} height={160} fill="url(#cpa-fade)" />
        </mask>
      </defs>
      <g mask="url(#cpa-mask)">
        <path d="M0 100 L 60 76 L 110 92 L 170 66 L 230 94 L 300 72 L 400 98 L 400 112 L 0 112 Z" fill={ink} opacity={0.14} />
        <g opacity={0.24}>{pines}</g>
        <path d="M0 114 C 120 108 260 118 400 110" stroke={ink} strokeWidth={0.8} opacity={0.3} fill="none" />
        {kind === "nature" ? (
          <>
            <rect x={252} y={20} width={22} height={124} fill={ink} opacity={0.16} />
            <ellipse cx={263} cy={82} rx={8} ry={9} fill={ink} opacity={0.4} />
            <image className="bpa-ink" href={A("fluff-closed")} x={249} y={72} width={30} height={20} opacity={0.6} />
          </>
        ) : (
          <image className="bpa-ink" href={A("perch")} x={150} y={76} width={70} height={47} opacity={0.6} />
        )}
      </g>
    </svg>
  );
}

/** 本のページの窓の絵（場面の最初のコマの小さな絵：冬の昼の空、雪の丘、針葉樹、雪原）。 */
export function ColdWindow(): ReactElement {
  const r = rand(7);
  return (
    <svg className="bk-window-art" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <Sky id="ckw-sky" c={SKY.day} />
      </defs>
      <rect width={200} height={240} fill="url(#ckw-sky)" />
      <path d="M-10 168 L 30 132 L 60 150 L 100 114 L 140 146 L 175 122 L 210 150 L 210 200 L -10 200 Z" fill={C.ridge} />
      {Array.from({ length: 14 }, (_, i) => snowPine(i * 15 + r() * 6 - 4, 194 + r() * 4, 22 + r() * 14, `w${i}`))}
      <rect x={-10} y={194} width={220} height={50} fill={C.snow[1]} />
      <path d="M-10 214 C 60 208 140 218 210 212 L 210 250 L -10 250 Z" fill={C.snow[0]} />
    </svg>
  );
}

/** 画面の縁の暗さ。 */
const VIGNETTE = { position: "absolute", inset: 0, pointerEvents: "none", willChange: "transform", background: "radial-gradient(75% 75% at 50% 45%, rgb(0 0 0 / 0) 60%, rgb(0 0 0 / 0.45) 100%)" } as const;

/** 絵本の世界の SVG（スクロールの場面は buildColdScene が動かす）。 */
export function ColdWorld(): ReactElement {
  const r = rand(53);
  // 降る雪は奥行きで大きさ・明るさ・速さを変える（遠い粒は小さく暗く遅く、近い粒は大きく明るく速い）。縁のやわらかい粒（星と見分ける）。
  const flakes = Array.from({ length: 60 }, (_, i) => {
    const depth = i % 5 === 0 ? 2 : i % 2;
    const rr = r();
    return (
      <circle
        key={i}
        className="cw-flake"
        data-depth={depth}
        r={[0.5 + rr * 0.4, 0.9 + rr * 0.6, 1.8 + rr * 1.0][depth]}
        cx={(r() * W).toFixed(0)}
        cy={-10}
        fill="url(#cw-flake-g)"
        opacity={[0.45, 0.7, 0.9][depth]}
      />
    );
  });
  const sky = (k: keyof typeof SKY, first = false) => (
    <rect className={`cw-sky-${k}`} x={-700} y={-400} width={W + 1100} height={H + 860} fill={`url(#cw-sky-${k})`} opacity={first ? 1 : 0} />
  );
  return (
    <>
    <svg className="cw" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <Sky id="cw-sky-day" c={SKY.day} />
        <Sky id="cw-sky-dusk" c={SKY.dusk} />
        <Sky id="cw-sky-night" c={SKY.night} />
        <Sky id="cw-sky-dawn" c={SKY.dawn} />
        <Sky id="cw-sky-morning" c={["#7f9cd0", "#a9bfe2", "#e4d6d9", "#f2e2d6"]} />
        <MoonDefs p="cw" />
        {/* 光を受けた樹皮：月の側（左）が明るい青白さ、日の側の暖色、夕方の青いかげ。木の輪郭（TRUNK_OUTLINE）を、この色で塗る。 */}
        <linearGradient id="cw-bark-moon-g" gradientUnits="userSpaceOnUse" x1={BIRCH.x - 40} y1="0" x2={BIRCH.x + 80} y2="0">
          <stop offset="0" stopColor="#e3ecff" stopOpacity={0.93} />
          <stop offset="0.45" stopColor="#d3e1ff" stopOpacity={0.33} />
          <stop offset="0.75" stopColor="#d3e1ff" stopOpacity={0} />
        </linearGradient>
        {/* 4P の夕方：日の沈む左が明るく、右（字の列の側）の樹皮は青いかげに。 */}
        <linearGradient id="cw-bark-dusk-g" gradientUnits="userSpaceOnUse" x1={BIRCH.x - 40} y1="0" x2={BIRCH.x + 80} y2="0">
          {/* 円筒の幹：光の面から陰へゆるやかに。右の縁には雪面からの弱い照り返し（陰を少し浅く、青く）。 */}
          <stop offset="0.14" stopColor="#1b2352" stopOpacity={0} />
          <stop offset="0.27" stopColor="#1b2352" stopOpacity={0.3} />
          <stop offset="0.4" stopColor="#1b2352" stopOpacity={0.66} />
          <stop offset="0.5" stopColor="#1b2352" stopOpacity={0.8} />
          <stop offset="0.58" stopColor="#2a3a72" stopOpacity={0.58} />
        </linearGradient>
        <linearGradient id="cw-bark-sun-g" gradientUnits="userSpaceOnUse" x1={BIRCH.x - 40} y1="0" x2={BIRCH.x + 80} y2="0">
          <stop offset="0" stopColor="#ffffda" stopOpacity={0.33} />
          <stop offset="0.28" stopColor="#ffffda" stopOpacity={0.09} />
          <stop offset="0.5" stopColor="#ffffda" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="cw-snowlit-g" x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0" stopColor="#e2ecff" stopOpacity={0.88} />
          <stop offset="0.6" stopColor="#d3e1ff" stopOpacity={0.42} />
          <stop offset="1" stopColor="#d3e1ff" stopOpacity={0.14} />
        </linearGradient>
        {/* 2回目（11/26 22:36「星は小さく鋭い光、雪は柔らかな白い粒」）：3P 接写案の穴をやわらげる面。 */}
        <radialGradient id="cw-hole-calm-g">
          <stop offset="0" stopColor="#d9c6b2" stopOpacity={0.55} />
          <stop offset="0.55" stopColor="#efe6dc" stopOpacity={0.35} />
          <stop offset="1" stopColor="#efe6dc" stopOpacity={0} />
        </radialGradient>
        {/* 雪原の下地：地平線から手前へ、連続した明るさの変化（色の帯にしない）。起伏の面：上の稜が明るく、下へ透ける。 */}
        <linearGradient id="cw-snowbase-g" gradientUnits="userSpaceOnUse" x1={0} y1={630} x2={0} y2={900}>
          <stop offset="0" stopColor={C.snow[2]} />
          <stop offset="0.2" stopColor="#d8e0ef" />
          <stop offset="0.5" stopColor="#e9eef7" />
          <stop offset="1" stopColor={C.snow[0]} />
        </linearGradient>
        <linearGradient id="cw-drift-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6f8fc" stopOpacity={0.95} />
          <stop offset="0.12" stopColor="#eef2f8" stopOpacity={0.75} />
          <stop offset="0.45" stopColor="#e4eaf4" stopOpacity={0.3} />
          <stop offset="1" stopColor="#e4eaf4" stopOpacity={0} />
        </linearGradient>
        <clipPath id="cw-ridge-clip">
          <path d={RIDGE_D} />
        </clipPath>
        {/* 3P：種をしまう樹皮のすきまのまわりだけ、ほんのり暖色（コガラの胸と頬の暖色は、絵に焼き込んだ）。 */}
        <radialGradient id="cw-warm-g" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffcd" stopOpacity={0.2} />
          <stop offset="0.6" stopColor="#ffffcd" stopOpacity={0.08} />
          <stop offset="1" stopColor="#ffffcd" stopOpacity={0} />
        </radialGradient>
        {/* 9P の夜明けの薄桃（空の下・雪面・幹の光を受ける側）。 */}
        <linearGradient id="cw-dawnglow-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3cfcf" stopOpacity={0} />
          <stop offset="0.65" stopColor="#f3cfcf" stopOpacity={0.45} />
          <stop offset="1" stopColor="#f7dcd2" stopOpacity={0.8} />
        </linearGradient>
        <linearGradient id="cw-snowpink-g" x1="1" y1="0" x2="0" y2="0.3">
          <stop offset="0" stopColor="#f4d2cf" stopOpacity={0.9} />
          <stop offset="0.7" stopColor="#efd4d6" stopOpacity={0.4} />
          <stop offset="1" stopColor="#efd4d6" stopOpacity={0.1} />
        </linearGradient>
        <linearGradient id="cw-bark-dawn-g" gradientUnits="userSpaceOnUse" x1={BIRCH.x + 60} y1="0" x2={BIRCH.x - 60} y2="0">
          <stop offset="0" stopColor="#fffff5" stopOpacity={0.2} />
          <stop offset="0.35" stopColor="#fffff5" stopOpacity={0.07} />
          <stop offset="0.6" stopColor="#fffff5" stopOpacity={0} />
        </linearGradient>
        {/* 根元の接地：幹の根元の薄い接触影（雪のくぼみ）。 */}
        <radialGradient id="cw-contact-g" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#7d8db8" stopOpacity={0.75} />
          <stop offset="0.6" stopColor="#8e9cc4" stopOpacity={0.3} />
          <stop offset="1" stopColor="#8e9cc4" stopOpacity={0} />
        </radialGradient>
        {/* 8P の寝顔：右下の羽毛はわずかに陰に（月の側の光は pack/light/birdlight に焼き込んだ）。 */}
        <radialGradient id="cw-birdshade-g" cx="0.72" cy="0.74" r="0.5">
          <stop offset="0" stopColor="#0b1534" stopOpacity={0.32} />
          <stop offset="1" stopColor="#0b1534" stopOpacity={0} />
        </radialGradient>
        <clipPath id="cw-hole">
          <ellipse cx={HOLE.x} cy={HOLE.y} rx={HOLE.rx} ry={HOLE.ry} />
        </clipPath>
      </defs>
      <g className="cw-camera">
        {sky("day", true)}
        {sky("dusk")}
        {sky("night")}
        {sky("dawn")}
        {/* 段階3 終幕：朝の空がもう一段明るくなる（月を消すのでなく、空が明るんで月の明暗差が相対的に弱まる）。 */}
        <rect className="cw-sky-morning" x={-700} y={-400} width={W + 1100} height={H + 860} fill="url(#cw-sky-morning)" opacity={0} />
        <>
          {/* 4P の残照：地平線の近くだけ、日の沈む左に強く、字の列のある右では弱く。 */}
          <image className="cw-afterglow" href={A("afterglow")} x={-60} y={380} width={540} height={200} preserveAspectRatio="none" opacity={0} />
          <rect className="cw-dawnglow" x={-700} y={360} width={1800} height={220} fill="url(#cw-dawnglow-g)" opacity={0} />
        </>
        {/* 第3次 段階2（11/26 21:41「星は描く。ただし非常に控えめに」）：満月の夜なので少数だけ。空に固定（降る雪とは別の層、動かない）。
            明るい星（4P の夕暮れから）と、暗い星（5P から）。月の通り道のまわりには置かない。 */}
        <>
          <g className="cw-stars3-b" opacity={0}>
            {STARS3.filter((x) => x.b).map((x, i) => (
              <g key={i} opacity={x.o} fill="#f4f6ff">
                {/* 明るい星：小さな芯と、細く鋭い十字の光（雪の丸い粒と見分けられるように）。 */}
                <circle cx={x.x} cy={x.y} r={x.r * 0.55} />
                <path d={`M${x.x - x.r * 2.4} ${x.y} L${x.x} ${x.y - 0.22} L${x.x + x.r * 2.4} ${x.y} L${x.x} ${x.y + 0.22} Z M${x.x} ${x.y - x.r * 2.4} L${x.x + 0.22} ${x.y} L${x.x} ${x.y + x.r * 2.4} L${x.x - 0.22} ${x.y} Z`} />
              </g>
            ))}
          </g>
          <g className="cw-stars3-d" opacity={0}>
            {STARS3.filter((x) => !x.b).map((x, i) => (
              <circle key={i} cx={x.x} cy={x.y} r={x.r * 0.7} fill="#e8edff" opacity={x.o} />
            ))}
          </g>
        </>
        {/* 満月（6ページで北東の地平線＝山の向こうから昇る。昇る前は見せない）。 */}
        <ellipse className="cw-moonrise" cx={110} cy={520} rx={170} ry={90} fill="url(#cw-moon-glow)" opacity={0} />
        <g className="cw-moon-show" opacity={0}>
          <StoryMoon p="cw" at="translate(110 600)" img={storyAsset("cold", "moon")} tint="#eef2fb" />
          {/* 第3次 3回目：7P の月の明暗だけを戻す層（灰色の濃淡。黄色の彩度は変えない）。同じ .cw-moon として一緒に動く。 */}
          <g className="cw-moon" transform="translate(110 600)">
            <image className="cw-moon-relief" href={A("relief-over")} x={-62 * 1.06} y={-62 * 1.06} width={62 * 2.12} height={62 * 2.12} preserveAspectRatio="xMidYMid slice" opacity={0} />
          </g>
        </g>
        <Distance />
        <SnowField />
        <MainBirch />
        <image href={A("mound")} x={176} y={684} width={86} height={28} />
        {/* 穴の中で丸くなるコガラ（5・8ページは目を閉じ、6ページは開く）。穴の口の形に切る。 */}
        <g clipPath="url(#cw-hole)">
          <g className="cw-fluff-closed cw-breath" opacity={0}>
            <image className="cw-puff" href={A("fluff-closed")} x={HOLE.x - FLUFF.w / 2} y={HOLE.y - FLUFF.h * 0.36} width={FLUFF.w} height={FLUFF.h} />
          </g>
          <g className="cw-fluff-open cw-breath" opacity={0}>
            <image href={A("fluff-open")} x={HOLE.x - FLUFF.w / 2} y={HOLE.y - FLUFF.h * 0.36} width={FLUFF.w} height={FLUFF.h} />
          </g>
        </g>
        {/* 8P の寄りで、穴の口と中で眠るコガラの絵（A-11、11/26 届いた）に溶けるように入れ替える。
            A-11 の穴の口（画素で中心 675,616、横の半径 203。2枚目の案、11/26 採用）を、幹の穴（HOLE）に合わせて置く。 */}
        <image
          className="cw-hole-sleep"
          href={A("hole-sleep")}
          x={HOLE.x - 675 * (HOLE.rx / 203)}
          y={HOLE.y - 616 * (HOLE.rx / 203)}
          width={1254 * (HOLE.rx / 203)}
          height={1254 * (HOLE.rx / 203)}
          opacity={0}
        />
        {/* 枝にとまるコガラ（2ページ） */}
        <g className="cw-perch cw-breath" opacity={0}>
          <image className="cw-hop" href={A("perch-warm")} x={PERCH_IMG.x} y={PERCH_IMG.y} width={PERCH_IMG.w} height={PERCH_IMG.h} />
        </g>
        {/* 幹のすきまに種をかくすコガラ（3ページ、c03c）：幹の左の縁につかまる。 */}
        <g className="cw-seed cw-breath" opacity={0}>
          <image href={A("cling-warm")} x={CLING.x} y={CLING.y} width={CLING.w} height={CLING.h} />
        </g>
        {/* 3P 接写案の仕上げ（11/26 22:36「大きな穴の存在感をわずかに抑える」）：穴の暗さと縁の明暗差だけを、樹皮の色でやわらげる。 */}
        <ellipse className="cw-hole-calm" cx={HOLE.x} cy={HOLE.y} rx={HOLE.rx * 1.9} ry={HOLE.ry * 1.9} fill="url(#cw-hole-calm-g)" opacity={0} />
        {/* 第3次 段階2（3P 接写案）：種をしまう樹皮の小さなすきま（大きな木の穴ではないことが絵で分かるように、細い裂け目）。 */}
        <g className="cw-crack" opacity={0}>
          <path d={`M${SEED.at[0] + 2} ${SEED.at[1] - 2.4} C ${SEED.at[0] + 5} ${SEED.at[1] - 1} ${SEED.at[0] + 7} ${SEED.at[1] + 1.2} ${SEED.at[0] + 9} ${SEED.at[1] + 3}`} stroke="#3a2a1f" strokeWidth={1.1} strokeLinecap="round" fill="none" opacity={0.85} />
          <path d={`M${SEED.at[0] + 2.6} ${SEED.at[1] - 1.6} C ${SEED.at[0] + 5.4} ${SEED.at[1] - 0.2} ${SEED.at[0] + 7.2} ${SEED.at[1] + 1.8} ${SEED.at[0] + 9} ${SEED.at[1] + 3.6}`} stroke="#f6eee4" strokeWidth={0.5} strokeLinecap="round" fill="none" opacity={0.8} />
          {/* 「べつのすきま」：少し下の、もう一つの小さな裂け目。 */}
          <g transform={`translate(${CRACK2[0] + 0.5} ${CRACK2[1] + 1})`}>
            <path d={`M${SEED.at[0] + 2} ${SEED.at[1] - 1.6} C ${SEED.at[0] + 4.5} ${SEED.at[1] - 0.6} ${SEED.at[0] + 6.4} ${SEED.at[1] + 0.8} ${SEED.at[0] + 8} ${SEED.at[1] + 2.2}`} stroke="#3a2a1f" strokeWidth={0.9} strokeLinecap="round" fill="none" opacity={0.8} />
          </g>
        </g>
        {/* 「ひとつぶ、またひとつぶ。」：くちばしの所から、種が一つずつ幹のすきまへ消える（2粒だけ）。 */}
        {[1, 2].map((k) => (
          <image key={k} className={`cw-seed${k}`} href={A("seed")} x={SEED.x} y={SEED.y} width={SEED.w} height={SEED.h} opacity={0} />
        ))}
        {/* 夜明けの枝でさえずるコガラ（9ページ、c07）。 */}
        <g className="cw-song cw-breath" opacity={0}>
          <image href={A("song")} x={SONG.x} y={SONG.y} width={SONG.w} height={SONG.h} />
        </g>
        {/* 「フィーチー、フィーチー。」で穴から飛び出し、枝へ（9ページ、c11）。 */}
        <image className="cw-fly" href={A("fly")} x={FLY.x} y={FLY.y} width={FLY.w} height={FLY.h} opacity={0} />
        {/* 木を沈める色（夕方は青いかげ、夜は紺）と、樹皮に当たる光（昼は低い日の暖色、夜は月の側の青白い光）：木の輪郭をそのまま塗る。 */}
        <Shade d={TRUNK_OUTLINE} />
        {(["sun", "moon", "dusk", "dawn"] as const).map((k) => (
          <path key={k} className={`cw-bark-${k}`} d={TRUNK_OUTLINE} fill={`url(#cw-bark-${k}-g)`} opacity={0} />
        ))}
        {/* 3P：種をしまう樹皮のすきまのまわりだけ、ほんのり暖色。 */}
        <ellipse className="cw-bark-seedwarm" cx={SEED.at[0] + 8} cy={SEED.at[1]} rx={16} ry={22} fill="url(#cw-warm-g)" opacity={0} />
        {/* 8ページ：月の光が穴の縁を、右から左へゆっくり移る（鳥の顔＝穴の口は照らさない）。霜が付く。 */}
        {(["r", "c", "l"] as const).map((k) => (
          <image key={k} className={`cw-rim-${k}`} href={A(`rim-${k}`)} x={HOLE.x - 32} y={HOLE.y - 34} width={64} height={68} opacity={0} />
        ))}
        <g className="cw-frost" opacity={0}>
          {/* 霜は穴の縁の上側に付いて動かない。丸い粒を一つずつ置かず、樹皮の凹凸に付いた小さな不規則な集まり（縁に沿って細長い欠片が
              2〜4個）。月の側（左上）は明るく、かげの側は暗く。穴の内側には置かない。 */}
          {FROST3.map(([a, d, rad, lit], i) => {
            const r = rand(200 + i);
            const cx = HOLE.x + Math.cos(a) * (HOLE.rx + d);
            const cy = HOLE.y + Math.sin(a) * (HOLE.ry + d);
            const deg = (a * 180) / Math.PI + 90; // 縁に沿う向き
            return (
              <g key={i} transform={`translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${deg.toFixed(1)})`} fill={lit ? "#e8eefb" : "#8f9bb8"} opacity={lit ? 0.8 : 0.5}>
                {Array.from({ length: 2 + (i % 3) }, (_, k) => (
                  <ellipse key={k} cx={(r() - 0.5) * 2.4} cy={(r() - 0.5) * 0.9} rx={rad * (0.6 + r() * 0.9)} ry={rad * (0.25 + r() * 0.3)} />
                ))}
              </g>
            );
          })}
        </g>
        {/* 8P の字が消えたあとの絵だけの時間に、月の光が穴の中まで届き、眠るコガラの顔と胸をやわらかく照らす（11/26 渡辺さん「光のマスク」）。
            青白い月の色にした A-11 を、顔の所だけやわらかく切った絵を重ねる。縁は上の光（.cw-rim-*）が照らす。 */}
        <g clipPath="url(#cw-hole)">
          <image className="cw-birdlight" href={A("birdlight")} x={HOLE.x - 15} y={HOLE.y - 15} width={30} height={30} opacity={0} />
          <ellipse className="cw-birdshade" cx={HOLE.x} cy={HOLE.y} rx={HOLE.rx} ry={HOLE.ry} fill="url(#cw-birdshade-g)" opacity={0} />
        </g>
        {/* 上の雪の枝（1・2ページの前景）。後半のページには残さない。 */}
        <g className="cw-bough">
          <image href={A("branch")} x={BRANCH.x} y={BRANCH.y} width={BRANCH.w} height={BRANCH.h} />
        </g>
      </g>
      {/* 空気感の光（c12。足し算の光を、白に近い色の透けた絵にした版）：はやい夕暮れと夜明けに、斜めにさす薄い光。 */}
      <image className="cw-air" href={A("air-over")} x={-110} y={-30} width={620} height={930} preserveAspectRatio="none" opacity={0} style={{ visibility: "hidden" }} />
      {/* 月明かりのもや（c12b、同じ作り）：6〜8ページ。月のある左上から穴の方へ下りる向きに、左右を反転して置く。 */}
      <image className="cw-moon-air" href={A("moon-air-over")} x={-110} y={-30} width={620} height={930} preserveAspectRatio="none" transform="matrix(-1 0 0 1 400 0)" opacity={0} style={{ visibility: "hidden" }} />
    </svg>
      {/* 画面の縁の暗さと、降る雪は、別の層に分ける：いつも動いている雪のために、止まっている世界まで描き直さない。 */}
      <div style={VIGNETTE} aria-hidden />
      <svg className="cw" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden data-over="" style={{ willChange: "transform" }}>
        <defs>
          <radialGradient id="cw-flake-g">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#ffffff" stopOpacity={0.85} />
            <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <g className="cw-snow">{flakes}</g>
      </svg>
    </>
  );
}

// ---- 動き（GSAP、型は最小限。BeaverWorld.tsx と同じ形） ---------------------------------------------

type Tween = {
  to: (...a: unknown[]) => Tween;
  fromTo: (...a: unknown[]) => Tween;
  set: (...a: unknown[]) => Tween;
};
type Loop = Tween & {
  play: () => unknown;
  pause: () => unknown;
  time: (t: number) => unknown;
};
type Gsap = {
  timeline: (o?: unknown) => Tween;
  utils: { toArray: <T>(s: string, el: Element) => T[] };
  set?: (targets: unknown, vars: Record<string, unknown>) => unknown;
};

/** 場面の動き（tl は COLD_BEATS 拍、スクロールに合わせる）と、くり返す動き（雪・呼吸・月の光）。 */
export function buildColdScene(gsap: Gsap, root: Element, tl: Tween, loops = true, cueAt: Record<number, number[]> = {}): Loop | null {
  // 描く負荷（#525 の iPhone 実機確認）：マスク・フィルター・重ね方（blend）を持つ層は、透明でも描き直される（Safari では
  // 視点が動くたびに全部）。見えない間は visibility: hidden にして描かせない（場面の動きは autoAlpha。0 で hidden になる）。
  gsap.set?.(root.querySelectorAll('[opacity="0"]'), { autoAlpha: 0 });
  buildBeats(tl, cueAt);
  return loops ? startLoops(gsap, root) : null;
}

function startLoops(gsap: Gsap, root: Element): Loop {
  const loop = gsap.timeline({ paused: true }) as Loop;
  const flakes = gsap.utils.toArray<Element>(".cw-flake", root);
  // 雪：まっすぐ静かに。
  loop.to(
    flakes,
    {
      y: 900,
      x: (i: number) => `+=${((i % 3) - 1) * 8}`,
      duration: (i: number, el: Element) => {
        const d = Number(el.getAttribute("data-depth"));
        return [20, 13, 8][d] + (i % 5);
      },
      ease: "none",
      stagger: { each: 0.5, repeat: -1 },
    },
    0,
  );
  // 呼吸（docs/moon-story.md「動き」）：止まっている姿は、数秒に一度、ごくわずかにふくらんで戻る。
  loop.to(
    ".cw-breath",
    { scaleY: 1.015, scaleX: 1.005, transformOrigin: "50% 100%", duration: 1.4, ease: "sine.inOut", yoyo: true, repeat: -1, repeatDelay: 1.8 },
    0,
  );
  loop.to(".cw-moon-glow", { opacity: 0.75, duration: 2.6, yoyo: true, repeat: -1, ease: "sine.inOut" }, 0);
  loop.time(40);
  return loop;
}

/** 各コマの動きは、そのコマの頭から 0.75 までに終える（docs/moon-story.md「動きの決まり」）。 */
function buildBeats(tl: Tween, cueAt: Record<number, number[]>) {
  // 秒で決める本では、ページ i の区間は前のページの止まる所（i − LEAD）から始まり、2P・3P の文はページの頭（整数の拍）より前に
  // 出はじめる。2P・3P の場面はその区間の頭から動かし、言葉の合図も区間の頭まで受け付ける（字より絵が遅れないように。PR #524 の
  // 独立レビュー）。4P から先は、文が出はじめるのがページの頭とほぼ同じなので、今までどおり整数の拍。
  const LEAD = COLD_LEAD;
  const P2 = 1 - LEAD + 0.01;
  const P3 = 2 - LEAD + 0.01;
  // 光は空中の帯やもやではなく、光を受けた世界（樹皮・雪面・羽毛）で描く。暖色は命と光を受ける所だけ：1P は低い日に面した樹皮、
  // 2P はコガラの胸と頬（鳥に付けた暖色）、3P は種をしまう樹皮のすきまのまわり。背景は冷たいまま。
  tl.set(".cw-bark-sun", { autoAlpha: 0.6 }, 0)
    .to(".cw-bark-sun", { autoAlpha: 0.12, duration: 0.3, ease: "sine.inOut" }, P2)
    .to(".cw-bark-sun", { autoAlpha: 0, duration: 0.3, ease: "sine.inOut" }, P3)
    .to(".cw-bark-seedwarm", { autoAlpha: 0.7, duration: 0.3, ease: "sine.inOut" }, P3 + 0.02)
    .to(".cw-bark-seedwarm", { autoAlpha: 0, duration: 0.3, ease: "sine.inOut" }, 3.0)
    // 4P はまだ夕方：地平線の近くに昼の光の名残（残照）、日の沈む左が明るく右の幹は青いかげ。5P で消えて、深い藍へ（夜への入口）。
    .to(".cw-afterglow", { autoAlpha: 1, duration: 0.6, ease: "sine.inOut" }, 3.05)
    .to(".cw-bark-dusk", { autoAlpha: 1, duration: 0.6, ease: "sine.inOut" }, 3.05)
    .to(".cw-bark-dusk", { autoAlpha: 0, duration: 0.5, ease: "sine.inOut" }, 4.02)
    .to(".cw-afterglow", { autoAlpha: 0, duration: 0.5, ease: "sine.inOut" }, 4.02)
    .to(".cw-sky-night", { autoAlpha: 0.5, duration: 0.5, ease: "sine.inOut" }, 4.02)
    .to(".cw-shade-dusk", { autoAlpha: 0.68, duration: 0.5, ease: "sine.inOut" }, 4.02);
  const move = (at: number, c: ReturnType<typeof cam>, duration = 0.75) => tl.to(".cw-camera", { ...c, duration, ease: "power2.inOut" }, at);
  /** 言葉の合図の拍（無いとき＝動きを減らす設定などは、決めた拍）。動きはそのコマの中（頭から 0.75 まで）に収める。 */
  const cue = (page: number, k: number, fallback: number) => {
    const v = cueAt[page]?.[k];
    return Math.min(page + 0.74, Math.max(page - LEAD, v != null && Number.isFinite(v) ? v : fallback));
  };
  // 視点の距離のリズム（物語の関心がどこへ向かうかで決める）：1 遠 → 2 中 → 3 近 → 4 遠 → 5 近 → 6 いちばん遠い → 7 見上げる →
  // 8 いちばん近い → 9 遠（世界へ戻る）。文の列は右に出るので、主役は左〜中央に置き、右に字の余白を作る（3P は字を左上に）。
  // 1 世界との出会い：少し寄った所から広く引き、シラカバは左の三分の一、地平線は低め。
  tl.fromTo(".cw-camera", { ...cam(200, 520, 1.3), svgOrigin: "200 430" }, { ...cam(292, 474, 0.8), duration: 0.75, ease: "power2.inOut" }, 0);
  // 「ながく」の字より先に、低い冬の日の、幹の長い影が雪の上に静かに現れる（伸ばさない）。夕暮れで消える。
  tl.fromTo(".cw-longshadow", { autoAlpha: 0 }, { autoAlpha: 0.9, duration: 0.15, ease: "sine.inOut" }, 0.02).to(".cw-longshadow", { autoAlpha: 0, duration: 0.3 }, 3.05);
  // 2 「ちょん、」「ちょん。」：雪の枝に寄り、コガラが出て、言葉の字が出るのに合わせて二回跳ねて枝の上へ。
  const hop = [cue(1, 0, 1.08), cue(1, 1, 1.2)];
  hop[1] = Math.max(hop[1], hop[0] + 0.05); // 二回目は一回目の跳ねが終わってから
  move(P2, cam(225, 545, 1.6))
    .set(".cw-hop", { x: -18, y: 0 }, P2)
    .to(".cw-perch", { autoAlpha: 1, duration: 0.03 }, Math.max(P2 + 0.01, hop[0] - 0.05));
  hop.forEach((t, k) =>
    tl
      .to(".cw-hop", { x: k === 0 ? -9 : 0, duration: 0.06, ease: "none" }, t)
      .to(".cw-hop", { keyframes: { y: [0, -7, 0] }, duration: 0.06, ease: "none" }, t),
  );
  // 3 営みの細部（接写）：くちばし・種・樹皮のすきま。字は左上。種をしまう動作は句点で完結し、句点まで止めず言葉の進行に合わせて進む：
  //  「木の皮のすきまに、」すきまに顔を近づける →「小さな種を、」くちばしが種を運ぶ →「ひとつ。」の句点でしまい終える →
  //  短い間 → 首を動かして次のすきまへ →「もうひとつ、」2つ目を運び →「べつのすきまに。」の句点でしまう（先が見えたまま残る）。
  //  大きな木の穴は、このページの間だけ明暗差をやわらげる（視線をくちばしと種へ）。
  const near = cue(2, 0, 2.06);
  const carry1 = Math.max(near + 0.02, cue(2, 1, 2.2));
  const tuck1 = Math.max(carry1 + 0.02, cue(2, 2, 2.3));
  const carry2 = Math.max(tuck1 + 0.04, cue(2, 3, 2.45));
  const tuck2 = Math.max(carry2 + 0.02, cue(2, 5, 2.6));
  const o = `${SEED.at[0]} ${SEED.at[1]}`;
  move(P3, cam(176, 590, 4.0))
    .to(".cw-perch", { autoAlpha: 0, duration: 0.04 }, P3 + 0.01)
    .to(".cw-seed", { autoAlpha: 1, duration: 0.06 }, Math.max(P3 + 0.02, near - 0.08))
    .to(".cw-crack", { autoAlpha: 1, duration: 0.1 }, P3 + 0.02)
    .to(".cw-hole-calm", { autoAlpha: 1, duration: 0.2 }, P3)
    .to(".cw-seed", { x: 1.2, duration: carry1 - near, ease: "sine.inOut" }, near)
    .fromTo(".cw-seed1", { autoAlpha: 0, x: 0, y: 0, scale: 1 }, { autoAlpha: 1, duration: 0.01 }, carry1)
    .to(".cw-seed1", { x: 5, scale: 0.55, svgOrigin: o, duration: tuck1 + 0.02 - carry1, ease: "sine.in" }, carry1)
    .to(".cw-seed1", { autoAlpha: 0, duration: 0.01 }, tuck1 + 0.02)
    .to(".cw-seed", { x: 0.6, y: CRACK2[1], duration: Math.max(0.01, carry2 - tuck1 - 0.04), ease: "sine.inOut" }, tuck1 + 0.03)
    .fromTo(".cw-seed2", { autoAlpha: 0, x: 0, y: CRACK2[1], scale: 1 }, { autoAlpha: 1, duration: 0.01 }, carry2)
    .to(".cw-seed2", { x: 5 + CRACK2[0], y: CRACK2[1] + 1, scale: 0.55, svgOrigin: o, duration: tuck2 + 0.02 - carry2, ease: "sine.in" }, carry2)
    .to(".cw-seed", { x: 0, y: 0, duration: 0.05 }, 3.0)
    .to(".cw-seed2", { autoAlpha: 0, duration: 0.05 }, 3.0)
    .to(".cw-crack", { autoAlpha: 0, duration: 0.1 }, 3.0)
    .to(".cw-hole-calm", { autoAlpha: 0, duration: 0.2 }, 3.0);
  // 星：満月の夜なので少数だけ、時間の経過を表す。4P 夕暮れに明るい星がわずか → 5P 少し増える → 6P 月から離れた空に控えめに →
  // 7P 少なく → 8P ほとんど無し → 9P 朝に溶ける。
  tl.to(".cw-stars3-b", { autoAlpha: 0.55, duration: 0.5 }, 3.2)
    .to(".cw-stars3-b", { autoAlpha: 0.85, duration: 0.4 }, 4.05)
    .to(".cw-stars3-d", { autoAlpha: 0.4, duration: 0.4 }, 4.05)
    .to(".cw-stars3-d", { autoAlpha: 0.8, duration: 0.4 }, 5.05)
    .to([".cw-stars3-b", ".cw-stars3-d"], { autoAlpha: 0.45, duration: 0.4 }, 6.05)
    .to([".cw-stars3-b", ".cw-stars3-d"], { autoAlpha: 0.08, duration: 0.4 }, 7.05);
  // 4 はやい夕暮れ：引いて空を広く。空と雪が青いかげへ。「ひゅう、」で枝が揺れ、雪が流れる。
  const gust = cue(3, 0, 3.46);
  move(3, cam(200, 470, 1.0))
    .to(".cw-seed", { autoAlpha: 0, duration: 0.05 }, 3.0)
    .to(".cw-sky-dusk", { autoAlpha: 1, duration: 0.6, ease: "sine.inOut" }, 3.05)
    .to(".cw-shade-dusk", { autoAlpha: 0.36, duration: 0.6, ease: "sine.inOut" }, 3.05)
    // 上の空が隠しきった空は、描かない（空は画面いっぱいの面なので、重ねた枚数だけ重い）。
    .set(".cw-sky-day", { autoAlpha: 0 }, 3.66)
    .to(".cw-bough", { autoAlpha: 0, duration: 0.4 }, 3.1)
    .to(".cw-air", { autoAlpha: 0.3, duration: 0.6, ease: "sine.inOut" }, 3.1)
    .to(".cw-sway", { keyframes: { rotate: [0, -3, 1.5, -0.8, 0] }, svgOrigin: `${BIRCH.x - BIRCH.w / 2 + 8} 600`, duration: 0.26, ease: "sine.inOut" }, gust)
    .to(".cw-snow", { keyframes: { x: [0, -26, 0] }, duration: 0.26, ease: "sine.inOut" }, gust);
  // 5 木の穴へ：穴に寄る。穴の中で丸くなり、「ふっくら」で羽をふくらませる。
  move(4, cam(HOLE.x + 10, HOLE.y + 30, 2.1))
    .to(".cw-fluff-closed", { autoAlpha: 1, duration: 0.08 }, 4.05)
    .to(".cw-puff", { keyframes: { scale: [0.9, 1.06, 1] }, svgOrigin: `${HOLE.x} ${HOLE.y + 10}`, duration: 0.22, ease: "sine.out" }, cue(4, 0, 4.36));
  // 6 広い世界と月：いちばん遠くまで引き（地平線は下の三分の一、シラカバは右）、雪の明るさ → 月の出現 → 最後の言葉、の順。
  //  北東の空がわずかに明るむ →「雪の野原が、」で雪面がほのかに光りはじめる →「ほのかに光りはじめます。」のあと、月の縁が山の
  //  向こうに出て昇りはじめる →「山のむこうから、」→ 昇りきって「まあるい、冬の月。」。月が出る前に雪原を直接照らさない。
  const lit = cue(5, 0, 5.26);
  const full = Math.max(lit + 0.1, cue(5, 3, 5.55));
  const rise0 = Math.max(lit + 0.04, cue(5, 2, 5.45) - 0.09);
  tl.to(".cw-camera", { ...cam(118, 372, 0.7), duration: 0.7, ease: "sine.inOut" }, 5)
    .to(".cw-sky-night", { autoAlpha: 1, duration: 0.4, ease: "sine.inOut" }, 5)
    .to(".cw-shade-night", { autoAlpha: 0.8, duration: 0.4, ease: "sine.inOut" }, 5)
    .to(".cw-shade-dusk", { autoAlpha: 0, duration: 0.4 }, 5.05)
    .set(".cw-sky-dusk", { autoAlpha: 0 }, 5.41)
    .to(".cw-air", { autoAlpha: 0, duration: 0.3 }, 5)
    .to(".cw-moonrise", { autoAlpha: 1, duration: 0.14, ease: "sine.in" }, 5.02)
    .to(".cw-moon-show", { autoAlpha: 1, duration: 0.03 }, rise0)
    .to(".cw-moon", { attr: { transform: "translate(110 420)" }, duration: full + 0.03 - rise0, ease: "sine.out" }, rise0 + 0.01)
    .to(".cw-moon-air", { autoAlpha: 0.16, duration: 0.3, ease: "sine.in" }, full)
    .to(".cw-fluff-closed", { autoAlpha: 0, duration: 0.05 }, lit - 0.08)
    .to(".cw-fluff-open", { autoAlpha: 1, duration: 0.05 }, lit - 0.06)
    // 雪面は月が昇るにつれて明るむ（ほのか → 月が出てから）。樹皮の月の側に光。
    .to(".cw-snowlit", { autoAlpha: 0.22, duration: 0.25, ease: "sine.inOut" }, lit)
    .to(".cw-snowlit", { autoAlpha: 0.5, duration: 0.3, ease: "sine.inOut" }, full)
    .to(".cw-bark-moon", { autoAlpha: 0.3, duration: 0.3, ease: "sine.inOut" }, full)
    // 月の色は高さで変える：6P 昇る月＝淡い金 → 7P 高い冬の満月＝象牙に近い淡い金（彩度は落とし、月面の明暗だけ少し戻す）→ 9P 白。
    .set(".cw-moon-tint", { attr: { fill: "#f4eddc" }, autoAlpha: 0.3 }, 5)
    .to(".cw-moon-tint", { autoAlpha: 0.45, duration: 0.6, ease: "sine.inOut" }, 6.05)
    .to(".cw-moon-relief", { autoAlpha: 0.4, duration: 0.6, ease: "sine.inOut" }, 6.05)
    .to(".cw-moon-relief", { autoAlpha: 0, duration: 0.3 }, 7.4)
    .set(".cw-moon-tint", { attr: { fill: "#eef2fb" } }, 7.7);
  // 7 天へ向かう視線：区間の前半でゆっくり見上げ（地平線は画面の下の端へ、二股の枝が上へ伸びる）、あとは止まる。月は東から南へ、
  // 二股の枝の間（V の中）の高い所へ、「高く」の字に合わせてぐっと昇る（拡大しない）。文の列が右にあるので、V を左寄りに。
  // 背の低い画面（高さ 640px 未満）では、昇りきった月が上の操作ボタンにかからないよう、もう少し見上げる。
  const high = Math.min(6.5, Math.max(6.12, cue(6, 0, 6.3)));
  const short = typeof window !== "undefined" && window.innerHeight < 640;
  tl.to(".cw-camera", { ...cam(252, short ? 190 : 222, 0.9), duration: 0.5, ease: "sine.inOut" }, 6.02)
    .to(".cw-moonrise", { autoAlpha: 0, duration: 0.3 }, 6.02)
    .to(".cw-moon", { attr: { transform: "translate(128 230)" }, duration: high - 6.02, ease: "sine.inOut" }, 6.02)
    .to(".cw-moon", { attr: { transform: "translate(194 -26)" }, duration: 6.74 - high, ease: "power2.out" }, high)
    .to(".cw-fluff-open", { autoAlpha: 0, duration: 0.05 }, 6.1)
    .to(".cw-fluff-closed", { autoAlpha: 1, duration: 0.05 }, 6.12)
    // 月に面した枝と樹皮の明暗をはっきり、雪面も明るく。
    .to(".cw-bark-moon", { autoAlpha: 0.5, duration: 0.4, ease: "sine.inOut" }, 6.15)
    .to(".cw-snowlit", { autoAlpha: 0.55, duration: 0.4 }, 6.15);
  // 8 生命の静けさ：雪の森を遠くに見たまま「ながい、」…（約 3 秒の沈黙）…「ながい夜。」を読み、ゆっくり眠るコガラへいちばん近く
  // 寄る（穴は左、右は夜の暗い余白）。言葉はこの一文だけ。文が消えたあとの約 7 秒は、光の移りで時間を見せる：
  //   0〜2 秒 夜の暗さのまま、穴の縁を月光が移る → 2〜5 秒 寝顔に光が届く（背景はまだ暗い）→ 5〜7 秒 夜明けがはじまる。
  // 8P の区間は拍 6.78〜7.78（MoonStory の segBeat、BEAT_REST 0.78）。区間の終わり 7.78 で文が消えはじめる。そこから 9P の
  // 「フィーチー」までは、8P の消える秒＋絵だけの秒＋ 9P の絵が先の秒（SLEEP_TIMES）で、一定の速さで運ぶので秒は拍に比例する。
  const end8 = 7.78;
  const fly = cue(8, 0, 8.14);
  const T = SLEEP_TIMES;
  const span = (fly - end8) / (T.fade8 + T.picture8 + T.intro9); // 1 秒あたりの拍
  const dawn = fly - T.intro9 * span; // 9P の絵が先の頭（夜明けの本番）
  const ps = (sec: number) => end8 + (T.fade8 + sec) * span; // 8P の絵だけの時間の頭からの秒
  const lit8 = ps(1.6);
  const peak = ps(5.0);
  const rim = Math.max(0.05, ps(2.2) - 7.5);
  move(7, cam(200, 440, 1.0), 0.2)
    .to(".cw-camera", { ...cam(HOLE.x + 22, HOLE.y + 6, 3.6), duration: 0.5, ease: "sine.inOut" }, 7.22)
    .to(".cw-moon", { attr: { transform: "translate(-120 300)" }, duration: 0.6 }, 7.05)
    // 降る雪を控えめに（眠る姿を飾らない）。樹皮と雪面の月明かりは少し落とす（月は西へ）。
    .to(".cw-snow", { autoAlpha: 0.55, duration: 0.3 }, 7.05)
    .to(".cw-bark-moon", { autoAlpha: 0.16, duration: 0.3 }, 7.05)
    .to(".cw-snowlit", { autoAlpha: 0.3, duration: 0.3 }, 7.05)
    // 寄った所で、穴の口と中で眠るコガラの絵（A-11）に溶けるように入れ替える。霜が付く。
    .to(".cw-hole-sleep", { autoAlpha: 1, duration: 0.3, ease: "sine.inOut" }, 7.4)
    .to(".cw-frost", { autoAlpha: 0.9, duration: 0.3 }, 7.42)
    // 穴の縁の光：右 → 上下 → 左の順に、重なりながら移る。
    .to(".cw-rim-r", { autoAlpha: 0.14, duration: rim * 0.4, ease: "sine.inOut" }, 7.5)
    .to(".cw-rim-r", { autoAlpha: 0, duration: rim * 0.35, ease: "sine.inOut" }, 7.5 + rim * 0.4)
    .to(".cw-rim-c", { autoAlpha: 0.16, duration: rim * 0.35, ease: "sine.inOut" }, 7.5 + rim * 0.3)
    .to(".cw-rim-c", { autoAlpha: 0, duration: rim * 0.35, ease: "sine.inOut" }, 7.5 + rim * 0.65)
    .to(".cw-rim-l", { autoAlpha: 0.2, duration: rim * 0.4, ease: "sine.inOut" }, 7.5 + rim * 0.6)
    .fromTo(".cw-birdlight", { autoAlpha: 0 }, { autoAlpha: 1, duration: peak - lit8, ease: "sine.inOut" }, lit8)
    .fromTo(".cw-birdshade", { autoAlpha: 0 }, { autoAlpha: 1, duration: peak - lit8, ease: "sine.inOut" }, lit8)
    // 夜明けのはじまり（5 秒から）：空がわずかに白みはじめる。9P の頭からの夜明けにそのまま続く。
    .to(".cw-sky-dawn", { autoAlpha: 0.3, duration: (dawn - ps(5.0)) * 0.98, ease: "sine.in" }, ps(5.0))
    .to(".cw-shade-night", { autoAlpha: 0.62, duration: (dawn - ps(5.0)) * 0.98, ease: "sine.in" }, ps(5.0));
  // 9 世界へ戻る：夜の近景から朝の遠景へ（9P の絵が先 intro の中で、この順に重ねる）。空が少しずつ明るむ → 月光の青白さが
  // 薄れる → 視点がゆっくり遠ざかる →「フィーチー」でコガラが穴から出て枝へ →「もう、朝。」→ 西へ向く（月が動いたのでなく
  // 見る向きが変わった。1P より少し広く引く）→「西の空には、まだ、白い月。」→ 本文が消えて朝の世界を眺める間 → 作品名。
  // 月は最後まで消さない。朝の色は 1P に戻さず、空の下・雪面の反射・シラカバの光を受ける側（東）に、ごく淡い桃色。
  const at = (sec: number) => fly - (T.intro9 - sec) * span; // 9P の intro の頭からの秒
  const dur = (sec: number) => Math.max(0.002, sec * span);
  const west = cue(8, 2, 8.74);
  const turn = Math.max(fly + 0.17, west - 0.11);
  const title = cue(8, 3, 8.6);
  tl.set(".cw-sky-dusk", { autoAlpha: 1 }, at(0)) // 夜の空が薄れる間だけ、下の空を戻す
    .set(".cw-sky-dusk", { autoAlpha: 0 }, at(3.3))
    .to(".cw-sky-dawn", { autoAlpha: 1, duration: dur(3.2), ease: "sine.inOut" }, at(0))
    .to(".cw-sky-night", { autoAlpha: 0, duration: dur(3.2), ease: "sine.inOut" }, at(0))
    .to(".cw-shade-night", { autoAlpha: 0.08, duration: dur(3.4), ease: "sine.inOut" }, at(0.2))
    .to([".cw-stars3-b", ".cw-stars3-d"], { autoAlpha: 0, duration: dur(2.4) }, at(0.3))
    .to(".cw-trunk-dawn", { autoAlpha: 1, duration: dur(3.0), ease: "sine.inOut" }, at(0.6))
    // 穴の中の光は、視点が動きだす前に消しきって描かないようにする（autoAlpha、描く負荷）。
    .to(".cw-birdlight", { autoAlpha: 0, duration: dur(1.0), ease: "sine.inOut" }, at(0.6))
    .to(".cw-birdshade", { autoAlpha: 0, duration: dur(1.0) }, at(0.6))
    .to(".cw-rim-l", { autoAlpha: 0, duration: dur(1.4), ease: "sine.inOut" }, at(0.6))
    .to(".cw-moon-air", { autoAlpha: 0, duration: dur(2.0) }, at(0.6))
    .to([".cw-bark-moon", ".cw-snowlit"], { autoAlpha: 0, duration: dur(2.0) }, at(0.6))
    .to(".cw-dawnglow", { autoAlpha: 1, duration: dur(3.0), ease: "sine.inOut" }, at(0.6))
    .to(".cw-snowpink", { autoAlpha: 0.32, duration: dur(3.0), ease: "sine.inOut" }, at(0.8))
    .to(".cw-bark-dawn", { autoAlpha: 0.55, duration: dur(3.0), ease: "sine.inOut" }, at(0.8))
    .to(".cw-frost", { autoAlpha: 0.4, duration: dur(2.0) }, at(0.8))
    .to(".cw-snow", { autoAlpha: 1, duration: dur(2.0) }, at(1.0))
    .to(".cw-air", { autoAlpha: 0.4, duration: dur(2.4), ease: "sine.inOut" }, at(1.2))
    .set(".cw-moon", { attr: { transform: "translate(64 400) scale(0.5)" } }, at(1.4))
    .set(".cw-moon-tint", { autoAlpha: 0.86 }, at(1.4))
    .to(".cw-mist", { autoAlpha: 0.45, duration: dur(2.4), ease: "sine.inOut" }, at(1.6))
    // 視点がゆっくり遠ざかる。寄りの絵（A-11）は離れはじめてから今の幹へ戻す。
    .to(".cw-camera", { ...cam(270, 540, 1.3), duration: dur(2.6), ease: "sine.inOut" }, at(1.7))
    .to(".cw-hole-sleep", { autoAlpha: 0, duration: dur(0.8), ease: "sine.inOut" }, at(1.8))
    .to(".cw-fluff-closed", { autoAlpha: 0, duration: 0.02 }, fly)
    .to(".cw-fly", { autoAlpha: 1, duration: 0.02 }, fly)
    .to(".cw-fly", { x: -108, duration: 0.12, ease: "sine.inOut" }, fly + 0.01)
    .to(".cw-fly", { keyframes: { y: [0, -22, 30] }, duration: 0.12, ease: "sine.inOut" }, fly + 0.01)
    .to(".cw-song", { autoAlpha: 1, duration: 0.03 }, fly + 0.12)
    .to(".cw-fly", { autoAlpha: 0, duration: 0.03 }, fly + 0.14);
  // 枝にとまったら少し止まり（「もう、朝。」を止まった絵で読む）、「西の空」の前に西へ向く（短い静止で余韻を作る）。
  move(turn, cam(185, 470, 0.75), Math.min(0.1, 8.75 - turn));
  // 本文が消えて朝の世界を眺める間に、空がもう一段明るむ（月を消すのでなく、空が明るんで月の明暗差が相対的に弱まる）。作品名のあとも続く。
  tl.to(".cw-sky-morning", { autoAlpha: 0.85, duration: Math.max(0.05, 8.74 - (title - 0.14)), ease: "sine.inOut" }, title - 0.14);
}
