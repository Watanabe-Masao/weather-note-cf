// 組み合わせ自身の golden（WPE M1a、PR 3 の前、設計審査 MD-19・M1A-14、反証 MD-T15、2026-12-06）。
// 演算の golden（op-golden.json）は登録した演算（OPS）だけを見るので、組み合わせ recipe.wetCool@4 の答えが変わっても気づかない。
// ここで wetCool の答えを固定する：全体の3値・代表の組・複数の組での選ぶ順・欠測の扱い・許す差（lag）を含む時間の関係・雨の増加の境目。
// 中を置き換えても答えが同じなら @4 のまま。答えが変わるなら版を上げる。npm run wpe-map は、新しい名前（版）の答えを足すだけで、
// 記録のある名前の答えが変わっていれば書かずに落ちる（演算の golden と同じ決まり：ER-06）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { RECIPES, recipeName, runWetCool } from "../../shared/wpe/recipes";
import { hourly } from "./parity";

const FILE = resolve(__dirname, "recipe-golden.json");
const WRITE = !!process.env.WPE_MAP_WRITE;

const z = (n: number) => Array<number>(n).fill(0);
const flat = (n: number, x: number) => Array<number>(n).fill(x);
/** 24 時間にそろえる（足りない分は最後の値、長すぎれば投げる：事例の書き間違いを見つける）。 */
const fit = (v: (number | null)[]) => {
  if (v.length > 24) throw new Error(`事例が 24 時間より長い（${v.length}）`);
  return [...v, ...Array<number | null>(24 - v.length).fill(v[v.length - 1] ?? 0)];
};
const rain = (v: (number | null)[]) => hourly("hour.rain", "rain", "mm", fit(v));
const temp = (v: (number | null)[]) => hourly("hour.temp", "temp", "℃", fit(v));
const hum = (v: (number | null)[]) => hourly("hour.humidity", "humidity", "%", fit(v));

/** 決まった事例（24 時間）。名前は「何を固定するか」。 */
const CASES: Record<string, () => ReturnType<typeof runWetCool>> = {
  // 1つの雨・気温の下がりと湿度の上がりが雨と重なる → 成立
  match: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨はあるが気温が下がらない → 不成立
  noDrop: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp(flat(24, 15)), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨が無い → 不成立
  noRain: () => runWetCool(rain(z(24)), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨が2回。最初の雨には気温の下がりが重ならず、2回目の雨に重なる（代表の選び方と順）
  secondRain: () =>
    runWetCool(rain([...z(3), 6, 3, ...z(10), 7, 4, ...z(5)]), temp([...flat(15, 16), 15, 13.5, 12.6, ...flat(6, 12.5)]), hum([...flat(15, 60), 70, 82, 90, ...flat(6, 91)])),
  // 雨が2回とも重なる（どちらを代表にするか）
  bothRains: () =>
    runWetCool(
      rain([...z(3), 6, 3, ...z(10), 7, 4, ...z(5)]),
      temp([...flat(3, 18), 17, 15.5, 14.8, ...flat(9, 14.8), 14, 12.5, 11.6, ...flat(6, 11.5)]),
      hum([...flat(3, 55), 65, 78, 85, ...flat(9, 85), 87, 92, 96, ...flat(6, 96)]),
    ),
  // 気温の下がりが雨の終わりから lag ちょうど離れて始まる（許す差の境目）
  lagEdge: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(11, 15), 14, 12.5, 12, ...flat(10, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)])),
  // 気温の下がりが lag を超えて離れる
  lagOver: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(14, 15), 14, 12.5, 12, ...flat(7, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)])),
  // 雨のまわりに欠測（雨の増加が確かめられない）
  rainGaps: () => runWetCool(rain([...z(4), 1.3, null, 2.7, 0.1, null, 0.35, ...z(14)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 気温に欠測（候補が確かめられない）
  tempGaps: () => runWetCool(rain([...z(10), 8, 4, ...z(12)]), temp([...flat(10, 15), null, null, null, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 雨の増加がしきい値ちょうど（rainRise 1 mm）
  rainRiseEdge: () => runWetCool(rain([...z(8), 0.5, 0.5, 0.5, 1, 1, 0.5, ...z(10)]), temp([...flat(10, 15), 14, 12.5, 11.8, ...flat(11, 11.5)]), hum([...flat(10, 62), 70, 84, 90, ...flat(11, 91)])),
  // 上書きしたパラメータ（lag 0）
  lagZero: () => runWetCool(rain([...z(8), 5, 5, ...z(14)]), temp([...flat(11, 15), 14, 12.5, 12, ...flat(10, 12)]), hum([...flat(8, 60), 72, 85, 90, ...flat(13, 90)]), { lag: 0 }),
};

const now = (): Record<string, string> => Object.fromEntries(Object.entries(CASES).map(([k, f]) => [k, JSON.stringify(f())]));

describe("組み合わせの golden（recipe.wetCool@4）", () => {
  it("登録の名前は recipe.wetCool@4（版を上げたら golden を新しい名前で書き直す）", () => {
    expect(RECIPES.map(recipeName)).toEqual(["recipe.wetCool@4"]);
  });

  if (WRITE)
    it("recipe-golden.json に、新しい名前の答えを足す（記録のある名前の答えが変わっていれば書かない）", () => {
      const old = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Record<string, Record<string, string>>) : {};
      const name = "recipe.wetCool@4";
      const cur = now();
      if (old[name] && JSON.stringify(old[name]) !== JSON.stringify(cur)) throw new Error(`${name}：答えが記録と違う。記録し直せない（版を上げる）`);
      writeFileSync(FILE, `${JSON.stringify({ ...old, [name]: cur }, null, 2)}\n`);
    });

  it("決まった事例の答えが、記録と同じ（変わったら版を上げる）", () => {
    const rec = (JSON.parse(readFileSync(FILE, "utf8")) as Record<string, Record<string, string>>)["recipe.wetCool@4"];
    const cur = now();
    expect(Object.keys(cur).sort()).toEqual(Object.keys(rec).sort());
    for (const [k, v] of Object.entries(cur)) expect(v, `${k}：wetCool の答えが記録と違う。意味や答えが変わったなら版を上げる`).toBe(rec[k]);
  });

  it("事例が、成立・不成立・不明をそれぞれ含む（固定の範囲が偏っていない）", () => {
    const states = new Set(Object.values(CASES).map((f) => f().state));
    expect([...states].sort()).toEqual(["match", "no", "unknown"]);
  });
});
