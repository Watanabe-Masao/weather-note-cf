// 体感が変わったわけの札の一言の下に添える、今日の空気の乾き（2026-12-29 渡辺さん「ここの一部で複合的に」）。当たる日だけ出し、ほかの日は何も描かない。
// 判定は shared/claims/dryDay.ts、文は shared/words/dryDay.ts。ここは要る日を頼んで描くだけ。線は高知市の基準で、札が高知だけなので、ここでは地点を見ない。
import { type CSSProperties, useEffect } from "react";
import { dryDayOf } from "../../../shared/claims/dryDay";
import { addDays } from "../../../shared/dates";
import { DRY_LINES } from "../../../shared/dryAir";
import { drySaid, dryWhySaid } from "../../../shared/words/dryDay";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { DATA } from "../../design/tokens";
import { ItemIcon } from "../icons";
import { SaidText } from "../SaidText";

const OWNER = "dry-day";

export function DryLine({ store, station, today }: { store: WeatherStore; station: string; today: string }) {
  const need = Array.from({ length: DRY_LINES.days }, (_, i) => addDays(today, i - DRY_LINES.days)).join(",");
  useEffect(() => {
    store.prefetch(station, need.split(","), OWNER, Priority.Behind);
    return () => store.prefetch(station, [], OWNER);
  }, [store, station, need]);
  const dry = dryDayOf(store.getDay(station, today).row, need.split(",").map((d) => store.getDay(station, d).row));
  if (!dry) return null;
  return (
    <span className="fwhy-air" style={{ "--fwhy-tone": DATA.humidity } as CSSProperties}>
      <ItemIcon id="humidity" />
      <b>
        <SaidText said={drySaid(dry)} />
      </b>
      <small>
        <SaidText said={dryWhySaid(dry)} />
      </small>
    </span>
  );
}
