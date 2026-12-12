// break-check の判定の部品（試験から読めるように、本体とは別のファイルに置く。12/13 完了審査 T-01）。

/**
 * 落ちた知らせのうち「受け取った側」だけを返す（12/13 完了審査 T-01・Q1：期待の側の文字や検査の形に誤答の文字が入っていても、
 * 狙った誤答で落ちたとしない）。試験の道具の知らせ「expected 〈受け取った値〉 to be 〈期待〉」は「to …」の前だけ。
 * 自分で投げた知らせ（「…のはずが X」など、expected で始まらないもの）は、呼び出しの跡（"    at "）を除いた全文。
 */
export function receivedOf(messages) {
  return messages.flatMap((msg) => {
    const lines = String(msg).split("\n").filter((l) => !/^\s+at /.test(l));
    const head = lines.join("\n");
    const q = head.match(/expected '((?:[^'\\]|\\.)*)' (?:not )?to /);
    if (q) return [q[1]];
    const o = head.match(/expected ([\s\S]*?) (?:not )?to (?:be|equal|deeply|strictly|match|contain|include|have|satisfy|throw)\b/);
    if (o) return [o[1]];
    return /AssertionError/.test(head) ? [] : [head];
  });
}
