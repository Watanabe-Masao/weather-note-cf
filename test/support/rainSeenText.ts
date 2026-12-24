// 雨の札の言葉（「雨あり」「雨なし」）を、試験で読む文字にする。言わないときは空。
import { dayRainSeen } from "../../shared/claims/dayTile";
import type { Claim } from "../../shared/claims/types";
import { readSaid } from "../../shared/said";
import { dayRainSaid } from "../../shared/words/dayTile";

export function dayRainWord(c: Claim): string {
  const said = dayRainSaid(dayRainSeen(c));
  return said ? readSaid(said) : "";
}
