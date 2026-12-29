// 重さの層（shared/weight/）：線の表と段の名前。2026-12-24 に言葉の層から移した（移すだけ）。
// 移す前の条件（言葉の層にあった式）を試験の中に書き、すべての段と日数の組で、段の名前が同じ答えになることを見る。
import { describe, expect, it } from "vitest";
import { WEIGHT_LINES } from "../../shared/weight/lines";
import { seasonWeightOf } from "../../shared/weight/seasonTemp";
import { usualWeightOf } from "../../shared/weight/usualTemp";

type SeasonOk = Parameters<typeof seasonWeightOf>[0];
type UsualOk = Parameters<typeof usualWeightOf>[0];

describe("線の表", () => {
  it("値・版・確かさを固める（値か確かさを変えたら版を上げ、ここも直す）", () => {
    const rows = Object.fromEntries(Object.entries(WEIGHT_LINES).map(([id, e]) => [id, [e.value, e.version, e.grounds, e.oneDegree]]));
    expect(rows).toEqual({
      "season.step": [{ step: 2 }, 1, "provisional", "unused"],
      "season.days": [{ days: 14 }, 1, "provisional", "unused"],
      "usual.cardStep": [{ step: 2 }, 1, "provisional", "unused"],
      "minLow.card": [{ within: 2 }, 1, "provisional", "unused"],
      "rainDry.card": [{ days: 3 }, 1, "provisional", "unused"],
      "monthRain.pairs": [{ days: 6 }, 1, "provisional", "unused"],
      "monthRain.diff": [{ days: 3 }, 1, "provisional", "unused"],
      "monthRain.amountDiff": [{ mm: 20 }, 1, "provisional", "unused"],
      "monthRain.amountTimes": [{ times: 2 }, 1, "provisional", "unused"],
      "sinceRank.top": [{ rank: 3 }, 1, "provisional", "unused"],
      "rainShape.card": [{ mm: 10 }, 1, "provisional", "unused"],
      "edgeTime.gap": [{ gap: 2 }, 1, "provisional", "unused"],
    });
  });
  it("どの行も、根拠の場所と、人が読む説明を持つ", () => {
    for (const e of Object.values(WEIGHT_LINES)) {
      expect(e.ref.length).toBeGreaterThan(0);
      expect(e.says.length).toBeGreaterThan(0);
    }
  });
});

describe("段の名前は、移す前の式と同じ（すべての段と日数の組）", () => {
  const STEPS = [-3, -2, -1, 0, 1, 2, 3] as const;
  it("季節：far＝段の大きさ 2 以上、distant＝代表日が 14 日以上離れる（交点が無ければ言わない）", () => {
    for (const step of STEPS)
      for (const repDays of [null, ...Array.from({ length: 81 }, (_, k) => k - 40)]) {
        const i = { step, picked: repDays == null ? null : { repDays, rep: "2026-01-01" } } as unknown as SeasonOk;
        const w = seasonWeightOf(i);
        expect(w.far).toBe(step >= 2 || step <= -2);
        expect(w.distant).toBe(repDays != null && (repDays >= 14 || repDays <= -14));
        // 移す前の WARM（段が +2 以上）は、向き（step > 0）と far の組と同じ
        expect(step > 0 && w.far).toBe(step >= 2);
      }
  });
  it("この時季としての段：card＝段の大きさ 2 以上、inLine＝その内側", () => {
    for (const step of STEPS) {
      const w = usualWeightOf({ answer: { step } } as unknown as UsualOk);
      expect(w.card).toBe(step >= 2 || step <= -2);
      expect(w.inLine).toBe(step > -2 && step < 2);
    }
  });
});
