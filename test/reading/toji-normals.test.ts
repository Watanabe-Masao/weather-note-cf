/**
 * 冬至の読みもの：平年値の「いちばん低い日」を、気象庁の日ごとの値の写し（toji-normals.json）から数え直して照らす（R12-02）。
 * 記事の TOJI_FACTS.normals は手で書いた日付の範囲なので、写しから毎回数え直し、地点の番号も気象庁の地点の写しと照らす。
 */
import { describe, expect, it } from "vitest";
import jma from "../data/jma-stations.json";
import normals from "./toji-normals.json";
import { TOJI_FACTS as F } from "../../src/reading/toji";

const md = (m: number, d: number) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** 1・2 月の日ごとの値から、いちばん低い値と、その値の日の最初と最後。 */
function lowest(jan: readonly number[], feb: readonly number[]) {
  const days = [...jan.map((v, i) => ({ v, md: md(1, i + 1) })), ...feb.map((v, i) => ({ v, md: md(2, i + 1) }))];
  const min = Math.min(...days.map((d) => d.v));
  const at = days.filter((d) => d.v === min);
  return { min, first: at[0].md, last: at[at.length - 1].md, runs: at.length === days.findLastIndex((d) => d.v === min) - days.findIndex((d) => d.v === min) + 1 };
}

describe("冬至の読みもの：平年値の写しと記事の値", () => {
  it("写しは 1991〜2020 年・1 月 31 日分・2 月 29 日分", () => {
    expect(normals.period).toEqual([F.normals.from, F.normals.to]);
    for (const s of normals.stations) {
      expect(s.jan, s.name).toHaveLength(31);
      expect(s.feb, s.name).toHaveLength(29);
    }
  });

  it("記事の地点と写しの地点が同じ", () => {
    expect(normals.stations.map((s) => s.name).sort()).toEqual(Object.keys(F.normals.stations).sort());
  });

  it("地点の番号（blockNo・precNo）が気象庁の地点の写しと同じ", () => {
    for (const s of normals.stations) {
      const p = jma.points.find((x) => x.name === s.name);
      expect(p, s.name).toBeDefined();
      expect([p?.blockNo, p?.precNo], s.name).toEqual([s.blockNo, s.precNo]);
    }
  });

  it("写しから数え直した「いちばん低い日」が記事の範囲と同じ（続いた日の範囲）", () => {
    for (const s of normals.stations) {
      const low = lowest(s.jan, s.feb);
      expect(low.runs, `${s.name}：いちばん低い値の日が続いていない`).toBe(true);
      expect([low.first, low.last], s.name).toEqual([...F.normals.stations[s.name]]);
    }
  });
});
