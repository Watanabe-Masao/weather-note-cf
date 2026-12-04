// 観測の方法の区間は、測り方の変わり目（CHANGES の method）の1か所から作る（外部レビュー第4回 R4-09。前は methods と CHANGES の2か所）。
// 答えは前と同じ：天気・視程は 1989-04-01 から目視、2020-02-03 は切り替わった日、その翌日から自動。方法の変わり目の無い項目は区間なし。
import { describe, expect, it } from "vitest";
import { changesOf, comparable, methodNote, methodOf } from "../shared/availability";

describe("観測の方法の区間（R4-09）", () => {
  it("天気も視程と同じ区間と説明", () => {
    for (const f of ["weather", "visibility"]) {
      expect([methodOf(f, "1989-04-01"), methodOf(f, "2020-02-02"), methodOf(f, "2020-02-03"), methodOf(f, "2020-02-04")]).toEqual(["visual", "visual", "mixed", "auto"]);
      expect(methodNote(f, "2019-01-01")).toBe("目視（3時間ごと）");
      expect(methodNote(f, "2020-02-03")).toBe("観測の方法が切り替わった日");
      expect(methodNote(f, "2025-01-01")).toBe("視程計・自動の天気（毎時）");
    }
  });

  it("方法の変わり目と、事実の一覧の変わり目が同じ日（1か所に書いてある）", () => {
    const auto = changesOf("visibility").find((c) => c.method)!;
    expect(auto.from).toBe("2020-02-03");
    expect(methodOf("visibility", auto.from)).toBe("mixed");
  });

  it("変わり目があっても方法の変わり目でない項目（風の移設）は、区間なし・比べてよい", () => {
    expect(changesOf("wind").length).toBeGreaterThan(0);
    expect(methodOf("wind", "2023-03-02")).toBeNull();
    expect(comparable("wind", "2020-01-01", "2025-01-01")).toBe(true);
  });
});
