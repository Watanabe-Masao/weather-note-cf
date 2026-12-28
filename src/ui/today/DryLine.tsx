// 「今日の値」の札の見出しに出す、空気の乾きの一言（2026-12-29 渡辺さん）。当たる日だけ出し、ほかの日は何も描かない。
// 判定は shared/claims/dryDay.ts、文は shared/words/dryDay.ts。ここは要る日を頼んで描くだけ。
import { useEffect } from "react";
import { DRY_LINES, dryDayOf } from "../../../shared/claims/dryDay";
import { addDays } from "../../../shared/dates";
import { drySaid, dryWhySaid } from "../../../shared/words/dryDay";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { SaidText } from "../SaidText";
import { STATION } from "./FeelReason";

const OWNER = "dry-day";

export function DryLine({ store, station, today }: { store: WeatherStore; station: string; today: string }) {
  // 線は高知市の基準なので、高知だけ
  const here = station === STATION;
  const need = Array.from({ length: DRY_LINES.days }, (_, i) => addDays(today, i - DRY_LINES.days)).join(",");
  useEffect(() => {
    if (!here) return;
    store.prefetch(station, need.split(","), OWNER, Priority.Behind);
    return () => store.prefetch(station, [], OWNER);
  }, [store, station, need, here]);
  const dry = here ? dryDayOf(store.getDay(station, today).row, need.split(",").map((d) => store.getDay(station, d).row)) : null;
  if (!dry?.is) return null;
  return (
    <>
      <SaidText said={drySaid(dry)} />
      <small className="tb-dry-why">
        <SaidText said={dryWhySaid(dry)} />
      </small>
    </>
  );
}
