// 大事な決まりを、わざと壊して確かめる（docs/test-quality.md 4 章）。
//
//   node scripts/break-check.mjs test/quality/rules/compare.json [--only C07-a,C01-b] [--out result.json]
//
// 手順（壊し方 1 つずつ）：
//  1. 使い捨ての写し（git worktree、今の HEAD）を作る。本物のファイルは触らない
//  2. 正常のとき：固定の答えに今の実装が合うか（合わなければ「実装の不適合」）、落ちるはずの試験が実行されて通るか
//  3. 置き換えが正本にちょうど 1 か所当たるか（当たらなければ「壊せなかった」）
//  4. 壊したあと、効いたかを見る式が固定の答えに反したか（反しなければ「壊せなかった」：中身が同じ）
//  5. 落ちるはずの試験を回し、その試験が、壊して出た誤答で落ちたか（狙った理由）。
//     構文・型・読み込みの失敗や、誤答を含まない失敗は「無効な検出」
//  6. もとに戻し、戻ったこと（ファイルの中身が同じ）と、正常に通ることを確かめる
// golden の自動の書き直しは止める（UPDATE_GOLDEN を外し、CI=1）。試験・期待値・入力は触らない。
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, symlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { areaVerdictOf, catchReasonOf, holeStateOf, receivedOf, refCheckOf } from "./break-check-lib.mjs";

const args = process.argv.slice(2);
const ledgerPath = args.find((a) => a.endsWith(".json") && !a.startsWith("--"));
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const outPath = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
const repo = resolve(".");
const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));

// 1. 使い捨ての写し
const work = mkdtempSync(join(tmpdir(), "break-check-"));
const wt = join(work, "tree");
execFileSync("git", ["worktree", "add", "-q", "--detach", wt, "HEAD"], { cwd: repo });
symlinkSync(join(repo, "node_modules"), join(wt, "node_modules"));
const cleanup = () => {
  try { execFileSync("git", ["worktree", "remove", "--force", wt], { cwd: repo }); } catch { /* 片付けの失敗は結果に入れない */ }
  rmSync(work, { recursive: true, force: true });
};
process.on("exit", cleanup);
process.on("SIGINT", () => process.exit(130));

const env = { ...process.env, CI: "1" };
// 記録を書き直す合図は全部止める（UPDATE_GOLDEN と *_WRITE。12/13 外の審査 T1-10：AIR_WRITE・NOVALUE_WRITE などが写しに入っていた）
for (const k of Object.keys(env)) if (k === "UPDATE_GOLDEN" || /_WRITE$/.test(k)) delete env[k];

/** 正本の関数を呼んで結果を返す（esbuild で束ねて node で動かす。キャッシュを使わない） */
async function probe(module, expr) {
  const entry = join(work, `probe-${Math.random().toString(36).slice(2)}.ts`);
  const out = entry.replace(/\.ts$/, ".mjs");
  writeFileSync(entry, `import * as M from ${JSON.stringify(join(wt, module))};\nconst v = ${expr};\nprocess.stdout.write(JSON.stringify(v === undefined ? "__undefined__" : v));\n`);
  try {
    await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "silent" });
    const r = spawnSync(process.execPath, [out], { encoding: "utf8", env });
    if (r.status !== 0) return { error: (r.stderr || "").split("\n").find((l) => l.trim()) ?? "失敗" };
    return { value: JSON.parse(r.stdout) };
  } catch (e) {
    return { error: String(e.message ?? e).split("\n")[0] };
  }
}

