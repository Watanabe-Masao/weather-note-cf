// 言葉に差し込む名前のうち、正本の表が shared にあるもの（「ふつう」の段・天気の種類・気象の季節）。表に無い名前は作れない。
// 観測地点と時間帯の名前は shared/names.ts（地点の表が大きいので、画面の言葉が読むこちらとは分ける）。
import { DAY_KIND_NAME, type DayKind } from "./dayKinds";
import { type Name, nameFor } from "./said";
import { seasonOf } from "./seasonCalendar";
import { USUAL_WORDS, type UsualStep } from "./usual";

/** 「ふつう」の段の名前（かなり低い〜かなり高い）。 */
export const usualNameOf = (step: UsualStep): Name => nameFor(USUAL_WORDS[3 + step]!);
/** 天気の種類の名前（晴れ・くもり・雨・雪）。 */
export const dayKindNameOf = (kind: DayKind): Name => nameFor(DAY_KIND_NAME[kind]);
/** その日の気象の季節の名前（春・夏・秋・冬）。 */
export const seasonNameOf = (date: string): Name => nameFor(seasonOf(date).name);
