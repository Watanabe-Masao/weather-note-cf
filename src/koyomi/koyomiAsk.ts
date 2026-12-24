// 暦のページの「今日の問い」（docs/koyomi.md 1 章：知る楽しさ＝問い → 触って確かめる → 気づく）。
// 問いは天文の計算で答えが確かめられるものだけ。答えの日はその地点の日の出入り（shared/sunTimes.ts）から数える。
// 二至二分・四立の 8 つの節気は、その節気の日から次の節気の前の日まで、節気ごとの問いを出す
// （12/22 渡辺さん「24節季ごとにまずは変えます」「冬至を含めた8個から」、問いの文は編集レビュー 12/22 21:29 の案。
//  文と計算の条件の正本は暦の文のスレッドの「8つの問い 第3版」（外部レビュー RS06〜RS10・RS14 を入れた版）。答えはどの地点・どの年でも成り立つ言い方だけにし、
//  全地点 × 暦要項のある年で試験が確かめる：test/koyomi-ask8.test.ts）。
// ほかの 16 節気は、まだ決まっていないので前の問いのまま：至点の前後では「至点より先に朝・夕の向きが変わっている」問い。
// 答えの日が今日と合わない向きのときは出さず、一年じゅう成り立つ「昼の延び縮みの速さ」の問いにする。
import { addDays } from "../../shared/dates";
import { latLonOf, type Where } from "../../shared/dayParts";
import { calendarDays } from "../../shared/solarTerms";
import { solarTimes } from "../../shared/sunTimes";
import { termsOfYear } from "./koyomiNow";

/** 輪の下に出す根拠の形。rise・set＝その時刻、len＝昼の長さ（節気の日と比べる）、pair＝北と南の町の昼の長さ、
 *  span＝昼の長い 90 日、shrink＝夏至から縮んだ昼。 */
export type AskBasis = "rise" | "set" | "len" | "pair" | "span" | "shrink";

export type KoyomiAsk = {
  kind: "turn" | "speed" | "sekki";
  q: string;
  a: string;
  basis: AskBasis;
  /** 確かめるボタンを押すと、太陽をこの日へ動かす。 */
  date?: string;
  /** 比べる元の日（節気の日・春分の日）。 */
  ref?: { name: string; date: string };
  /** 輪に細い金の弧で示す期間（立夏の 90 日）。 */
  span?: [string, string];
  /** 立秋：夏至から立秋までに縮んだ分と、秋分までに縮む分（分、丸め前）。 */
  shrink?: { done: number; all: number };
};

const SPEED: KoyomiAsk = {
  kind: "speed",
  q: "昼が延びたり縮んだりする速さは、一年じゅう同じ？",
  a: "冬至と夏至のころはほとんど止まり、春分と秋分のころがいちばん速く変わります。",
  basis: "rise",
};

/** 夏至の問いで比べる北の町と南の町（アプリの地点の番号）。 */
export const NORTH_SOUTH = [
  { id: "47412", name: "札幌" },
  { id: "47936", name: "那覇" },
] as const;

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const range = (a: string, b: string) => {
  const out: string[] = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
};
const sunOf = (w: Where) => {
  const { lat, lon } = latLonOf(w);
  return (d: string) => solarTimes(d, lat, lon);
};
/** 昼の長さ（分、丸め前）。 */
export const dayLength = (d: string, w: Where) => {
  const t = sunOf(w)(d);
  return t.set - t.rise;
};
/** 差がいちばん小さい日（同じ差なら早い日）。 */
const nearest = (days: string[], gap: (d: string) => number) => days.reduce((b, d) => (gap(d) < gap(b) ? d : b));

/** 至点の前後 45 日で、日の出か日の入りがいちばん早い／遅い日。 */
function extreme(solstice: string, w: Where, edge: "rise" | "set", most: "min" | "max"): string {
  const sun = sunOf(w);
  let best = solstice;
  let v = most === "min" ? Infinity : -Infinity;
  for (let i = -45; i <= 45; i++) {
    const d = addDays(solstice, i);
    const t = sun(d)[edge];
    if (most === "min" ? t < v : t > v) {
      v = t;
      best = d;
    }
  }
  return best;
}

/** 今日の節気（その節気の日から次の節気の前の日まで）。暦要項の無い年は null。 */
export function termNow(today: string): { ja: string; date: string; year: number } | null {
  const y = +today.slice(0, 4);
  if (!termsOfYear(y)) return null;
  const all = [y - 1, y].flatMap((yy) => (termsOfYear(yy) ?? []).map((t) => ({ ja: t.ja, date: t.date, year: yy })));
  return all.filter((t) => t.date <= today).at(-1) ?? null;
}

