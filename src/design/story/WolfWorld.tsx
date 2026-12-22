// ウルフムーンの絵本の世界（Project「ウルフムーン_絵コンテと本文」v0.4、承認B 2026-12-20・承認C 12-22）。
//   1 昼の雪の谷（南向き、遠景）→ 2 若いオオカミが雪をほる（近景）→ 3 夕ぐれの斜面をのぼって尾根へ、むこうに月（北東）→
//   4 宵の尾根で声が重なって、やむ（中景、東寄り）→ 5 夜更けの谷。2 頭に寄り、文が消えてから引く（案②、12/22 決定）。
// この作品で守ること：
//   ・月と遠吠えに因果を持たせない。3 ページ（月が見えてくる）では誰も頭を上げず、4 ページでは月は動かず、明るさも変えない。
//     オオカミは右を向き、月は左の空に置く（視線の先に月が無い）。
//   ・3 ページの月は昇らせない。見る位置が尾根の上へ出て、隠れていた月が見えてくる。
//   ・声は 4 ページの中で始まって終わる。頭を下ろすのは一頭ずつで、作品名が消えるのを待たない。
// 谷と尾根は、既刊と同じ平たい面で描く（wolfLand.tsx）。オオカミの夕・夜の色は、絵に焼いた版を溶かして替える（storyAssets.ts の tone）。
import type { ReactElement } from "react";
import { cssSky, MoonDefs, rand, SkyGradient as Sky, STORY_H as H, STORY_W as W, StoryMoon } from "./parts";
import { storyAsset } from "./storyAssets";
import { WOLF_TIMES as T } from "./wolfDirection";
import { LandDefs, RidgeSnow, ValleyFar, ValleySnow } from "./wolfLand";

/** 物語の一文の数（場面の数）。 */
export const WOLF_BEATS = 5;

/** 言葉の合図（ページ → 動きを合わせる言葉、本文に出る順）。 */
export const WOLF_CUES: Record<number, string[]> = {
  0: ["雪の谷", "オオカミ"],
  1: ["ざく", "ざく", "わかい", "鼻の先"],
  2: ["群れは", "そのむこう"],
  3: ["なかま", "ひとつ", "またひとつ", "わかい", "ウルフ"],
  4: ["夜は", "わかい", "まるく"],
};

const A = (name: string) => storyAsset("wolf", name);

const SKY = {
  day: ["#6f98cf", "#9dbde2", "#cfdff0", "#f1ece2"],
  dusk: ["#1f2b5e", "#414a86", "#8d749f", "#e2ad97"],
  eve: ["#0f1c48", "#1d2f66", "#38508a", "#6c7fae"],
  night: ["#060d26", "#0c1a42", "#1c3166", "#2f4a82"],
};
export const WOLF_SKY = cssSky(SKY.day);

type Wolf = "a" | "b" | "c" | "d" | "e" | "f";
/** 眠る 4 頭の接地の点（1・5 ページで同じ。間をあけて、それぞれに）。flip は左右を返す。 */
const SLEEPERS: { k: Wolf; x: number; y: number; flip?: boolean }[] = [
  { k: "c", x: 262, y: 672 },
  { k: "d", x: 70, y: 677 },
  { k: "e", x: 330, y: 690, flip: true },
  { k: "f", x: 296, y: 723 },
];
/** 昼の a と b、夜に寄りそう 2 頭。 */
const REST_A = { x: 124, y: 716 };
const REST_B = { x: 186, y: 696 };
const PAIR = { x: 166, y: 708 };
/** 雪をほる a の後ろ足（3 枚の絵で同じ点に置く）。 */
const DIG = { x: 118, y: 716, unit: 72 / 1612 };
const DIG_POSES = [
  { name: "dig", w: 1612, h: 915, foot: [301, 825] },
  { name: "bury", w: 1686, h: 994, foot: [318, 937] },
  { name: "lift", w: 1500, h: 1086, foot: [288, 1026] },
] as const;

