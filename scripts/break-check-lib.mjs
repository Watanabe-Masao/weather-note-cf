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

/**
 * 穴の状態（12/13 段1 の再審査 A-R2-03・B-R2-03、渡辺さん J8）。引き継ぎ（handover）は 2 種類：
 *   - kind "verified"：渡した先で埋まっている。どこで埋まっているか（evidence）が要る。無ければ「引き継ぎの根拠が無い」
 *   - kind "unverified"：持ち主が承認して、未確認のまま段2 などへ渡した。承認（approved）が要る。生き残っている壊し方の ID（items）を並べる
 * 種類の無い引き継ぎは、確かめ済みとも未確認とも数えない（「引き継ぎの種類が無い」）。
 */
export function holeStateOf(h, { filled, handed, resolve }) {
  if (filled) return { state: "埋まっている" };
  if (handed) {
    if (handed.kind === "verified") {
      // 根拠の文だけでなく、参照先（ref）が今もあり守られていること（継続性、12/13 外の審査 T2-08）。resolve が無いときは文だけで見る（部品の試験用）
      if (!handed.evidence) return { state: "引き継ぎの根拠が無い", to: handed.to };
      const r = resolve ? resolve(handed.ref) : { ok: true };
      return r.ok ? { state: "引き継ぎ済み", to: handed.to, evidence: handed.evidence } : { state: "引き継ぎの根拠が無い", to: handed.to, why: r.why };
    }
    if (handed.kind === "unverified") return handed.approved ? { state: "未確認として引き継いだ", to: handed.to, items: handed.items ?? [] } : { state: "未確認の引き継ぎが承認されていない", to: handed.to };
    return { state: "引き継ぎの種類が無い", to: handed.to };
  }
  return { state: (h.filledBy ?? []).length ? "一部" : "空いている" };
}

/**
 * 所の判定（4 段階、J8）：
 *   判定できない：一部だけ回した（--only）・結果が無い・戻したあと正常に通らない
 *   済んでいない：守られていない・無効・壊せなかった・未確認の壊し方がある、必須の決まりに壊し方 0、必須の穴が埋まらず正しく引き継がれていない
 *   範囲の中で済み：上のどれも無く、承認された未確認の引き継ぎだけが残る（何項目・何件かを出す）
 *   済み：未確認も残らない
 */
export function areaVerdictOf({ only, results, restoredAndGreen, noMutation, holes }) {
  if (only) return { verdict: "判定できない", why: "一部だけ回した（--only）" };
  if (!results.length) return { verdict: "判定できない", why: "結果が無い" };
  if (!restoredAndGreen) return { verdict: "判定できない", why: "戻したあと正常に通らない" };
  const bad = results.filter((r) => r.verdict !== "守られている").map((r) => `${r.mutation}（${r.verdict}）`);
  const ok = ["埋まっている", "引き継ぎ済み", "未確認として引き継いだ"];
  const openMust = holes.filter((h) => h.must && !ok.includes(h.state)).map((h) => `${h.hole}（${h.state}）`);
  const badHand = holes.filter((h) => ["引き継ぎの根拠が無い", "未確認の引き継ぎが承認されていない", "引き継ぎの種類が無い"].includes(h.state)).map((h) => `${h.hole}（${h.state}）`);
  if (bad.length || noMutation.length || openMust.length || badHand.length)
    return { verdict: "済んでいない", why: [...bad, ...noMutation.map((id) => `${id}（壊し方 0）`), ...openMust, ...badHand].join("、") };
  const unverified = holes.filter((h) => h.state === "未確認として引き継いだ").map((h) => ({ hole: h.hole, to: h.to, items: h.items }));
  if (unverified.length) return { verdict: "範囲の中で済み", unverified, why: `${unverified[0].to} へ未確認 ${unverified.length} 項目・${unverified.reduce((a, u) => a + u.items.length, 0)} 件` };
  return { verdict: "済み" };
}

/**
 * 検査の理由（落ちた試験 1 つについて）。誤答の文字が試験のファイルにも書いてあり（期待の側に当たりうる）、exact でもなく、
 * 理由（echoOk）も書いていなければ「無効」（12/13 再審査 B-R2-06：知らせが判定に効いていなかった）。
 */
export function catchReasonOf({ found, failed, broken, got, want, exact, echo, echoOk, checkHit = true }) {
  if (found !== 1) return `無効（試験の名前が ${found} 件に当たる）`;
  if (!failed) return "通った";
  if (broken) return "無効（構文・型・読み込み）";
  if (!(exact ? got.some((g) => g === want) : got.some((g) => g.includes(want)))) return "誤答を含まない失敗";
  if (echo && !exact && !echoOk) return "無効（誤答の文字が試験のファイルにもある。exact にするか、echoOk に理由を書く）";
  // 同じ誤答でも、狙った検査（expect に付けた印 c.check）で落ちていなければ無効（12/13 外の審査 T2-03）
  if (!checkHit) return "無効（誤答は合うが、狙った検査の印で落ちていない）";
  return "狙った誤答で落ちた";
}

/**
 * 確かめ済みの引き継ぎの参照先の決まり（rule）と、その台帳の結果（results）から、引き継ぎを確かめ済みと言えるか（12/13 段2 の設計 5 章、SA-08）。
 *   - 決まりに壊し方が 1 つも無ければ不合格（空のまま通らない）。壊し方の id の重なりも不合格。
 *   - 決まりが期待する id の集まり（expect）を持つなら、壊し方の id の集まりと同じであること（欠け・余り）。
 *   - どの壊し方も、結果で「守られている」こと（回していない・一部だけ回した結果も不合格）。
 */
