// 選び方（README 7.5）：点数の境目を越えた候補はすべて出す（数では切らない）。いちばん大事な1つを先頭に、残りは区切りごと。
import { P } from "./params";
import type { Insight, Picked, Section } from "./types";

const DAY_ORDER: Section[] = ["back", "ahead", "month", "day"];
const PAIR_ORDER: Section[] = ["premise", "other", "week"];
const ISSUE_ORDER: Section[] = ["issue"];

export function pick(all: Insight[], kind: "day" | "pair" | "issue"): Picked {
  const shown = all.filter((i) => i.must || i.score >= P.show);
  let lead: Insight | null;
  if (kind === "pair") lead = shown.find((i) => i.kind === "pair.sky") ?? null;
  // 発表と実績：その日の種類の結論（当たったか／ここまでの実績／どう動いてきたか）が先頭。
  else if (kind === "issue") lead = shown.find((i) => i.section === "day") ?? null;
  else {
    // 台風・強風は先頭。ほかは点数のいちばん高い1つ（同点は先に作った物）。
    lead = shown.find((i) => i.kind === "day.typhoon") ?? shown.find((i) => i.kind === "day.wind") ?? null;
    // その日のことを優先する：先の日との比べ（明日・来週・この先・次の日の朝）は先頭にしない（渡辺さん 11/29）。
    if (!lead) for (const i of shown) if (i.section !== "ahead" && (!lead || i.score > lead.score)) lead = i;
  }
  const order = kind === "pair" ? PAIR_ORDER : kind === "issue" ? ISSUE_ORDER : DAY_ORDER;
  const sections = order
    .map((section) => ({ section, items: shown.filter((i) => i !== lead && i.section === section).sort((p, q) => Number(!!q.must) - Number(!!p.must) || q.score - p.score) }))
    .filter((s) => s.items.length > 0);
  return { lead, sections };
}

/** 区切りの小さな見出し。 */
export function sectionLabel(section: Section, today: boolean): string {
  switch (section) {
    case "back": return today ? "昨日・先週と" : "1日前・1週前と";
    case "ahead": return today ? "この先は" : "1日後・1週後は";
    case "month": return "この1か月では";
    case "day": return today ? "今日は" : "この日は";
    case "premise": return "比べる条件";
    case "other": return "ほかの違い";
    case "week": return "週で見ると";
    case "issue": return "発表を通して見ると";
  }
}
