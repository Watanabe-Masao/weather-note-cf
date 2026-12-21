// 空の読みもの「冬至」の数の試験（守り①、12/21 10:23 渡辺さん「よろしく」）：本文の数を、アプリの計算に照らす。
// 計算が変われば（座標・丸め・暦要項）、ここが落ちて本文の数を見直す合図になる。本文に出る数は、どれも TOJI_FACTS か
// TOJI_FIXED_NUMBERS のどちらかにある（手で打った数が紛れ込まない）。
import { describe, expect, it } from "vitest";
import { solsticeClaimOf } from "../../shared/claims/solstice";
import { clockOf } from "../../shared/dayParts";
import { solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import stationList from "../../shared/stations.json";
import { TOJI, TOJI_FACTS as F, TOJI_FIXED_NUMBERS, type Block } from "../../src/reading/toji";
import { TOJI_ENTRY_WORDS, TOJI_PUBLISHED } from "../../src/reading/catalog";
import { SOLSTICE_MAIN } from "../../shared/words/solstice";

const claim = () => {
  const c = solsticeClaimOf(F.base, F.station);
  if (c.kind !== "ok") throw new Error(`主張が作れない：${c.kind}`);
  return c;
};
const hm = (min: number) => `${Math.floor(min / 60)}時間${String(min % 60).padStart(2, "0")}分`;

describe("本文の数をアプリの計算に照らす", () => {
  it("冬至の日時（暦要項）", () => {
    const c = claim();
    expect(c.solstice.date).toBe(F.solstice.date);
    expect(c.solstice.at).toBe(F.solstice.at);
    expect(c.solstice.source).toBe("naoj");
  });
  it("日の入りがいちばん早い日・日の出がいちばん遅い日（丸める前の谷）", () => {
    const c = claim();
    expect(c.setTurn.date).toBe(F.setTurn);
    expect(c.riseTurn.date).toBe(F.riseTurn);
  });
  it("表の 2 日の時刻と昼の長さ（分に丸めた時刻、昼の長さは丸めた時刻の差）", () => {
    const c = claim();
    for (const row of F.table) {
      const d = c.series.find((x) => x.date === row.date)!;
      expect({ rise: clockOf(d.riseShown), set: clockOf(d.setShown), daylight: hm(d.daylightShown) }).toEqual({ rise: row.rise, set: row.set, daylight: row.daylight });
    }
    expect(F.table[0].date).toBe(F.setTurn);
    expect(F.table[1].date).toBe(F.base);
  });
  it("12/5 → 12/21 の分け：日の出 11 分遅く・日の入り 4 分遅く・昼 7 分短く（札の分けと同じ）", () => {
    const s = claim().split.fromSetTurn;
    expect(s.from).toBe(F.setTurn);
    expect({ morning: -s.morning, evening: s.evening, day: -s.day }).toEqual(F.split);
  });
  it("12/21 → 22 の秒（丸める前の差を 0.1 秒に）。中点の「およそ」は秒の整数", () => {
    const at = stationLatLon(F.station)!;
    const a = solarTimes(F.base, at.lat, at.lon);
    const b = solarTimes(F.solstice.date, at.lat, at.lon);
    const sec = (min: number) => Math.round(min * 600) / 10;
    expect(sec(b.rise - a.rise)).toBe(F.seconds.rise);
    expect(sec(b.set - a.set)).toBe(F.seconds.set);
    expect(sec(a.set - a.rise - (b.set - b.rise))).toBe(F.seconds.day);
    expect(sec((b.rise + b.set) / 2 - (a.rise + a.set) / 2)).toBe(F.seconds.mid);
    expect(Math.round(F.seconds.mid)).toBe(F.seconds.midAbout);
  });
  it("谷の日の「ごろ」：となりの日の片側とは 1 秒未満、もう片側とは 1 秒を超える（Q07）", () => {
    const c = claim();
    const at = (d: string) => c.series.find((x) => x.date === d)!;
    const sec = (a: number, b: number) => Math.abs(a - b) * 60;
    const near = (turn: string, nb: string, pick: (d: (typeof c.series)[number]) => number) => {
      const i = c.series.findIndex((x) => x.date === turn);
      const other = c.series[i + (c.series[i - 1]!.date === nb ? 1 : -1)]!;
      return { near: sec(pick(at(turn)), pick(at(nb))), far: sec(pick(at(turn)), pick(other)) };
    };
    const set = near(F.setTurn, F.turnNeighbor.set, (d) => d.set);
    const rise = near(F.riseTurn, F.turnNeighbor.rise, (d) => d.rise);
    for (const r of [set, rise]) {
      expect(r.near).toBeLessThan(1);
      expect(r.far).toBeGreaterThan(1);
    }
  });
  it("分に丸めた昼の長さ：21・23 日が 9 時間 55 分、冬至の 22 日が 9 時間 56 分。丸める前は冬至の日がいちばん短い（Q17）", () => {
    const c = claim();
    for (const r of F.roundedDaylight) expect(hm(c.series.find((x) => x.date === r.date)!.daylightShown)).toBe(r.daylight);
    const shortest = c.series.reduce((a, b) => (b.daylight < a.daylight ? b : a));
    expect(shortest.date).toBe(F.solstice.date);
  });
  it("天文台の表の日の入り（読んだ値）は、計算の分より 1 分遅い（注の「1 分違う日がよくある」の例）", () => {
    const toMin = (t: string) => +t.split(":")[0]! * 60 + +t.split(":")[1]!;
    F.table.forEach((r, i) => expect(toMin(F.naojSet[i]!) - toMin(r.set)).toBe(1));
  });
  it("アプリの全地点で、日の入りがいちばん早い日 < 冬至 < 日の出がいちばん遅い日（「日本では」「日付は地点によって変わる」）", () => {
    const turns = new Set<string>();
    for (const st of stationList as { blockNo: string }[]) {
      const c = solsticeClaimOf(F.base, st.blockNo);
      if (c.kind !== "ok") continue;
      expect(c.setTurn.date < c.solstice.date && c.solstice.date < c.riseTurn.date, st.blockNo).toBe(true);
      turns.add(c.setTurn.date);
    }
    expect(turns.size).toBeGreaterThan(1);
  });
  it("谷の間は、日の出と日の入りの中点が毎日遅くなり、遅れ方は冬至のころの方が 12/5 より大きい。中点と南中の差は数秒（10 秒未満）", () => {
    const c = claim();
    const at = stationLatLon(F.station)!;
    const days = c.series.filter((d) => d.date >= F.setTurn && d.date <= F.riseTurn);
    const mid = (d: (typeof days)[number]) => (d.rise + d.set) / 2;
    for (let k = 1; k < days.length; k++) expect(mid(days[k]!) > mid(days[k - 1]!), days[k]!.date).toBe(true);
    const step = (d: string) => {
      const i = days.findIndex((x) => x.date === d);
      return (mid(days[i + 1]!) - mid(days[i]!)) * 60;
    };
    expect(step(F.base)).toBeGreaterThan(step(F.setTurn));
    for (const d of days) expect(Math.abs(mid(d) - solarNoon(d.date, at.lon)) * 60, d.date).toBeLessThan(10);
  });
  it("平年値の気温は、本文に字のまま同じ数で出る", () => {
    const season = TOJI.sections.find((s) => s.id === "season")!.blocks.map((b) => ("text" in b ? b.text : "")).join("");
    expect(season).toContain(`${F.normals.solsticeTemp}℃`);
    expect(season).toContain(`${F.normals.bottomTemp}℃`);
  });
  it("平年値の期間は 30 年", () => {
    expect(F.normals.to - F.normals.from + 1).toBe(F.normals.years);
    expect(F.normals.bottomTemp).toBeLessThan(F.normals.solsticeTemp);
  });
});

describe("帯の模式図", () => {
  const bands = TOJI.sections.flatMap((s) => s.blocks).filter((b): b is Extract<Block, { k: "band" }> => b.k === "band");
  const mid = (r: readonly [number, number]) => (r[0] + r[1]) / 2;
  const len = (r: readonly [number, number]) => r[1] - r[0];
  it("3 つ、どれも 0–100 の中", () => {
    expect(bands).toHaveLength(3);
    for (const b of bands) for (const v of [...b.band.before, ...b.band.after]) expect(v >= 0 && v <= 100).toBe(true);
  });
  it("① 中心は同じで長さだけ短く ② 長さは同じで中心が遅く ③ 短く、中心も遅く", () => {
    const [one, two, three] = bands.map((b) => b.band);
    expect(mid(one.after)).toBe(mid(one.before));
    expect(len(one.after)).toBeLessThan(len(one.before));
    expect(len(two.after)).toBe(len(two.before));
    expect(mid(two.after)).toBeGreaterThan(mid(two.before));
    expect(len(three.after)).toBeLessThan(len(three.before));
    expect(mid(three.after)).toBeGreaterThan(mid(three.before));
  });
  it("③は 12/5 → 12/21 の動き（朝 11・夕方 4 の遅れ）を、割合を変えずに大きくしたもの", () => {
    const b = bands[2].band;
    const k = (b.after[0] - b.before[0]) / F.split.morning;
    expect(k).toBeGreaterThan(1);
    expect((b.after[1] - b.before[1]) / F.split.evening).toBe(k);
  });
});

/** 記事の中の、読者に見える文の全部。 */
function textsOf(): string[] {
  const out: string[] = [TOJI.title, TOJI.themes, String(TOJI.minutes)];
  for (const p of TOJI.intro) out.push(p.text);
  for (const s of TOJI.sections) {
    out.push(s.title);
    for (const b of s.blocks) {
      if ("text" in b) out.push(b.text);
      if (b.k === "table") out.push(b.caption);
      if (b.k === "band") out.push(b.label, b.speech);
    }
  }
  for (const q of TOJI.questions) out.push(q.q, q.a);
  for (const n of TOJI.notes) out.push(n.text);
  for (const r of F.table) out.push(r.rise, r.set, r.daylight);
  return out;
}

describe("本文に出る数は、どれも照らした数か、決まった数", () => {
  const allowed = new Set<number>(TOJI_FIXED_NUMBERS);
  const walk = (v: unknown): void => {
    if (typeof v === "number") allowed.add(v);
    else if (typeof v === "string") for (const m of v.match(/\d+(?:\.\d+)?/g) ?? []) allowed.add(Number(m));
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(F);
  it("知らない数が無い（①②③ と N1 などの出典の番号は除く）", () => {
    const unknown: string[] = [];
    for (const t of textsOf()) {
      const plain = t.replace(/[①②③]/g, "");
      for (const m of plain.match(/\d+(?:\.\d+)?/g) ?? []) if (!allowed.has(Number(m))) unknown.push(`${m}（${t.slice(0, 24)}…）`);
    }
    expect(unknown).toEqual([]);
  });
  it("出典の印は、どれも出典の一覧にある", () => {
    const ids = new Set(TOJI.sources.map((s) => s.id));
    const refs: string[] = [...TOJI.intro, ...TOJI.sections.flatMap((s) => s.blocks), ...TOJI.notes].flatMap((b) => ("refs" in b && b.refs ? [...b.refs] : []));
    expect(refs.filter((r) => !ids.has(r))).toEqual([]);
    expect([...ids].filter((id) => !refs.includes(id))).toEqual([]);
  });
});

describe("入口と公開の印", () => {
  it("入口の主文は、冬至の札の主文の中にある", () => {
    for (const id of TOJI_ENTRY_WORDS) expect(SOLSTICE_MAIN).toContain(id);
  });
  it("いまは下書き（公開は渡辺さんの OK を受けた PR で）", () => {
    expect(TOJI_PUBLISHED).toBe(false);
  });
});