/** 尾根の 6 頭：左から並ぶ順、接地の点、絵の中の足の高さ（feet.csv の平均）、口の位置（遠吠えの絵、px）。 */
const RIDGE: { k: Wolf; x: number; y: number; foot: number; walkFoot: number; mouth: [number, number] }[] = [
  { k: "e", x: 46, y: 577, foot: 1349, walkFoot: 989, mouth: [1575, 262] },
  { k: "d", x: 176, y: 570, foot: 1290, walkFoot: 946, mouth: [1098, 262] },
  { k: "f", x: 290, y: 571, foot: 1230, walkFoot: 936, mouth: [1068, 290] },
  { k: "b", x: 112, y: 584, foot: 1377, walkFoot: 989, mouth: [1580, 232] },
  { k: "c", x: 230, y: 583, foot: 1370, walkFoot: 986, mouth: [1580, 276] },
  { k: "a", x: 344, y: 585, foot: 1303, walkFoot: 1008, mouth: [1522, 262] },
];
/** 頭を上げる順（b が最初、a は誰にも促されず最後）と、下ろす順（一頭ずつずらす）。 */
export const HOWL_ORDER: Wolf[] = ["b", "e", "d", "c", "f", "a"];
export const LOWER_ORDER: Wolf[] = ["d", "e", "c", "f", "b", "a"];
/** 頭を下ろす時刻：若いオオカミが加わる言葉（「わかい」）からの秒。間は不ぞろいに。作品名の出る時刻からは数えない。 */
const LOWER_AT = [9.2, 9.8, 10.5, 10.8, 11.5, 11.9];
const STAND_W = 74;
const WALK_W = 72;

/** 月の置き場所（向きと時刻から）：3 尾根のすぐ上（北東の低い空）、4 東寄りの空、5 南の高い空。どれも画面の左。 */
const MOON_AT = { ridge: "translate(64 492) scale(0.42)", eve: "translate(74 238) scale(0.42)", night: (cut: number) => `translate(100 ${158 + Math.max(0, cut - 43)}) scale(0.52)` };

function Shadow({ x, y, w, id }: { x: number; y: number; w: number; id: string }): ReactElement {
  return <ellipse cx={x} cy={y - w * 0.02} rx={w * 0.52} ry={w * 0.085} fill={`url(#${id})`} />;
}

