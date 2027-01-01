// 仮説の問いと所感の結びが、何日も同じ形で続いていないかを数える（決まり：docs/lookback.md 2-2章）。
// 落とさず、印にする。続いていても、その日に合っていればそのままでよい。

/** 形ごとの「何日続いたら印にするか」。2026-11-17〜12-31 の45本で、問いは14本、結びは2本に付く線。 */
export const ECHOES = [
  { where: "sou.q", name: "仮説の問い", shape: "「なぜ・わけ」を問う形", days: 4, re: /なぜ|わけ/, of: (a) => a.sou?.q ?? "" },
  { where: "ahead.note", name: "所感の結び", shape: "感じた・驚いた・気になる、で結ぶ形", days: 3, re: /感じ|驚|印象|気にな|気にか|思い|思う/, of: (a) => lastSentence(a.ahead?.note) },
];

function lastSentence(text) {
  return (text ?? "").split("。").map((s) => s.trim()).filter(Boolean).at(-1) ?? "";
}

const dayBefore = (date) => new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10);

/**
 * この日から前へ、1日ずつさかのぼって同じ形が続いた日を数え、線に届いた物だけを返す。
 * 記事の無い日・前の構成の日で切る（間の空いた日を「続いた」と数えない）。
 * @param a この日の記事 @param byDate 日付 → 記事
 */
export function echoesOf(a, byDate) {
  return ECHOES.flatMap(({ where, name, shape, days, re, of }) => {
    const run = [];
    for (let x = a; x?.form === 2 && re.test(of(x)); x = byDate.get(dayBefore(x.date))) run.push(x);
    if (run.length < days) return [];
    const before = run.slice(1, days).map((x) => `${x.date}「${of(x)}」`).join("、");
    return [{ rule: "同じ形", where, msg: `${name}が、${shape}で${run.length}日続いている（${before}）。ほかの形でも言えないかを見る。この日に合っていれば、そのままでよい` }];
  });
}
