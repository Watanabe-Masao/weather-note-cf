// 読みもののシートの地の空は、science・season・culture・life の 4 つの節の位置で色が移る（ReadingSheet の SKY_AT、reading.css）。
// 節の名がこの 4 つに無い・順が逆だと、止まる所が前後して、本文の途中に横の段がつく（2027-01-02、立夏の下書きで起きた）。新しい話を足したら、ここにも足す。
import { expect, it } from "vitest";
import { GESHI } from "../../src/reading/geshi";
import { RIKKA } from "../../src/reading/rikka";
import { RISSHU } from "../../src/reading/risshu";
import { RISSHUN } from "../../src/reading/risshun";
import { RITTOU } from "../../src/reading/rittou";
import { SHUBUN } from "../../src/reading/shubun";
import { SHUNBUN } from "../../src/reading/shunbun";
import { TOJI } from "../../src/reading/toji";

const SKY = ["science", "season", "culture", "life"];
/** life が無い話は、CSS の控えの位置（85%）に止まる。culture が最後の節なら、その前に始まるので順は保たれる。 */
const order = (a: { sections: readonly { id: string }[] }) => a.sections.map((s) => s.id).filter((x) => SKY.includes(x));

it("どの話も、地の空の色が移る節が、順にそろう", () => {
  for (const a of [TOJI, RISSHUN, RIKKA, GESHI, RISSHU, SHUBUN, RITTOU]) expect(order(a), a.term).toEqual(SKY);
  expect(order(SHUNBUN)).toEqual(SKY.slice(0, 3));
  expect(SHUNBUN.sections.at(-1)!.id).toBe("culture");
});