const dateOf = (year: number, ja: string) => termsOfYear(year)?.find((t) => t.ja === ja)?.date ?? null;

/** 二至二分・四立の問い。ほかの節気・表の無い年は null。 */
export function sekkiAskOf(today: string, w: Where): KoyomiAsk | null {
  const now = termNow(today);
  if (!now) return null;
  const y = now.year;
  // 同じ日を何度も見る（立夏の 90 日の合計・立冬の折り返し探し）ので、日ごとに 1 回だけ計算する
  const raw = sunOf(w);
  const seen = new Map<string, { rise: number; set: number }>();
  const sun = (d: string) => seen.get(d) ?? seen.set(d, raw(d)).get(d)!;
  const L = (d: string) => sun(d).set - sun(d).rise;
  switch (now.ja) {
    case "冬至": {
      const at = extreme(now.date, w, "rise", "max");
      return { kind: "sekki", basis: "rise", date: at, q: "冬至を迎えたのに、朝はまだ遅くなる？", a: `日の出がいちばん遅くなるのは ${md(at)} ごろ。冬至のあとも、しばらく朝は遅くなります。` };
    }
    case "立春": {
      if (!dateOf(y - 1, "立冬")) return null;
      // その前の秋で、立春の昼の長さにいちばん近い日（ぴったり同じ日は無いので「ほぼ同じ」「ころ」と言う）
      const at = nearest(range(`${y - 1}-09-20`, `${y - 1}-12-15`), (d) => Math.abs(L(d) - L(now.date)));
      return {
        kind: "sekki",
        basis: "len",
        date: at,
        ref: { name: "立春", date: now.date },
        q: "立春とほぼ同じ長さの昼は、前にいつあった？",
        a: `${md(at)}、立冬のころです。同じくらいの昼を、今度は春へ向かって通ります。`,
      };
    }
    case "春分": {
      // 昼が 12 時間にもっとも近い日（ぴったり 12 時間の日とは言わない）
      const at = nearest(range(`${y}-03-05`, `${y}-04-05`), (d) => Math.abs(L(d) - 720));
      return {
        kind: "sekki",
        basis: "len",
        date: at,
        ref: { name: "春分", date: now.date },
        q: "昼と夜がちょうど同じ長さになるのは、春分の日？",
        a: `いいえ。昼が 12 時間にもっとも近いのは ${md(at)} ごろ。春分には、もう昼のほうが少し長くなっています。`,
      };
    }
    case "立夏": {
      // 連続 90 日の昼の長さの合計がいちばん大きい期間（暦の月では数えない）。1/1〜12/31 のすべての始まりを試す
      // （年をまたぐ期間も含む、RS07）。合計は 1 日ずつずらして足し引きする。同じ合計なら早い始まり
      const days = range(`${y}-01-01`, addDays(`${y}-12-31`, 89));
      let sum = days.slice(0, 90).reduce((t, d) => t + L(d), 0);
      let best = days[0];
      let most = sum;
      for (let i = 1; days[i] <= `${y}-12-31`; i++) {
        sum += L(days[i + 89]) - L(days[i - 1]);
        if (sum > most) {
          most = sum;
          best = days[i];
        }
      }
      return {
        kind: "sekki",
        basis: "span",
        date: best,
        span: [best, addDays(best, 89)],
        q: "一年でいちばん昼の長い 90 日間は、いつ始まる？",
        a: "立夏のころから。立秋の少し前に終わります。",
      };
    }
    case "夏至":
      // 札幌と那覇の 2 地点だけを言う（ほかの地点どうしの順は言わない、RS09）。分は試験が確かめる
      return { kind: "sekki", basis: "pair", q: "札幌と那覇、夏至の昼が長いのはどちら？", a: "札幌です。夏至には 95 分ほど長く、冬至には反対に、那覇の昼が 90 分ほど長くなります。" };
    case "立秋": {
      const g = dateOf(y, "夏至");
      const f = dateOf(y, "秋分");
      if (!g || !f) return null;
      return {
        kind: "sekki",
        basis: "shrink",
        shrink: { done: L(g) - L(now.date), all: L(g) - L(f) },
        q: "夏至から秋分までに縮む昼。立秋までに、半分は縮んだ？",
        a: "まだ、三分の一ほど。秋分に向けて、昼の縮む速さはさらに増していきます。",
      };
    }
    case "秋分": {
      const s = dateOf(y, "春分");
      if (!s) return null;
      const early = Math.round(sun(s).set - sun(now.date).set);
      return {
        kind: "sekki",
        basis: "set",
        date: s,
        ref: { name: "秋分", date: now.date },
        q: "春分と秋分、日の入りは同じ時刻？",
        a: `昼の長さはほとんど同じなのに、秋分のほうが ${early} 分ほど早く沈みます。`,
      };
    }
    case "立冬": {
      const set0 = sun(now.date).set;
      const rise0 = sun(now.date).rise;
      // 日の入りがいちばん早い日を過ぎてから、初めて立冬の日の入りの時刻に届く日。日の出も同じ
      // （いちばん遅い日を過ぎてから、初めて立冬の日の出の時刻に届く日）。前の日はまだ届いていない（RS10）
      const ahead = range(now.date, addDays(now.date, 180));
      const turn = (edge: "rise" | "set", most: "min" | "max") =>
        ahead.reduce((b, d) => (most === "min" ? sun(d)[edge] < sun(b)[edge] : sun(d)[edge] > sun(b)[edge]) ? d : b);
      const lowSet = turn("set", "min");
      const lateRise = turn("rise", "max");
      const back = ahead.find((d) => d > lowSet && sun(d).set >= set0);
      const morning = ahead.find((d) => d > lateRise && sun(d).rise <= rise0);
      if (!back || !morning) return null;
      return {
        kind: "sekki",
        basis: "set",
        date: back,
        ref: { name: "立冬", date: now.date },
        q: "立冬と同じくらいの日の入り時刻に戻るのは、いつ？",
        a: `${md(back)} ごろ。日の出が立冬のころの時刻に戻るのは、もっと先の ${md(morning)} ごろです。`,
      };
    }
  }
  return null;
}