/** 試験を回して、名前ごとの結果を返す（vitest の JSON） */
function runTests(files) {
  const out = join(work, `vitest-${Math.random().toString(36).slice(2)}.json`);
  spawnSync("npx", ["vitest", "run", ...files, "--reporter=json", `--outputFile=${out}`, "--maxWorkers=2"], { cwd: wt, env, encoding: "utf8" });
  if (!existsSync(out)) return { error: "vitest の結果が無い", tests: [] };
  // 試験の資材（test/ の下）が書き換わっていたら、その結果は使わない（記録の書き直しが混ざった。T1-10）
  const touched = execFileSync("git", ["status", "--porcelain", "--", "test"], { cwd: wt, encoding: "utf8" }).trim();
  if (touched) {
    execFileSync("git", ["checkout", "--", "test"], { cwd: wt });
    execFileSync("git", ["clean", "-fdq", "--", "test"], { cwd: wt });
    return { error: `試験を回したら試験の資材が書き換わった（${touched.split("\n").length} 件）`, tests: [] };
  }
  const j = JSON.parse(readFileSync(out, "utf8"));
  const tests = j.testResults.flatMap((f) =>
    f.assertionResults.length
      ? f.assertionResults.map((a) => ({ file: f.name.replace(wt + "/", ""), name: a.fullName, status: a.status, messages: a.failureMessages ?? [] }))
      : [{ file: f.name.replace(wt + "/", ""), name: "(ファイル)", status: f.status === "failed" ? "failed" : "empty", messages: [f.message ?? ""] }],
  );
  return { tests };
}

const BROKEN_BUILD = /SyntaxError|TypeError|ReferenceError|Cannot find module|Failed to load|Transform failed|is not a function|is not defined/;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const results = [];
const failedBy = new Map(); // 試験の名前 → 落ちた壊し方
const ranMutations = [];

