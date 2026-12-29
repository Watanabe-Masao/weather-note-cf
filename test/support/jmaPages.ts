// 気象庁の過去の気象データの頁（1 日の 1 時間ごと・10 分ごと）の作り物。見出しと列は本物と同じ並びで、値だけを手で決める。
const td = (xs: (string | number)[]) => `<tr>${xs.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const title = (d: string) => `${+d.slice(0, 4)}年${+d.slice(5, 7)}月${+d.slice(8)}日`;
export type Cells = { temp?: string; dew?: string; humidity?: string; wind?: string; sun?: string; rain?: string };
/** 何もなければ 10.0℃・露点 0.0℃・50%・4.0 m/s、日照は 8〜17 時に 0.5 時間、雨なし。over は時 → 差し替え。 */
const HOUR = ["時", "気圧(hPa)海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "蒸気圧(hPa)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気"];
export const hourPage = (d: string, over: Record<number, Cells> = {}) =>
  `${title(d)}<table id="tablefix1"><tr>${HOUR.map((x) => `<th>${x}</th>`).join("")}</tr>${Array.from({ length: 24 }, (_, i) => td([i + 1, "--", over[i + 1]?.rain ?? "--", over[i + 1]?.temp ?? "10.0", over[i + 1]?.dew ?? "0.0", "--", over[i + 1]?.humidity ?? "50", over[i + 1]?.wind ?? "4.0", "--", over[i + 1]?.sun ?? (i >= 7 && i < 17 ? "0.5" : ""), "--", "--"])).join("")}</table>`;
const HEAD = `<tr>${["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)"].map((x) => `<th>${x}</th>`).join("")}</tr><tr>${["現地", "海面", "平均", "風向", "最大瞬間", "風向"].map((x) => `<th>${x}</th>`).join("")}</tr>`;
const clock = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${i % 6}0`;
export const tenPage = (d: string, over: Record<string, Cells> = {}) =>
  `${title(d)}<table class="data2_s">${HEAD}${Array.from({ length: 144 }, (_, i) => clock(i + 1)).map((t) => td([t, "1", "2", "--", over[t]?.temp ?? "4.0", over[t]?.humidity ?? "49", "1", "北", "2", "北", ""])).join("")}</table>`;