export function koyomiAskOf(today: string, w: Where, placeName: string): KoyomiAsk {
  const sekki = sekkiAskOf(today, w);
  if (sekki) return sekki;
  const y = +today.slice(0, 4);
  const sol = [y - 1, y, y + 1]
    .flatMap((yy) => termsOfYear(yy) ?? [])
    .filter((t) => t.ja === "冬至" || t.ja === "夏至")
    .map((t) => ({ ja: t.ja as "冬至" | "夏至", date: t.date }))
    .find((t) => Math.abs(calendarDays(today, t.date)) <= 30);
  if (!sol) return SPEED;
  const before = today < sol.date;
  const winter = sol.ja === "冬至";
  // 冬至の前：日の入りがいちばん早い日は過ぎた？／冬至の後：日の出はまだ遅くなる？（夏至は朝と夕が入れ替わる）
  const edge = winter === before ? "set" : "rise";
  const most = winter === before ? (winter ? "min" : "max") : winter ? "max" : "min";
  const at = extreme(sol.date, w, edge, most);
  const where = placeName ? `${placeName}で` : "";
  if (before && at <= today) {
    const q = winter ? `${sol.ja}はまだなのに、夕方はもう延び始めている？` : `${sol.ja}はまだなのに、朝はもう遅くなり始めている？`;
    const a = `${where}日の${edge === "set" ? "入り" : "出"}がいちばん${most === "min" ? "早かった" : "遅かった"}のは ${md(at)} ごろ。${sol.ja}より前に、もう向きが変わっています。`;
    return { kind: "turn", q, a, date: at, basis: edge };
  }
  // 至点の当日と至点の節気の間は、上の節気の問いが出るので、ここに来るのは次の節気（小寒・小暑）に入ってから
  if (!before && at >= today) {
    const q = winter ? `${sol.ja}を過ぎたのに、朝はまだ遅くなる？` : `${sol.ja}を過ぎたのに、夕方はまだ延びる？`;
    const a = `${where}日の${edge === "set" ? "入り" : "出"}がいちばん${most === "min" ? "早くなる" : "遅くなる"}のは ${md(at)} ごろ。${sol.ja}のあとも、しばらく続きます。`;
    return { kind: "turn", q, a, date: at, basis: edge };
  }
  return SPEED;
}

/** 扉の中の答えの下の小さな注（SekkiAskPart.tsx）。文はここに置き、組み立てのときに文節で区切る（phraseBreaks.ts）。 */
export function doorAskNote(ask: KoyomiAsk, term: string, placeName: string, during: boolean): string {
  const place = placeName && ask.basis !== "pair" ? `${placeName}で数えています。` : "";
  return place + (during ? "暦のトップの輪で、太陽を動かして確かめられます。" : `${term}のあいだは、暦のトップの輪で確かめられます。`);
}

/** 一文ずつに分ける（句点と、そのあとの切れ目の印で区切る）。画面では一文ごとに、入らなければ次の行へ送る。 */
export const sentencesOf = (text: string): string[] => text.split(/(?<=。\u{200B}?)(?!\u{200B})/u);

