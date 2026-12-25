// 試験の道具：問いから両側を作り、確かめて、差を取る（画面は、作った片側ずつを shared/x1/near.ts に渡す）。
import { type Compared, combine, type Question } from "../../shared/x1/question";
import { type SideStuff, sideValue } from "../../src/data/x1/compare";

export function compare(q: Question, today: string, later: SideStuff, earlier: SideStuff, readAt: number): Compared {
  return combine(q, sideValue(q, q.later, today, later, readAt), sideValue(q, q.earlier, today, earlier, readAt));
}