for (const rule of ledger.rules) {
  // 2. 正常のとき：固定の答えに合うか
  const fit = [];
  for (const a of rule.answers) {
    const p = await probe(a.module, a.expr);
    fit.push({ expr: a.expr, expect: a.expect, got: p.value, error: p.error, ok: !p.error && same(p.value, a.expect) });
  }
  const unfit = fit.filter((f) => !f.ok);
  for (const m of rule.mutations) {
    if (only && !only.includes(m.id)) continue;
    const r = { rule: rule.id, mutation: m.id, why: m.why };
    results.push(r);
    if (unfit.length) {
      r.verdict = "実装の不適合";
      r.detail = unfit.map((f) => `${f.expr} は ${JSON.stringify(f.expect)} のはずが ${f.error ?? JSON.stringify(f.got)}`);
      continue;
    }
    // 落ちるはずの試験がまだ無い壊し方（段2 の受け口の 17 件など）は、回さずに「未確認」とする。守られているとは数えない。
    // 空のまま回すと全部の試験を壊し方ごとに走らせることになり、何も確かめないまま時間だけかかる（12/13 段2 工程 1）。
    if (!m.catch.length) {
      r.verdict = "未確認（落ちるはずの試験が無い）";
      continue;
    }
    const catchFiles = [...new Set(m.catch.map((c) => c.file))];
    const base = runTests(catchFiles);
    const baseMiss = m.catch.filter((c) => !base.tests.some((t) => t.file === c.file && t.name.includes(c.test) && t.status === "passed"));
    if (base.error || baseMiss.length) {
      r.verdict = "未確認";
      r.detail = [base.error ?? `正常のときに落ちるはずの試験が通っていない・見つからない：${baseMiss.map((c) => c.test).join("、")}`];
      continue;
    }
    // 3. 当たるか
    const file = join(wt, m.file);
    const orig = readFileSync(file, "utf8");
    const hits = orig.split(m.find).length - 1;
    if (hits !== 1) {
      r.verdict = "壊せなかった";
      r.detail = [`置き換えが ${hits} か所に当たる（1 か所でない）`];
      continue;
    }
    // 部品（tsx）の中の壊し方は、関数の式で探れない（描くので）。探り（probe）を持たない壊し方は、効いたかを「落ちるはずの試験が
    // catch.wrong の誤答で落ちること」だけで見る（12/12、1 日の所 D9）。catch.wrong は必ず書く。
    const answer = m.probe ? rule.answers.find((a) => a.module === m.probe.module && a.expr === m.probe.expr) : null;
    if (!m.probe && m.catch.some((c) => !c.wrong)) {
      r.verdict = "壊せなかった";
      r.detail = ["探りの無い壊し方は、落ちるはずの検査ごとに catch.wrong（出るはずの誤答）が要る"];
      continue;
    }
    try {
      writeFileSync(file, orig.replace(m.find, m.replace));
      // 4. 効いたか（固定の答えに反したか）
      const after = m.probe ? await probe(m.probe.module, m.probe.expr) : { value: m.catch.map((c) => c.wrong).join(" / ") };
      if (after.error) {
        r.verdict = "壊せなかった";
        r.detail = [`壊したあと正本が動かない：${after.error}`];
        continue;
      }
      if (m.probe && (!answer || same(after.value, answer.expect))) {
        r.verdict = "壊せなかった";
        r.detail = [answer ? "壊しても答えが同じ" : "効いたかを見る式に、固定の答えが無い"];
        continue;
      }
      if (!m.probe) r.detail = ["探りなし（部品の中の壊し方）：落ちるはずの試験が書いた誤答で落ちるかだけで見る"];
      r.wrong = after.value;
      ranMutations.push(m.id);
      // 5. 試験を回す
      const run = runTests(catchFiles);
      if (run.error) {
        r.verdict = "未確認";
        r.detail = [`壊したあとの試験の結果が取れない：${run.error}`];
        continue;
      }
      for (const t of run.tests.filter((t) => t.status === "failed")) failedBy.set(`${t.file} › ${t.name}`, [...(failedBy.get(`${t.file} › ${t.name}`) ?? []), m.id]);
      const wrongText = typeof after.value === "string" ? after.value : JSON.stringify(after.value);
      const hit = m.catch.map((c) => {
        const ts = run.tests.filter((t) => t.file === c.file && t.name.includes(c.test));
        const failed = ts.filter((t) => t.status === "failed");
        const msg = failed.flatMap((t) => t.messages).join("\n");
        // 狙った理由：落ちた知らせに、壊して出る誤答が入っている。試験の入力が効いたかを見る式と違うときは、台帳の catch.wrong に、その試験で出るはずの誤答を書く
        const want = c.wrong ?? wrongText;
        // 試験の名前が 1 つに決まらなければ自動で合格にしない（Q2）。誤答は受け取った側だけで探す（T-01）。
        const got = receivedOf(failed.flatMap((t) => t.messages));
        // 誤答の文字が試験のファイルにも書いてある（期待の側に入りうる）とき、exact でも理由（echoOk）でもなければ無効（12/13 T-01・再審査 B-R2-06）
        const echo = !c.exact && readFileSync(join(wt, c.file), "utf8").includes(want);
        // 検査の印（c.check）：試験の expect に付けた印（expect(x, "印")）で落ちたかを見る。同じ誤答がほかの検査でも出るときに使う（T2-03）
        const checkHit = c.check ? failed.some((t) => t.messages.some((m) => String(m).includes(`${c.check}: `))) : true;
        const reason = catchReasonOf({ found: ts.length, failed: failed.length, broken: BROKEN_BUILD.test(msg), got, want, exact: !!c.exact, echo, echoOk: c.echoOk, checkHit });
        return { ...c, echo, found: ts.length, failed: failed.length, message: msg.split("\n")[0].slice(0, 200), received: got.map((g) => g.slice(0, 160)), reason };
      });
      r.catch = hit;
      // 検査が複数あるときは、全部が狙った誤答で落ちたときだけ「守られている」（T-04・Q5）。当たらない検査は結果に残る。
      r.verdict = hit.every((h) => h.reason === "狙った誤答で落ちた") ? "守られている" : hit.some((h) => h.reason.startsWith("無効") || h.reason === "誤答を含まない失敗") ? "無効な検出" : "守られていない";
    } finally {
      // 6. もとに戻す
      writeFileSync(file, orig);
      if (readFileSync(file, "utf8") !== orig) throw new Error(`${m.file} を戻せなかった`);
    }
  }
}

