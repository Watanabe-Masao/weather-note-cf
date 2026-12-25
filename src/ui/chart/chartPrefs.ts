// 日別の図の、人が選んで覚える物：隠した線（useHidden）と、線／幅の見せ方（useLook）。
import { useEffect, useState } from "react";
import type { ChartMetric } from "../../chartMetrics";

const HIDDEN_KEY = "weather-note:chart-hidden";
const LOOK_KEY = "weather-note:chart-look";

/** Which lines of an item are turned off, remembered per item on this device (a convenience only). */
export function useHidden(metric: ChartMetric) {
  const read = (): Record<string, string[]> => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}");
    } catch {
      return {};
    }
  };
  const [all, setAll] = useState(read);
  const hidden = new Set(all[metric.id] ?? metric.hiddenByDefault ?? []);
  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(all));
    } catch {
      // Not remembering the choice is harmless.
    }
  }, [all]);
  const toggle = (key: string) => {
    const next = new Set(hidden);
    if (!next.delete(key)) next.add(key);
    setAll({ ...all, [metric.id]: [...next] });
  };
  const reset = () => {
    const { [metric.id]: _, ...rest } = all;
    setAll(rest);
  };
  return { shown: (key: string) => !hidden.has(key), toggle, reset };
}

/**
 * 気温 drawn as lines (線) or as each day's 最高〜最低 bar (幅), remembered on this device (a
 * convenience only, like the lines turned off).
 */
type Look = "line" | "range";
export function useLook(): [Look, (l: Look) => void] {
  const [look, setLook] = useState<Look>(() => {
    try {
      return localStorage.getItem(LOOK_KEY) === "range" ? "range" : "line";
    } catch {
      return "line";
    }
  });
  const set = (l: Look) => {
    setLook(l);
    try {
      localStorage.setItem(LOOK_KEY, l);
    } catch {
      // Not remembering the choice is harmless.
    }
  };
  return [look, set];
}
