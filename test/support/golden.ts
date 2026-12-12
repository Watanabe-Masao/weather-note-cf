// 記録（golden）と見張りの一覧の読み書きの決まり（12/12 段1 rd-1e、docs/test-quality.md 5 章の 1「決まりを破っても通る」）。
// 前は、記録のファイルが無いと、その場の答えを書いて通っていた（消したり名前を変えたりすると、何を変えても通る）。
// 今は、書き直しの合図（環境変数）が無いのにファイルが無ければ落とす。書き直すのは、合図を付けて回し、理由を PR に書くときだけ。
import { existsSync } from "node:fs";

/** 記録のファイルが無いのに書き直しの合図も無ければ止める。合図があれば true（書いてよい）。 */
export function mayWrite(file: string | URL, env: string): boolean {
  if (process.env[env]) return true;
  if (!existsSync(file)) throw new Error(`記録のファイルがありません：${String(file)}（書き直すなら ${env}=1 を付けて回し、理由を PR に書く）`);
  return false;
}