function Sleeper({ k, x, y, flip, night }: { k: Wolf; x: number; y: number; flip?: boolean; night?: boolean }): ReactElement {
  const w = 47;
  return (
    <g>
      <Shadow x={x} y={y} w={w * 0.9} id={night ? "ww-shade-n" : "ww-shade-d"} />
      <g transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`}>
        <g className="ww-breath">
          <image href={A(night ? `rest-${k}-night` : `rest-${k}`)} x={-w / 2} y={(-w * 1004) / 1536} width={w} height={(w * 1080) / 1536} />
        </g>
      </g>
    </g>
  );
}

/** 谷（昼か夜の版）。奥・中・手前の層は、カメラの動きの割合を変えて奥行きを出す（layers の d）。 */
function Valley({ night }: { night?: boolean }): ReactElement {
  const v = night ? "-night" : "";
  const c = night ? "ww-vn" : "ww-vd";
  const t = night ? "night" : "day";
  return (
    <g className={c} opacity={night ? 0 : 1}>
      <g className="ww-l-far">
        <ValleyFar t={t} />
      </g>
      <g className="ww-l-mid">
        <ValleySnow t={t} />
        {!night && SLEEPERS.map((s) => <Sleeper key={s.k} {...s} />)}
        {night ? (
          <g>
            {SLEEPERS.map((s) => (
              <Sleeper key={s.k} {...s} night />
            ))}
            <Shadow x={PAIR.x} y={PAIR.y} w={80} id="ww-shade-n" />
            <g className="ww-breath" data-wolf-pair="">
              <image href={A("pair-night")} x={PAIR.x - 42.5} y={PAIR.y - (85 * 858) / 1834} width={85} height={(85 * 913) / 1834} />
            </g>
          </g>
        ) : (
          <>
            <Sleeper k="b" {...REST_B} />
            <g className="ww-rest-a">
              <Sleeper k="a" {...REST_A} />
            </g>
            <g className="ww-digger" opacity={0}>
              <Shadow x={DIG.x + 22} y={DIG.y + 1} w={64} id="ww-shade-d" />
              <g className="ww-dig-move">
                {DIG_POSES.map((p, i) => (
                  <image
                    key={p.name}
                    className={`ww-${p.name}`}
                    href={A(p.name)}
                    x={DIG.x - p.foot[0] * DIG.unit}
                    y={DIG.y - p.foot[1] * DIG.unit}
                    width={p.w * DIG.unit}
                    height={p.h * DIG.unit}
                    opacity={i ? 0 : 1}
                  />
                ))}
              </g>
              {/* 顔を上げたとき、鼻先からこぼれる雪（まっ白）。 */}
              {[[162.6, 686.5, 0.95], [164.8, 687.4, 0.7], [161, 688.2, 0.6]].map(([x, y, q], i) => (
                <circle key={i} className="ww-crumb" cx={x} cy={y} r={q} fill="#ffffff" opacity={0} />
              ))}
            </g>
          </>
        )}
      </g>
      <g className="ww-l-near">
        <image href={A(`grass${v}`)} x={-60} y={598} width={800} height={266.7} />
      </g>
    </g>
  );
}

/** 尾根（夕ぐれと宵で同じ絵。色だけ替える）と 6 頭。 */
function Ridge(): ReactElement {
  return (
    <g className="ww-ridge" opacity={0}>
      <g className="ww-l-ridge">
        <g className="ww-climb"><g className="ww-crest">
          <g className="ww-ridge-dusk"><RidgeSnow t="dusk" /></g>
          <g className="ww-ridge-eve" opacity={0}><RidgeSnow t="eve" /></g>
          <g className="ww-walkers" opacity={0}>
            <g className="ww-walk">
              {RIDGE.map((r) => (
                <g key={r.k} className={`ww-go-${r.k}`} data-wolf-walk={r.k}><g className="ww-step">
                  <Shadow x={r.x} y={r.y} w={56} id="ww-shade-n" />
                  <image href={A(`walk-${r.k}`)} x={r.x - WALK_W / 2} y={r.y - (WALK_W * r.walkFoot) / 1536} width={WALK_W} height={(WALK_W * 1080) / 1536} />
                </g></g>
              ))}
            </g>
          </g>
          <g className="ww-standers" opacity={0}>
            {RIDGE.map((r) => {
              const u = STAND_W / 1700;
              // 斜め前を向く d・f は、絵の中で左に寄っているので、体の真ん中で置く。
              const x0 = r.x - (r.k === "d" ? 660 : r.k === "f" ? 680 : 850) * u;
              const y0 = r.y - r.foot * u;
              const img = (p: "stand" | "howl") => (
                <image className={`ww-${p}-${r.k}`} href={A(`${p}-${r.k}`)} x={x0} y={y0} width={STAND_W} height={1500 * u} opacity={p === "howl" ? 0 : 1} />
              );
              return (
                <g key={r.k} className={`ww-at-${r.k}`} data-wolf-stand={r.k} opacity={0}>
                  <Shadow x={r.x} y={r.y} w={r.k === "d" || r.k === "f" ? 34 : 56} id="ww-shade-n" />
                  {img("stand")}
                  {img("howl")}
                  {/* 白い息：口の先で広がって消える（音の形にしない。月へのばさない）。 */}
                  <ellipse className={`ww-puff-${r.k}`} cx={x0 + r.mouth[0] * u + 3} cy={y0 + r.mouth[1] * u - 2} rx={5} ry={3.4} fill="url(#ww-puff)" opacity={0} />
                </g>
              );
            })}
          </g>
        </g></g>
      </g>
    </g>
  );
}

/** 絵本の世界の SVG（スクロールの場面は buildWolfScene が動かす）。 */
export function WolfWorld(): ReactElement {
  const r = rand(61);
  const flakes = Array.from({ length: 34 }, (_, i) => {
    const depth = i % 3;
    return (
      <circle key={i} className="ww-flake" data-depth={depth} cx={r() * 440 - 20} cy={r() * -860} r={[0.8, 1.2, 1.8][depth]} fill="#ffffff" fillOpacity={[0.4, 0.55, 0.7][depth]} />
    );
  });
  const sky = (k: keyof typeof SKY) => (
    <rect className={`ww-sky-${k}`} x={-300} y={-100} width={W + 600} height={H + 100} fill={`url(#ww-sky-${k})`} opacity={k === "day" ? 1 : 0} />
  );
  const starsOf = (n: number, seed: number) => {
    const q = rand(seed);
    return Array.from({ length: n }, (_, i) => <circle key={i} cx={q() * 400} cy={q() * 470} r={0.5 + q() * 0.8} fill="#e6ecff" fillOpacity={0.35 + q() * 0.55} />);
  };
  const soft = (id: string, color: string, o: number) => (
    <radialGradient id={id}>
      <stop offset="0" stopColor={color} stopOpacity={o} />
      <stop offset="1" stopColor={color} stopOpacity={0} />
    </radialGradient>
  );
  return (
    <svg className="ww" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        {(Object.keys(SKY) as (keyof typeof SKY)[]).map((k) => (
          <Sky key={k} id={`ww-sky-${k}`} c={SKY[k]} />
        ))}
        <MoonDefs p="ww" />
        <LandDefs />
        {soft("ww-shade-d", "#5d6fae", 0.55)}
        {soft("ww-shade-n", "#16204e", 0.7)}
        {soft("ww-puff", "#eef2ff", 0.85)}
      </defs>
      {sky("day")}
      {sky("dusk")}
      {sky("eve")}
      {sky("night")}
      <g>
        <g className="ww-stars-a" opacity={0}>{starsOf(10, 5)}</g>
        <g className="ww-stars-b" opacity={0}>{starsOf(34, 17)}</g>
        <g className="ww-moon-show" opacity={0}>
          <StoryMoon p="ww" at={MOON_AT.ridge} img={A("moon")} tint="#eef2fb" />
        </g>
      </g>
      <Valley />
      <Ridge />
      <Valley night />
      <g className="ww-snow">{flakes}</g>
    </svg>
  );
}

/** 本のページの窓の絵（昼の雪の谷）。 */
export function WolfWindow(): ReactElement {
  return (
    <svg className="bk-window-art" viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <Sky id="wkw-sky" c={SKY.day} />
        <LandDefs />
      </defs>
      <rect width={200} height={240} fill="url(#wkw-sky)" />
      <g transform="translate(-10 -146) scale(0.52)">
        <ValleyFar t="day" />
        <ValleySnow t="day" />
      </g>
    </svg>
  );
}

/** 表紙の真ん中の絵：雪の丘と大きな満月、横を向いて立つ若いオオカミ（月を見ていない、口を閉じた姿）。 */
export function WolfCoverArt(): ReactElement {
  return (
    <svg className="bca" viewBox="0 0 300 260" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <MoonDefs p="wca" />
        <LandDefs />
        <radialGradient id="wca-fade" cx="0.5" cy="0.5" r="0.62">
          <stop offset="0.72" stopColor="#ffffff" />
          <stop offset="1" stopColor="#000000" />
        </radialGradient>
        <mask id="wca-mask">
          <rect width={300} height={260} fill="url(#wca-fade)" />
        </mask>
      </defs>
      <g mask="url(#wca-mask)">
        <circle cx={132} cy={92} r={150} fill="url(#wca-moon-glow)" />
        <image href={A("moon")} x={76} y={36} width={112} height={112} />
        <g transform="translate(-10 -260) scale(0.72)">
          <ValleyFar t="eve" />
        </g>
        <g transform="translate(-20 -232) scale(0.76)">
          <RidgeSnow t="eve" />
        </g>
        <image href={A("stand-a")} x={112} y={118} width={118} height={104} />
      </g>
    </svg>
  );
}

/** 紙のページの下の淡い絵（セピア）：名前の由来は尾根に立つ群れ、自然と科学は眠るオオカミ。 */
export function WolfPaperArt({ kind }: { kind: "origin" | "nature" }): ReactElement {
  const ink = "#6b4a2a";
  return (
    <svg className="bpa" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs>
        <linearGradient id="wpa-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" />
          <stop offset="0.4" stopColor="#ffffff" />
        </linearGradient>
        <mask id="wpa-mask">
          <rect width={400} height={160} fill="url(#wpa-fade)" />
        </mask>
      </defs>
      <g mask="url(#wpa-mask)">
        <path d="M0 96 L 60 80 L 130 92 L 200 104 L 270 98 L 340 82 L 400 88 L 400 112 L 0 112 Z" fill={ink} opacity={0.13} />
        <path d="M0 122 C 120 114 260 126 400 116" stroke={ink} strokeWidth={0.8} opacity={0.3} fill="none" />
        {kind === "nature" ? (
          <image className="bpa-ink" href={A("rest-a")} x={168} y={76} width={66} height={46.4} opacity={0.6} />
        ) : (
          (["b", "c", "a"] as const).map((k, i) => <image key={k} className="bpa-ink" href={A(`walk-${k}`)} x={110 + i * 62} y={78} width={62} height={43.6} opacity={0.55} />)
        )}
      </g>
    </svg>
  );
}

type Tween = {
  to: (...a: unknown[]) => Tween;
  fromTo: (...a: unknown[]) => Tween;
  set: (...a: unknown[]) => Tween;
};
type Loop = Tween & { play: () => unknown; pause: () => unknown; time: (t: number) => unknown };
type Gsap = {
  timeline: (o?: unknown) => Tween;
  utils: { toArray: <T>(s: string, el: Element) => T[] };
  set?: (targets: unknown, vars: Record<string, unknown>) => unknown;
};

/** 場面の動き（tl は WOLF_BEATS 拍、スクロールに合わせる）と、くり返す動き（雪・呼吸・月の光）。 */
export function buildWolfScene(gsap: Gsap, root: Element, tl: Tween, loops = true, cueAt: Record<number, number[]> = {}): Loop | null {
  // 見えない層は visibility: hidden にして描かせない（描く負荷。コールドムーンと同じ決まり）。
  gsap.set?.(root.querySelectorAll('[opacity="0"]'), { autoAlpha: 0 });
  buildBeats(tl, cueAt);
  if (!loops) return null;
  const loop = gsap.timeline({ paused: true }) as Loop;
  loop.to(
    gsap.utils.toArray<Element>(".ww-flake", root),
    {
      y: 1740,
      x: (i: number) => `+=${((i % 3) - 1) * 10}`,
      duration: (i: number, el: Element) => [34, 25, 17][Number(el.getAttribute("data-depth"))] + (i % 5),
      ease: "none",
      stagger: { each: 0.5, repeat: -1 },
    },
    0,
  );
  loop.to(".ww-breath", { scaleY: 1.018, scaleX: 1.004, transformOrigin: "50% 100%", duration: 1.5, ease: "sine.inOut", yoyo: true, repeat: -1, repeatDelay: 1.2 }, 0);
  loop.time(40);
  return loop;
}

/**
 * カメラ：世界の点 (px, py) を画面の (sx, sy) に、倍率 s で。奥の層ほど動きを小さく（割合 d）。場所（昼の谷・尾根・夜の谷）ごとに
 * 別のカメラを持ち、場所が替わるときに前の場所の構図を引きずらない。空（星と月）は果てしなく遠いので、寄っても引いても動かさない。
 */
const PLACES = {
  day: [[".ww-vd .ww-l-far", 0.42], [".ww-vd .ww-l-mid", 1], [".ww-vd .ww-l-near", 1.35]],
  ridge: [[".ww-l-ridge", 1]],
  night: [[".ww-vn .ww-l-far", 0.42], [".ww-vn .ww-l-mid", 1], [".ww-vn .ww-l-near", 1.35]],
} as const satisfies Record<string, readonly (readonly [string, number])[]>;
type Place = keyof typeof PLACES;
type Cam = { px: number; py: number; sx: number; sy: number; s: number };
const WIDE: Cam = { px: 200, py: 430, sx: 200, sy: 430, s: 1 };
/** 拡大の中心は初めに一度だけ決める（途中で決め直すと、gsap がそれまでの位置を保とうとしてずれる）。 */
function placeCameras(tl: Tween) {
  tl.set(Object.values(PLACES).flatMap((ls) => ls.map(([sel]) => sel)), { scale: 1, x: 0, y: 0, svgOrigin: "200 430" }, 0);
}
function camera(tl: Tween, place: Place, at: number, c: Cam, duration: number) {
  const x = c.sx - 200 - c.s * (c.px - 200);
  const y = c.sy - 430 - c.s * (c.py - 430);
  for (const [layer, d] of PLACES[place]) tl.to(layer, { scale: 1 + (c.s - 1) * d, x: x * d, y: y * d, duration, ease: "sine.inOut" }, at);
}

/** 背の低い画面で、絵（400×860）の上下が切れる長さ（片側、絵の単位）。5 ページの月を操作ボタンの下へ、群れを額縁の中へ収めるのに使う。 */
function cutOff(): number {
  if (typeof window === "undefined" || !window.innerWidth) return 0;
  return Math.min(110, Math.max(0, (H - (W * window.innerHeight) / window.innerWidth) / 2));
}

/** ページの中の秒を拍に（「絵が先」の頭からの秒）。合図が無いとき（動きを減らす設定）は、決めた速さ。 */
function pageClock(cueAt: Record<number, number[]>, page: number, intro: number) {
  const ok = (v: number | undefined): v is number => v != null && Number.isFinite(v);
  const first = cueAt[page]?.[0];
  const head = page === 0 ? 0 : ok(cueAt[100 + page]?.[0]) ? cueAt[100 + page][0] : page - 0.12;
  const per = ok(first) && first > head ? (first - head) / intro : 0.045;
  return {
    /** 頭から sec 秒の拍。 */
    at: (sec: number) => head + sec * per,
    /** sec 秒の長さ。 */
    dur: (sec: number) => Math.max(0.002, sec * per),
    /** k 番目の合図の拍（無ければ fallback 秒）から sec 秒の拍。 */
    cue: (k: number, fallback: number, sec = 0) => (ok(cueAt[page]?.[k]) ? cueAt[page][k] : head + fallback * per) + sec * per,
  };
}

/**
 * 上の層にすっかり隠れた層は描かせない（12/22 実機：4・5 ページの寄りで、隠れた空と雪まで毎コマ描き直していた）。
 * at は、上の層が出きった拍。戻るときは同じ拍で元に戻る。
 */
const cover = (tl: Tween, under: string[], at: number) => tl.set(under, { autoAlpha: 0 }, at);

function buildBeats(tl: Tween, cueAt: Record<number, number[]>) {
  const fade = (sel: string, to: number, at: number, duration: number) => tl.to(sel, { autoAlpha: to, duration, ease: "sine.inOut" }, at);
  placeCameras(tl);
  day(tl, cueAt, fade);
  climb(tl, cueAt, fade);
  chorus(tl, cueAt, fade);
  night(tl, cueAt, fade);
}
type Fade = (sel: string, to: number, at: number, duration: number) => Tween;

/** 1・2 ページ：昼の谷。 */
function day(tl: Tween, cueAt: Record<number, number[]>, fade: Fade) {
  // 1 谷を広く見せ、「オオカミたちは」で群れへ静かに寄る（どこにいるかが分かるところまで）。
  const p1 = pageClock(cueAt, 0, 1.6);
  const pack = p1.cue(1, 6, -0.9);
  camera(tl, "day", pack, { px: 180, py: 696, sx: 190, sy: 650, s: 1.55 }, p1.dur(3.2));
  // 2 群れの端の若いオオカミへ。起きて、雪をほる。仲間はうしろで休んだまま。
  const p2 = pageClock(cueAt, 1, 1.0);
  camera(tl, "day", p2.at(-0.7), { px: 148, py: 704, sx: 186, sy: 640, s: 3.5 }, p2.dur(1.7));
  // 丸まった姿と掘る姿の重なりは短く。
  fade(".ww-digger", 1, p2.at(-0.2), p2.dur(0.16));
  fade(".ww-rest-a", 0, p2.at(-0.12), p2.dur(0.14));
  // 「ざく、」「ざく。」：前足で掻くのに合わせて、体が小さく沈む。
  [p2.cue(0, 1), p2.cue(1, 1.7)].forEach((t) => tl.to(".ww-dig-move", { keyframes: { y: [0, 1.1, 0], x: [0, -0.7, 0] }, duration: p2.dur(0.4), ease: "sine.inOut" }, t));
  // 「わかいオオカミが、雪をほります。」で鼻先を雪に入れ、「鼻の先まで、」で顔を上げる。
  const bury = p2.cue(2, 4, 0.2);
  const lift = p2.cue(3, 6.6, -0.1);
  // 姿の替わる間（頭が二つ見える間）は 0.1 秒ほどに。
  fade(".ww-bury", 1, bury, p2.dur(0.09));
  fade(".ww-dig", 0, bury + p2.dur(0.04), p2.dur(0.08));
  fade(".ww-lift", 1, lift, p2.dur(0.09));
  fade(".ww-bury", 0, lift + p2.dur(0.04), p2.dur(0.08));
  tl.fromTo(
    ".ww-crumb",
    { autoAlpha: 0, y: 0 },
    { keyframes: [{ autoAlpha: 1, y: 1, duration: p2.dur(0.25) }, { y: 20, duration: p2.dur(0.9), ease: "power1.in" }, { autoAlpha: 0, y: 25, duration: p2.dur(0.25) }], stagger: p2.dur(0.32) },
    lift + p2.dur(0.35),
  );
}

/** 3 ページ：夕ぐれの斜面をのぼり、尾根の上に出ると、むこうの月が見えてくる。誰も頭を上げない。 */
function climb(tl: Tween, cueAt: Record<number, number[]>, fade: Fade) {
  const p = pageClock(cueAt, 2, 1.6);
  const top = p.cue(1, 6.4, -0.2);
  // 場面が見えた時から歩いている。初めはゆっくりのぼり、1 行目が消えるころから尾根の線が下がって、月が見えてくる。
  const from = p.at(-0.7);
  const crest = p.at(5.0);
  // 谷の群れが斜面に隠れきってから、歩く群れを出す（大きい若いオオカミと小さい群れを同時に見せない）。
  fade(".ww-ridge", 1, p.at(-0.7), p.dur(0.55));
  fade(".ww-sky-dusk", 1, p.at(-0.7), p.dur(1.2));
  // 斜面より高い昼の山は、斜面が出てくるのと一緒に溶かす（山だけを残さない）。
  fade(".ww-vd .ww-l-far", 0, p.at(-0.65), p.dur(0.55));
  fade(".ww-vd", 0, p.at(0.25), p.dur(0.1));
  cover(tl, [".ww-sky-day"], p.at(0.55));
  fade(".ww-walkers", 1, p.at(-0.15), p.dur(0.35));
  // 月は初めから尾根のむこうにある（動かさない）。斜面が下がる（見る位置が上がる）ことで見えてくる。
  tl.set(".ww-moon-show", { autoAlpha: 1 }, p.at(0.3));
  // 月のまわりの光は、月が見えてから（尾根の線だけが先に明るまないように）。
  tl.set(".ww-moon-glow", { autoAlpha: 0 }, p.at(0.29));
  fade(".ww-moon-glow", 1, p.at(6.3), p.dur(1.6));
  tl.fromTo(".ww-climb", { y: -45 }, { y: 0, duration: top - from, ease: "sine.out" }, from);
  tl.fromTo(".ww-crest", { y: -110 }, { y: 0, duration: top - crest, ease: "sine.inOut" }, crest);
  // 歩いて見えるよう、横に大きく。月が見えてくる間、群れはまだ尾根の線の下にいて（月と群れの間に線が見える）、そのあと尾根の上に出る。
  const stop = top + p.dur(1.9);
  const over = p.at(7.0);
  tl.fromTo(".ww-walk", { x: -230 }, { x: 0, duration: stop - from, ease: "sine.out" }, from);
  tl.fromTo(".ww-walk", { y: 100 }, { y: 56, duration: over - from, ease: "none" }, from).to(".ww-walk", { y: 0, duration: stop - over, ease: "sine.inOut" }, over);
  tl.to(".ww-step", { keyframes: { y: Array.from({ length: 35 }, (_, i) => (i % 2 ? -1.5 : 0)) }, duration: stop - from, ease: "none", stagger: p.dur(0.11) }, from);
  // 尾根の上で、一頭ずつ立ち止まる（歩く姿と立つ姿の重なりは短く）。先頭の若いオオカミから。
  tl.set(".ww-standers", { autoAlpha: 1 }, from);
  (["a", "c", "f", "d", "b", "e"] as const).forEach((k, i) => {
    const t = stop - p.dur(0.25) + p.dur(i * 0.16);
    fade(`.ww-at-${k}`, 1, t, p.dur(0.1));
    fade(`.ww-go-${k}`, 0, t + p.dur(0.05), p.dur(0.08));
  });
}

/** 4 ページ：宵。ひとつ、またひとつと頭を上げ、若いオオカミが加わり、群れを引いて作品名。そのあと一頭ずつ頭を下ろす。 */
function chorus(tl: Tween, cueAt: Record<number, number[]>, fade: Fade) {
  const p = pageClock(cueAt, 3, T.intro4);
  fade(".ww-sky-eve", 1, p.at(-0.8), p.dur(1.8));
  fade(".ww-ridge-eve", 1, p.at(-0.8), p.dur(1.8));
  cover(tl, [".ww-sky-dusk", ".ww-ridge-dusk"], p.at(1.02));
  fade(".ww-stars-a", 0.8, p.at(0), p.dur(1.8));
  // 時間がたって月の位置が変わる（昇るところは見せない。溶けて、東寄りの空に現れる）。このあと 4 ページの間は動かさない。
  fade(".ww-moon-show", 0, p.at(-0.5), p.dur(0.45));
  tl.set(".ww-moon", { attr: { transform: MOON_AT.eve } }, p.at(-0.04));
  fade(".ww-moon-show", 1, p.at(-0.03), p.dur(0.7));
  const y = { py: 560, sy: 632, s: 2 };
  // 空の色と月が替わりきってから、群れに寄る（同時に起こさない）。
  camera(tl, "ridge", p.at(1.0), { px: 120, sx: 190, ...y }, p.dur(1.7));
  const raise = (k: Wolf, at: number) => {
    // 遠吠えの絵を重ねてから立ち姿を消す（半分ずつ溶かすと胴が薄く見えるため）。
    fade(`.ww-howl-${k}`, 1, at, p.dur(0.35));
    fade(`.ww-stand-${k}`, 0, at + p.dur(0.25), p.dur(0.2));
    puff(k, at + p.dur(0.3));
  };
  const puff = (k: Wolf, at: number) =>
    tl.fromTo(
      `.ww-puff-${k}`,
      { autoAlpha: 0, scale: 0.4, x: 0, y: 0, transformOrigin: "50% 50%" },
      { keyframes: [{ autoAlpha: 0.55, scale: 1.1, x: 3, y: -1.5, duration: p.dur(0.9) }, { autoAlpha: 0, scale: 2.1, x: 8, y: -4, duration: p.dur(1.5) }], ease: "sine.out" },
      at,
    );
  // 最初の一頭は、言葉より先に。
  raise("b", p.cue(0, T.intro4, -1.0));
  raise("e", p.cue(1, 4, 0));
  raise("d", p.cue(2, 4.9, 0));
  camera(tl, "ridge", p.cue(2, 4.9, 0.3), { px: 286, sx: 200, ...y }, p.dur(1.9));
  raise("c", p.cue(2, 4.9, 1.1));
  raise("f", p.cue(2, 4.9, 1.9));
  raise("a", p.cue(3, 9.4, -1.0));
  // 声がいちばん重なった所で、群れ全体へ引く。約 1 秒おいて作品名。
  camera(tl, "ridge", p.cue(4, 14, -T.chorus), { px: 200, py: 560, sx: 200, sy: 600, s: 1.06 }, p.dur(T.chorus - 1));
  // 声の重なっている間、二度目の息（時刻をずらして。全員同時にはしない）。
  puff("c", p.cue(3, 9.4, 1.4));
  puff("f", p.cue(3, 9.4, 3.3));
  puff("b", p.cue(3, 9.4, 6.0));
  puff("a", p.cue(3, 9.4, 7.3));
  LOWER_ORDER.forEach((k, i) => {
    const at = p.cue(3, 9.4, LOWER_AT[i]);
    fade(`.ww-stand-${k}`, 1, at, p.dur(0.3));
    fade(`.ww-howl-${k}`, 0, at + p.dur(0.2), p.dur(0.3));
  });
}

/** 5 ページ：夜更けの谷（1 ページと同じ所・同じ向き）。2 頭に寄り、文が消えてから谷へ引いて終わる。 */
function night(tl: Tween, cueAt: Record<number, number[]>, fade: Fade) {
  const p = pageClock(cueAt, 4, T.intro5);
  const cut = cutOff();
  const valley: Cam = { ...WIDE, sy: WIDE.sy - cut * 0.4 };
  camera(tl, "night", p.at(-0.05), valley, 0.002);
  // 声がやんだ尾根を絵だけで見せたあと（4 ページの picture）、立つ群れが先に消え、雪と空だけになってから、眠る群れのいる谷が現れる。
  // 二つの群れは同時に見せない（若いオオカミが二頭いるように見えないように）。
  fade(".ww-standers", 0, p.at(0), p.dur(0.6));
  fade(".ww-vn", 1, p.at(0.62), p.dur(1.3));
  fade(".ww-sky-night", 1, p.at(0.3), p.dur(1.6));
  cover(tl, [".ww-sky-eve"], p.at(1.92));
  // 尾根の雪は、谷の山なみより高い所にあるので、谷が見えてくるのと一緒に消す（山の切れ目に残さない）。
  fade(".ww-ridge", 0, p.at(1.0), p.dur(0.7));
  fade(".ww-stars-b", 0.75, p.at(0.6), p.dur(1.6));
  fade(".ww-moon-show", 0, p.at(0.3), p.dur(0.4));
  tl.set(".ww-moon", { attr: { transform: MOON_AT.night(cut) } }, p.at(0.72));
  tl.set(".ww-moon-tint", { autoAlpha: 0.34 }, p.at(0.72));
  fade(".ww-moon-show", 1, p.at(0.73), p.dur(0.6));
  const pair = p.cue(1, 9, -1.5);
  camera(tl, "night", pair, { px: PAIR.x, py: PAIR.y, sx: 204, sy: 650, s: 2.45 }, p.dur(2.4));
  // 最後の節を読み終えて文が消えはじめてから、引く。額縁はそのあと（wolfDirection の frameGap）。
  const out = p.cue(2, 12, T.lastIn + T.lastRead + T.lastOut * 0.6);
  camera(tl, "night", out, valley, p.dur(T.pull));
}