// 戻したあと、正常に通るか（台帳の試験を全部）
const allFiles = [...new Set(ledger.rules.flatMap((r) => r.mutations.flatMap((m) => m.catch.map((c) => c.file))))];
const after = runTests(allFiles);
const afterFail = after.tests.filter((t) => t.status === "failed").map((t) => `${t.file} › ${t.name}`);
const everyFail = ranMutations.length > 1 ? [...failedBy].filter(([, ms]) => ms.length === ranMutations.length).map(([t]) => t) : [];

const summary = { ledger: ledgerPath, only: !!only, head: execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(), at: new Date().toISOString(), results, restoredAndGreen: !after.error && after.tests.length > 0 && afterFail.length === 0, afterFail, afterError: after.error ?? null, failsOnEveryMutation: everyFail };
const text = JSON.stringify(summary, null, 1);
if (outPath) writeFileSync(outPath, text + "\n");
// 確かめ済みの引き継ぎの参照先（ref: { ledger, rule }）が今もあり、その決まりの壊し方が、参照先の結果で全部守られているか（継続性、12/13 外の審査 T2-08）
function resolveRef(ref) {
  if (!ref?.ledger || !ref?.rule) return { ok: false, why: "参照先（ref の ledger・rule）が書いていない" };
  const lp = join(wt, "test/quality/rules", `${ref.ledger}.json`);
  if (!existsSync(lp)) return { ok: false, why: `台帳 ${ref.ledger} が無い` };
  const l = JSON.parse(readFileSync(lp, "utf8"));
  const rule = l.rules.find((r) => r.id === ref.rule);
  if (!rule) return { ok: false, why: `${ref.ledger} に決まり ${ref.rule} が無い` };
  const rp = join(wt, "test/quality/rules", `${ref.ledger}.result.json`);
  if (!existsSync(rp)) return { ok: false, why: `${ref.ledger} の結果が無い` };
  const out = JSON.parse(readFileSync(rp, "utf8"));
  // 壊し方 0・id の重なり・期待する id との違い・一部だけ回した結果も不合格にする（12/13 段2 の設計 5 章、SA-08）
  const r = refCheckOf(rule, out.results ?? [], { only: !!out.only });
  return r.ok ? r : { ok: false, why: `${ref.ledger} の ${r.why}` };
}
// 穴（パッケージの「確かめられないこと」）：所ごとに、埋まっていない穴を見せる。必須の決まりに関わる穴が残れば、所は済みにしない
const holes = (ledger.holes ?? []).map((h) => {
  const verdicts = (h.filledBy ?? []).flatMap((id) => results.filter((r) => r.rule === id).map((r) => r.verdict));
  const filled = (h.filledBy ?? []).length > 0 && verdicts.length > 0 && verdicts.every((v) => v === "守られている") && !h.open;
  // 持ち主が別の所の穴は、台帳の handover に種類つきで書く（外の審査 R-13、12/12 渡辺さん。種類は 12/13 再審査 J8）。
  const handed = (ledger.handover ?? []).find((x) => x.hole === h.hole);
  return { ...h, ...holeStateOf(h, { filled, handed, resolve: resolveRef }) };
});
summary.holes = holes;
// 必須の決まりに壊し方が 0 のもの、どの穴の句にも当たらない fills（T-03・T-06）
const noMutation = ledger.rules.filter((r) => (r.weight ?? "必須") === "必須" && !r.mutations.length).map((r) => r.id);
// fills は「パッケージ：穴の句」と頭に型の名前を付けて書いてもよい（12/13 再審査 B-R2-08：頭が付いていて、ほぼ全部が当たらなかった）。
const holeOfFill = (f) => (ledger.holes ?? []).find((h) => [h.hole, `${h.package}：${h.hole}`].some((name) => f === name || f.startsWith(`${name}（`)));
const strayFills = ledger.rules.flatMap((r) => (r.fills ?? []).filter((f) => !holeOfFill(f)).map((f) => `${r.id}：${f}`));
summary.noMutation = noMutation;
summary.strayFills = strayFills;
// 所の済み：全部の壊し方を回し（--only ではない）、全部が守られ、戻したあと正常に通り、必須の穴が残らず、必須の決まりに壊し方 0 が無い（Q3・Q4）
// 所の判定は 4 段階（12/13 再審査 A-R2-03・B-R2-03、渡辺さん J8）。areaDone は「済み」のときだけ true（範囲の中で済みは false、判定できないは null）。
// 判定の確かめ専用の台帳（purpose "negative"、12/13 再審査 A-R2-02）：壊し方ごとに出るはずの判定（expectVerdict）を書き、
// 判定がそのとおりかだけを見る。ふつうの台帳の合格の数には入れない。
const negative = ledger.purpose === "negative";
for (const r of results) {
  const m = ledger.rules.flatMap((x) => x.mutations).find((x) => x.id === r.mutation);
  if (m?.expectVerdict) r.asExpected = r.verdict === m.expectVerdict;
}
const av = negative
  ? only
    ? { verdict: "判定できない", why: "一部だけ回した（--only）" }
    : results.length && summary.restoredAndGreen && results.every((r) => r.asExpected)
      ? { verdict: "期待どおり" }
      : { verdict: "期待と違う", why: results.filter((r) => !r.asExpected).map((r) => `${r.mutation}（${r.verdict}）`).join("、") }
  : areaVerdictOf({ only, results, restoredAndGreen: summary.restoredAndGreen, noMutation, holes });