export function refCheckOf(rule, results, { only = false } = {}) {
  const ids = (rule.mutations ?? []).map((m) => m.id);
  if (!ids.length) return { ok: false, why: `${rule.id} に壊し方が無い` };
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) return { ok: false, why: `${rule.id} の壊し方の id が重なる：${[...new Set(dup)].join("・")}` };
  if (rule.expect) {
    const missing = rule.expect.filter((id) => !ids.includes(id));
    const extra = ids.filter((id) => !rule.expect.includes(id));
    if (missing.length || extra.length) return { ok: false, why: `${rule.id} の壊し方が期待する id と違う（欠け：${missing.join("・") || "なし"}、余り：${extra.join("・") || "なし"}）` };
  }
  if (only) return { ok: false, why: "参照先の結果が一部だけ回したもの（--only）" };
  const bad = ids.filter((id) => !results.some((r) => r.rule === rule.id && r.mutation === id && r.verdict === "守られている"));
  return bad.length ? { ok: false, why: `${rule.id} で、守られていない・回していない壊し方：${bad.join("・")}` } : { ok: true };
}

/** 台帳の判定のうち、知らせなくてよい物。 */
const AREA_OK = ["済み", "範囲の中で済み", "期待どおり"];

/**
 * 毎日の確認（.github/workflows/break-check.yml、12/29 渡辺さん「毎日、夜中に回す」）：台帳ごとの結果を、台帳の壊し方と照らして、気づけていない物を集める。
 *   - ふつうの台帳は「守られている」でない壊し方、negative は出るはずの判定と違う物。
 *   - 結果に無い壊し方・結果が無い台帳・一部だけ回した結果は「確かめられなかった」に数える（黙って 0 件にしない）。
 *   - 壊し方は、決まり（rule）と id の両方で結果と照らす。同じ壊し方の結果が 2 つあれば、どちらが正しいか決められないので「確かめられなかった」。
 *   - 壊し方の無い必須の決まり・埋まらない必須の穴・根拠の切れた引き継ぎは、壊し方を 1 つずつ見ても出ないので、台帳の判定（areaVerdict）で見る（12/29 再審査 R3 の N01）。
 *   - 戻したあとに通らない試験があれば、その台帳の結果は信じられないので 1 件に数える。
 * negative は、判定そのものの確かめ（わざと「守られていない」と出させる物）なので、守られている数とは分けて数える。
 * ledgers：[{ name, ledger }]。results：{ 台帳の名前: 結果の JSON }。
 */
export function dailyOf(ledgers, results) {
  const failed = [];
  let total = 0;
  let negative = 0;
  for (const { name, ledger } of ledgers) {
    const all = ledger.rules.flatMap((r) => r.mutations.map((m) => ({ ...m, rule: r.id })));
    if (ledger.purpose === "negative") negative += all.length;
    total += all.length;
    const out = results[name];
    if (!out || out.only) {
      failed.push({ ledger: name, id: "（全部）", verdict: "確かめられなかった", why: out ? "一部だけ回した結果" : `結果が無い（途中で止まった。壊し方 ${all.length} 件）` });
      continue;
    }
    const before = failed.length;
    if (!out.restoredAndGreen) failed.push({ ledger: name, id: "（全部）", verdict: "戻しても通らない", why: out.afterError ?? ((out.afterFail ?? []).join("、") || "結果が無い") });
    for (const m of all) {
      const got = out.results.filter((x) => x.rule === m.rule && x.mutation === m.id);
      const r = got[0];
      if (got.length !== 1) failed.push({ ledger: name, id: m.id, verdict: "確かめられなかった", why: got.length ? `結果が ${got.length} つある：${m.why}` : m.why });
      else if (r.verdict !== (m.expectVerdict ?? "守られている")) failed.push({ ledger: name, id: m.id, verdict: r.verdict, why: m.why });
    }
    if (failed.length === before && !AREA_OK.includes(out.areaVerdict)) failed.push({ ledger: name, id: "（全部）", verdict: out.areaVerdict ?? "確かめられなかった", why: out.areaWhy ?? "台帳の判定が無い（途中で止まった）" });
  }
  return { total, negative, failed };
}

/** 毎日の確認の知らせ（issue の中身）。 */
export function dailyReport({ total, negative, failed }, { sha, url }) {
  if (!failed.length) return `壊して確かめる確認：${total - negative} 件すべて、壊すと狙った試験が気づいた。判定の確かめ ${negative} 件も、期待どおりの判定になった（${sha}、[実行の記録](${url})）。\n`;
  const cell = (s) => String(s ?? "").replaceAll("|", "\\|").replace(/\s+/g, " ").slice(0, 200);
  return [
    `壊して確かめる確認：${total} 件のうち、下の ${failed.length} 件を確かめられていない（${sha}、[実行の記録](${url})）。`,
    "",
    "アプリの動きが壊れたという知らせではない。画面や計算を移したあと、試験の守りが前の所に残っていることが多い。",
    "手元で `node scripts/break-check.mjs test/quality/rules/<台帳>.json --only <id>` を回し、壊す所・誤答・試験を今の作りに合わせる（`docs/runbook.md` の 1 章）。",
    "",
    "| 台帳 | id | 判定 | 壊し方 |",
    "|---|---|---|---|",
    ...failed.map((f) => `| ${cell(f.ledger)} | ${cell(f.id)} | ${cell(f.verdict)} | ${cell(f.why)} |`),
    "",
  ].join("\n");
}
