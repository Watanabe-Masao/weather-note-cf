// 今日の答えの見た目（12/18 渡辺さん「文字ではなく直感的に分かるUIに」、案 B：矢印の 3 枠）。
// 枠は文（src/todayAnswer.ts の lines、src/aheadAnswer.ts の line）から読み取って作る。文が唯一の答えで、枠はその言い換え：
// 文の言葉（今日ここまで・見込み・資料不足・締めの前・確認できず・このあとの添え書き）と数を、そのまま枠の部品に移す。
// 読み取れない形の文は、枠にせず文のまま出す（言い換えを推測しない）。読み上げは文のまま（部品の sr-only）。
// 向きは矢印（↑ 高い・多い、↓ 低い・少ない、＝ 同じ）で言い、色は項目名だけ（最高・最低・降水の色。差には色を付けない：design-system 2.1）。

/** 枠の項目（色を決める）。 */
export type TileKey = "max" | "min" | "rain";

export interface Tile {
  /** 項目（色）。読み取れない文は null。 */
  key: TileKey | null;
  /** 項目名（文の主語のまま：「今日ここまでの最高」など）。 */
  label: string;
  /** 矢印（差が無い・出せないときは空）。 */
  arrow: "↑" | "↓" | "＝" | "";
  /** 大きく出す数（差の大きさ、同じときはその値）。出せないときは「―」。 */
  value: string;
  unit: string;
  /** 数の下の言葉（「高い見込み」「どちらも」「資料不足のため差は出せません」など）。 */
  sub: string;
  /** 添え書き（「このあと上がることがある」など）。 */
  note?: string;
  /** 大きな差（3 以上）は太字（design-system 2.1）。 */
  strong?: boolean;
  /** 元の文（読み上げ）。 */
  say: string;
}

const keyOf = (label: string): TileKey | null => (/最高/.test(label) ? "max" : /最低/.test(label) ? "min" : /降水/.test(label) ? "rain" : null);
const UP = new Set(["高い", "多い"]);

/** 今日の答えの 1 文を枠にする。読み取れない形なら null（文のまま出す）。 */
export function answerTile(say: string): Tile | null {
  let m = /^(.+?)は(?:.+?)より (\d+(?:\.\d+)?)(℃|mm) (高い|低い|多い|少ない)(?:(見込み)|（(.+)）)?$/.exec(say);
  if (m) {
    const [, label, value, unit, word, fc, note] = m;
    return { key: keyOf(label), label, arrow: UP.has(word) ? "↑" : "↓", value, unit, sub: `${word}${fc ?? ""}`, ...(note ? { note } : {}), ...(Number(value) >= 3 ? { strong: true } : {}), say };
  }
  m = /^(.+?)はどちらも (\d+(?:\.\d+)?)(℃|mm)(?:（(.+)）)?$/.exec(say);
  if (m) {
    const [, label, value, unit, note] = m;
    return { key: keyOf(label), label, arrow: "＝", value, unit, sub: "どちらも", ...(note ? { note } : {}), say };
  }
  const none = (label: string, sub: string): Tile => ({ key: keyOf(label), label, arrow: "", value: "―", unit: "", sub, say });
  m = /^(.+?)は資料不足の値があるため、差は出せません$/.exec(say);
  if (m) return none(m[1], "資料不足のため差は出せません");
  m = /^(.+?)の((?:今日ここまでの)?(?:最高|最低|降水))を確認できず、差は出せません$/.exec(say);
  if (m) return none(m[2], `${m[1] === "この日" ? "今日" : m[1]}の値を確認できず、差は出せません`);
  m = /^(.+?)は、0 時の締めの前の値なので、差はまだ出せません$/.exec(say);
  if (m) return none(m[1], "0 時の締めの前の値で、差はまだ出せません");
  return null;
}

export interface AheadDay {
  /** 「明日」「あさって」「しあさって」。 */
  name: string;
  /** 向き（比べられない日は空）。 */
  arrow: "↑" | "＝" | "↓" | "";
  /** 「高い」「同じ」「低い」、比べられない日は「―」。 */
  word: string;
}

const DAY_NAMES = ["明日", "あさって", "しあさって"];

/**
 * この先 3 日の答えを、日ごとの矢印の並びにする（12/18 初見の予行：「↓低い 3日」の数の言い方では、何と比べたかも
 * 「3日」が何かも分からなかった。渡辺さん「UI デザインで解決できる部分は解決したい」「美しく、すっきりと、でも直感的に」）。
 * dirs は aheadAnswer の日ごとの向き（明日から順、比べられない日は null）で、文と同じ判定。
 * 比べられた日が無い・読み込み中・向きが無いときは null（文のまま出す）。
 */
