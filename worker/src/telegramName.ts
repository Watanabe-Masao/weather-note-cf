// 気象庁の電文の URL と中身から、種類・官署・発表時刻を読む（2026-12-25、4つの保存の道の写しを1つに）。

/** 電文の種類（VPFD51・VPWW53・VPCK50 …）。電文の URL でなければ空。 */
export const kindOf = (url: string) => /_(V[A-Z]{3}\d\d)_/.exec(url)?.[1] ?? "";
/** 出した官署・対象の番号（390000 …）。 */
export const officeOfUrl = (url: string) => /_(\d{6})\.xml$/.exec(url)?.[1] ?? "";
/** 発表時刻（電文に書いてあるまま）。 */
export const issuedOf = (xml: string) => /<ReportDateTime>([^<]+)<\/ReportDateTime>/.exec(xml)?.[1] ?? null;
