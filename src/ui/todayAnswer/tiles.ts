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

export interface AheadMarks {
  /** 「明日から3日の最高」（比べられない日があれば「（比べられた2日）」を添える）。 */
  lead: string;
  /** 向きごとの日の数（0 日の向きは出さない。文と同じ順：高い・同じ・低い）。 */
  marks: { arrow: "↑" | "＝" | "↓"; word: string; days: number }[];
}

/**
 * この先 3 日の答えを印にする。dirs は aheadAnswer の日ごとの向き（明日から順、比べられない日は null）で、文と同じ判定。
 * 比べられた日が無い・読み込み中・向きが無いときは null（文のまま出す）。
 */
export function aheadMarks(dirs: readonly (1 | 0 | -1 | null)[] | undefined): AheadMarks | null {
  if (!dirs?.length) return null;
  const seen = dirs.filter((d): d is 1 | 0 | -1 => d != null);
  if (!seen.length) return null;
  const n = dirs.length;
  const marks = ([[1, "↑", "高い"], [0, "＝", "同じ"], [-1, "↓", "低い"]] as const)
    .map(([d, arrow, word]) => ({ arrow, word, days: seen.filter((x) => x === d).length }))
    .filter((x) => x.days > 0);
  return { lead: `明日から${n}日の最高${seen.length < n ? `（比べられた${seen.length}日）` : ""}`, marks };
}