export function aheadDays(dirs: readonly (1 | 0 | -1 | null)[] | undefined): AheadDay[] | null {
  if (!dirs?.length || !dirs.some((d) => d != null)) return null;
  return dirs.map((d, i) => ({
    name: DAY_NAMES[i] ?? `${i + 1}日後`,
    arrow: d === 1 ? "↑" : d === 0 ? "＝" : d === -1 ? "↓" : "",
    word: d === 1 ? "高い" : d === 0 ? "同じ" : d === -1 ? "低い" : "―",
  }));
}

// ── 一言と、今年と前年の点（12/18 夜、渡辺さんの参考の質感「大きな一言・小さな根拠・小さな図」。「グラフと表」「前年の話をしてるのに
// 2日前？？？」→ 図も答えと同じ問い＝今年と相手の比べだけにする。見本：/mnt/project-files/dan3-finish/widget-feel/見本2_*）。

/**
 * 札の上の一言：最高と最低の向きだけを 1 文に（降水は札で）。主張の言葉は文と同じ（高い・低い・同じ）で、暖かい・寒いとは言わない。
 * 見込み（予報が入る）とここまで（今日ここまでの観測）は、札の言葉と同じに付ける。言い分けられないとき（向きが無い・相手が違う）は null。
 */
export function headlineOf(says: readonly string[]): string | null {
  const parts = says.map((say) => {
    const t = answerTile(say);
    if (!t || (t.key !== "max" && t.key !== "min") || !t.arrow) return null;
    const noun = /^.+?は(.+?)より /.exec(say)?.[1] ?? (t.arrow === "＝" ? null : undefined);
    const when = /^今日ここまでの/.test(t.label) ? "ここまで" : /見込み/.test(t.sub) ? "見込み" : "";
    return { key: t.key, arrow: t.arrow, noun, when };
  });
  const mx = parts.find((p) => p?.key === "max");
  const mn = parts.find((p) => p?.key === "min");
  if (!mx || !mn || mx.arrow === "＝" || mn.arrow === "＝" || !mx.noun || mx.noun !== mn.noun) return null;
  const word = (a: string, end: boolean) => (a === "↑" ? (end ? "高い" : "高く") : end ? "低い" : "低く");
  const say = (p: { arrow: string; when: string }) => (p.when === "ここまで" ? `ここまで${word(p.arrow, true)}` : `${word(p.arrow, true)}${p.when}`);
  if (mx.arrow === mn.arrow && mx.when === mn.when) return `最高も最低も、${mx.noun}より${say(mx)}`;
  const also = mx.arrow === mn.arrow ? "も" : "は";
  return `最高は${mx.noun}より${say(mx)}、最低${also}${say(mn)}`;
}

/**
 * 札の今年の値：相手の値と札の差から作る（札の数と点の離れ具合がいつも一致するように。今日の最高は答えがこのあとの予報も足すので、
 * その日の行の値とは限らない）。差の無い札・出せない札は null。
 */
export function tileValue(t: Tile, partner: number | null): number | null {
  const d = Number(t.value);
  if (partner == null || !Number.isFinite(d)) return null;
  return t.arrow === "↑" ? partner + d : t.arrow === "↓" ? partner - d : t.arrow === "＝" ? partner : null;
}

/**
 * 1 本の目盛りの上の 2 つの点（a 今年・b 相手）の置き場所と、点の下の数の置き場所（どれも幅の %）。
 * 点は 4〜96%。数は近すぎるときは gap だけ開き、16〜84% に収める（端で切れないように）。
 */
export function pairLayout(a: number, b: number, lo: number, hi: number, gap = 44): { pa: number; pb: number; la: number; lb: number; gapLeft: number; gapWidth: number } {
  const at = (v: number) => Math.max(4, Math.min(96, ((v - lo) / (hi - lo || 1)) * 100));
  const pa = at(a);
  const pb = at(b);
  let l = Math.min(pa, pb);
  let r = Math.max(pa, pb);
  if (r - l < gap) {
    const m = (l + r) / 2;
    l = m - gap / 2;
    r = m + gap / 2;
  }
  if (l < 16) [l, r] = [16, r + 16 - l];
  if (r > 84) [l, r] = [l - (r - 84), 84];
  return { pa, pb, la: pa <= pb ? l : r, lb: pa <= pb ? r : l, gapLeft: Math.min(pa, pb), gapWidth: Math.abs(pa - pb) };
}

/** 点の目盛りの端（描画の範囲）：値の小さい方−pad から大きい方＋pad。0 から始める量（降水）は from0。値が無ければ null。 */
export function axisOf(values: readonly (number | null)[], pad: number, from0 = false): { lo: number; hi: number } | null {
  const v = values.filter((x): x is number => x != null);
  if (!v.length) return null;
  const hi = Math.max(...v);
  return from0 ? { lo: 0, hi: Math.max(hi, 1) * (1 + pad) } : { lo: Math.min(...v) - pad, hi: hi + pad };
}
