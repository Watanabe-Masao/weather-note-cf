// 暦のシートの地点（今日の問いの答えはその地点の日の出入りで数える）。暦の本の扉は輪から遠いので、ここから受け取る。
import { createContext } from "react";
import type { Where } from "../../shared/dayParts";

export const KoyomiPlace = createContext<{ station: Where; placeName: string }>({ station: null, placeName: "" });
