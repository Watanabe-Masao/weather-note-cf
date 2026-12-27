// 試験のための、警報・注意報の電文の形だけをまねた物（原本は git に入れない：docs/archive.md 1章）。時刻は日本時間。
const report = (at: string, title: string, body: string, o: { info?: string; until?: string } = {}) =>
  Buffer.from(`<Report><Control><Title>配信の題</Title></Control><Head><Title>${title}</Title><ReportDateTime>${at}:00+09:00</ReportDateTime>${o.until ? `<ValidDateTime>${o.until}:00+09:00</ValidDateTime>` : ""}<InfoType>${o.info ?? "発表"}</InfoType></Head><Body>${body}</Body></Report>`);
const area = (name: string, code: string) => `<Area><Name>${name}</Name><Code>${code}</Code></Area>`;
const key = (folder: string, at: string, kind: string) => `${folder}/${at.replace(/\D/g, "")}00_0_${kind}_390000.xml`;
type File = [string, Buffer];

/** 警報・注意報（VPWW53）：高知市の種類ごとの状態。 */
export const vpww53 = (at: string, kinds: Record<string, string>, info?: string): File => [
  key("warning", at, "VPWW53"),
  report(at, "高知県気象警報・注意報", `<Warning type="気象警報・注意報（市町村等）"><Item>${Object.entries(kinds).map(([name, status]) => `<Kind>${name ? `<Name>${name}</Name><Code>14</Code>` : ""}<Status>${status}</Status></Kind>`).join("")}${area("高知市", "3920100")}</Item></Warning>`, { info }),
];
/** 竜巻注意情報（VPHW50）：高知市が対象か。 */
export const vphw50 = (at: string, city: boolean, until: string, kind = "VPHW50"): File => [
  key("warning", at, kind),
  report(at, "高知県気象防災速報（竜巻注意）", `<Warning type="竜巻注意情報（市町村等）"><Item><Kind><Name>竜巻注意情報</Name><Status>${city ? "発表" : "なし"}</Status></Kind>${area("高知市", "3920100")}</Item><Item><Kind><Name>竜巻注意情報</Name><Status>発表</Status></Kind>${area("宿毛市", "3920800")}</Item></Warning>`, { until }),
];
/** 読み方の無い電文。 */
export const unread = (at: string, kind: string, title: string): File => [key("warning", at, kind), report(at, title, "")];
/** 早期注意情報（VPFD61）：中部と東部の、雨の警報級の可能性。ranks は、始まりの時刻 → 値（"" は値なし）。 */
export const vpfd61 = (at: string, middle: Record<string, string>, east = middle): File => {
  const item = (ranks: Record<string, string>, name: string, code: string) =>
    `<Item><Kind><Property><PossibilityRankOfWarningPart>${Object.values(ranks).map((v, i) => `<jmx_eb:PossibilityRankOfWarning refID="${i + 1}" type="雨の警報級の可能性"${v ? `>${v}</jmx_eb:PossibilityRankOfWarning>` : ' condition="値なし"/>'}`).join("\n")}</PossibilityRankOfWarningPart></Property></Kind>${area(name, code)}</Item>`;
  return [key("outlook", at, "VPFD61"), report(at, "高知県早期注意情報", `<TimeSeriesInfo><TimeDefines>${Object.keys(middle).map((t, i) => `<TimeDefine timeId="${i + 1}"><DateTime>${t}:00+09:00</DateTime></TimeDefine>`).join("")}</TimeDefines>${item(middle, "中部", "390010")}${item(east, "東部", "390020")}</TimeSeriesInfo>`)];
};
