// 言葉：この先 3 日の最高と、比べ方の相手（12/17 渡辺さん 案 A。最初は結論だけ：どの日が高いかは表と比較の画面にある）。
// 状態（shared/claims/ahead.ts）の名前から文を選ぶだけで、数えない・比べない。
// 全部が同じ向きなら「3日とも」。そうでなければ高い・同じ・低いの日の数を並べ、0 日の向きは言わない。「同じ」を含むときは「より」で言えないので「と比べ、」。
// 比べられない日があれば、比べられた日の数を添える（L2）。
import type { AheadResult, AheadState, AheadVersus } from "../claims/ahead";
import { type Said, say } from "../said";
import { type OnDay, readState, type Stated } from "../stated";

/** 相手の呼び方。この先の日から見た言い方なので「昨日」でなく「前の日」。 */
function versusSaid(v: AheadVersus): Said {
  switch (v.kind) {
    case "sameDate":
      return say`前年の同じ日`;
    case "sameWeekday":
      return say`前年の同じ曜日`;
    case "yesterday":
      return say`前の日`;
    case "lastWeek":
      return say`1週前の同じ曜日`;
    case "nextWeek":
      return say`1週後の同じ曜日`;
    case "before":
      return say`${v.days}日前の日`;
    case "after":
      return say`${v.days}日後の日`;
  }
}

function resultSaid(r: Exclude<AheadResult, { kind: "none" }>, vs: Said, compared: number): Said {
  switch (r.kind) {
    case "all": {
      const both = r.days === "several" ? say`${compared}日とも` : say``;
      return r.way === "higher" ? say`${both}${vs}より高い見込み` : r.way === "lower" ? say`${both}${vs}より低い見込み` : say`${both}${vs}と同じ見込み`;
    }
    case "higher.lower":
      return say`${vs}より高い日が${r.higher}日・低い日が${r.lower}日の見込み`;
    case "higher.same":
      return say`${vs}と比べ、高い日が${r.higher}日・同じ日が${r.same}日の見込み`;
    case "same.lower":
      return say`${vs}と比べ、同じ日が${r.same}日・低い日が${r.lower}日の見込み`;
    case "every":
      return say`${vs}と比べ、高い日が${r.higher}日・同じ日が${r.same}日・低い日が${r.lower}日の見込み`;
  }
}

export function aheadSaid(s: Stated<OnDay<AheadState>>): Said {
  const { of: a } = readState(s);
  const vs = versusSaid(a.versus);
  if (a.result.kind === "none") return say`明日から${a.days}日は、${vs}と比べられる日がありません`;
  const part = a.reach === "part" ? say`のうち比べられた${a.compared}日` : say``;
  return say`明日から${a.days}日${part}の最高は、${resultSaid(a.result, vs, a.compared)}`;
}