summary.areaVerdict = av.verdict;
summary.areaWhy = av.why ?? null;
summary.unverified = av.unverified ?? [];
summary.excluded = ledger.excluded ?? [];
summary.areaDone = negative || av.verdict === "判定できない" ? null : av.verdict === "済み";
if (outPath) writeFileSync(outPath, JSON.stringify(summary, null, 1) + "\n");
for (const r of results) console.log(`${r.mutation.padEnd(8)} ${r.asExpected === undefined ? "" : r.asExpected ? "［期待どおり］" : "［期待と違う］"}${r.verdict}${r.wrong !== undefined ? `（誤答 ${JSON.stringify(r.wrong)}）` : ""}${r.detail ? `：${r.detail.join(" / ")}` : ""}`);
console.log(`戻したあと正常に通る：${summary.restoredAndGreen ? "はい" : `いいえ（${after.error ?? (afterFail.join("、") || "結果が無い")}）`}`);
for (const r of results) for (const c of r.catch ?? []) if (c.echo) console.log(`  ${r.mutation} の誤答「${c.wrong ?? r.wrong}」は試験のファイルにも書いてある（期待の側に当たりうる。exact にするか、誤答だけに出る文字に）`);
for (const r of results) for (const c of r.catch ?? []) if (c.reason !== "狙った誤答で落ちた") console.log(`  ${r.mutation} の検査「${c.test.slice(0, 60)}」：${c.reason}`);
if (noMutation.length) console.log(`必須の決まりで壊し方が 0：${noMutation.join("、")}`);
if (strayFills.length) console.log(`どの穴の句にも当たらない fills：${strayFills.join("、")}`);
if (everyFail.length) console.log(`どの壊し方でも落ちた試験（数えない・調べる候補）：${everyFail.join("、")}`);
for (const h of holes.filter((h) => h.state !== "埋まっている")) console.log(`穴（${h.package}${h.must ? "・必須" : ""}）${h.state}${h.to ? `（${h.to}）` : ""}${h.items?.length ? `［${h.items.join("・")}］` : ""}${h.why ? `（${h.why}）` : ""}：${h.hole}${h.open ? `（${h.open}）` : ""}`);
for (const x of summary.excluded) console.log(`所に入れないと決めたもの：${x.what}${x.items?.length ? `［${x.items.join("・")}］` : ""}（${x.when}：${x.why}）`);
console.log(`${negative ? "判定の確かめ" : "所が済んだか"}：${av.verdict}${av.why ? `（${av.why}）` : ""}`);
