// 状態の型に新しい状態を足したとき、読む所の書き忘れを型の検査が止めるかを、実際に 1 つずつ足して確かめる。
//
//   npm run silent-types              確かめる（CI の check が毎回これを回す。手元で約 2 分）
//   npm run silent-types -- --only 名前,…   その型だけ確かめる（直している途中に）
//   npm run silent-types -- --write   もう止まる型・消えた型を、一覧から外す（足しはしない）
//
// 何も止まらない型（素通りの型）は test/types/silent.json に載せる。落とすのは 3 つ：
//   ・一覧に無い型が素通りになった（新しい型を足した・止まる書き方を元に戻した）
//   ・一覧にある型の定義を変えたのに、素通りのまま（触るときに一緒に直す。docs/thread-rules.md）
//   ・一覧にあるのに、もう止まる・もう無い（一覧を減らし忘れた）
// 止める必要が無い型（読む側で状態を分けない物など）は、一覧に why（わけ）を書けば残せる。
// why の無い行は 2026-12-28 に始めたときからある物だけ。main の一覧と比べるので、手で足しても、def を書き換えても通らない。
//
// 言えないこと：読む所が 1 つでも止まれば「止まる」と数える。足す状態は目印の欄だけを持つので、同じ欄を持つ状態を足したときは
// 止まらないことがある。型の名前を付けずに欄へ直に書いた状態は見ない。計算や扱いの間違いは見ない。
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LEDGER = "test/types/silent.json";
/** 見る所：状態の層・重さの層と、事実の型。 */
const DIRS = ["shared/claims", "shared/weight"];
const FILES = ["shared/facts.ts"];
/** 足す状態の名前。どの型にも無い字にし、型ごとに変える（同じ字だと、2 つの型に一緒に足したとき、間の受け渡しの誤りが隠れる）。 */
const newState = (name) => `zz_new_${name}`;

/** from から、深さ 0 の「;」までと、深さ 0 の「|」で分けた部分。字とコメントの中は数えない。 */
function readUnion(text, from) {
  const parts = [];
  let depth = 0;
  let part = "";
  for (let i = from; i < text.length; i++) {
    if (text.startsWith("/*", i)) {
      i = text.indexOf("*/", i) + 1;
      continue;
    }
    if (text.startsWith("//", i)) {
      i = text.indexOf("\n", i) - 1;
      continue;
    }
    const ch = text[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      const end = text.indexOf(ch, i + 1);
      part += text.slice(i, end + 1);
      i = end;
      continue;
    }
    if ("{([<".includes(ch)) depth++;
    if ("})]".includes(ch) || (ch === ">" && text[i - 1] !== "=")) depth--;
    if (depth === 0 && (ch === "|" || ch === ";")) {
      if (part.trim()) parts.push(part.trim());
      part = "";
      if (ch === ";") return { end: i, parts };
      continue;
    }
    part += ch;
  }
  throw new Error("型の終わりの「;」が見つからない");
}

/** 1 つのファイルの、状態の型。add は後ろへ足す字。null は、状態を足す形が分からない物（見ていない、と出す）。 */
export function statesIn(file, text) {
  return [...text.matchAll(/^export type (\w+)(?:<[^=]*>)?\s*=/gm)].flatMap((m) => {
    let { end, parts } = readUnion(text, m.index + m[0].length);
    const def = createHash("sha256").update(parts.join("|").replace(/\s+/g, " ")).digest("hex").slice(0, 12);
    // 「共通の欄 & (状態 | 状態)」は、かっこの中へ足す。
    const inner = parts.length === 1 && /^[\w\s&]+\((.*)\)$/s.exec(parts[0]);
    if (inner) {
      parts = readUnion(`${inner[1]};`, 0).parts;
      end = text.lastIndexOf(")", end);
    }
    const word = parts.some((p) => /^"[^"]*"$/.test(p));
    if (parts.length < 2 && !word) return [];
    const mark = parts.map((p) => /^\{\s*(?:readonly )?(\w+): "[^"]*"/.exec(p)?.[1]).find(Boolean);
    const add = mark ? ` | { ${mark}: "${newState(m[1])}" }` : word ? ` | "${newState(m[1])}"` : null;
    return [{ id: `${file}#${m[1]}`, name: m[1], file, end, add, def }];
  });
}

export function allStates(root = ".") {
  const files = [...DIRS.flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith(".ts")).sort().map((f) => `${d}/${f}`)), ...FILES];
  return files.flatMap((f) => statesIn(f, readFileSync(join(root, f), "utf8")));
}

/**
 * 一覧と、いまの結果を比べる。silent は素通りだった型の id、base は main の一覧（無ければ見ない）。
 * 直すこと（problems）と、一覧から外してよい id（drop）を返す。
 */
export function judge(states, silent, ledger, base) {
  const problems = [];
  const drop = [];
  const by = new Map(states.map((s) => [s.id, s]));
  for (const id of silent) {
    const row = ledger[id];
    if (row?.why?.trim()) continue;
    if (!row) problems.push(`${id}：新しい状態を足しても、型の検査が何も止めない。読む所を default の無い switch か、種類を全部並べた表にする（例 shared/claims/fetched.ts・shared/weight/minLow.ts）。止める必要が無ければ ${LEDGER} に why を書いて載せる`);
    else if (row.def !== by.get(id).def || (base && base[id]?.def !== row.def)) problems.push(`${id}：定義を変えたのに、素通りのまま。触るときに、読む所も止まる形に一緒に直す（docs/thread-rules.md）。止める必要が無ければ why を書く`);
  }
  for (const id of Object.keys(ledger)) {
    if (silent.includes(id)) continue;
    drop.push(id);
    problems.push(`${id}：${by.has(id) ? "もう止まる" : "この名前の型はもう無い"}。npm run silent-types -- --write で一覧から外す`);
  }
  return { problems, drop };
}

const errorsOf = (cwd, config) =>
  new Promise((done, fail) =>
    execFile(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "-p", config, "--incremental", "false", "--tsBuildInfoFile", "null"], { cwd, maxBuffer: 1 << 26 }, (err, out, stderr) => {
      const n = (out.match(/error TS/g) ?? []).length;
      // 型の誤りを 1 つも出さずに失敗したのは、道具が動かなかったとき。素通りとは数えない。
      if (err && n === 0) fail(new Error(`tsc が動かなかった：${stderr || out || err.message}`));
      else done(n);
    }),
  );
/** 記事の材料を作る台本。ふだんは、これを読む試験の型の検査（tsconfig.test.json）で一緒に見られている。写しの中だけの設定で見る。 */
const SCRIPTS = { name: "tsconfig.scripts-only.json", body: { extends: "./tsconfig.worker.json", compilerOptions: { types: ["node"], noUnusedLocals: false }, include: ["scripts/lookback-facts.ts", "scripts/lookback-around-facts.ts"] } };
/** 画面・Worker・記事の台本の順に見て、どこかで止まれば、残りは見なくてよい。 */
const errors = async (cwd) => (await errorsOf(cwd, "tsconfig.app.json")) || (await errorsOf(cwd, "tsconfig.worker.json")) || (await errorsOf(cwd, SCRIPTS.name));

/** 写しに状態を足して、型の検査が止まるかを見る。見たら元に戻す。 */
async function stops(w, states) {
  const before = new Map([...new Set(states.map((s) => s.file))].map((f) => [f, readFileSync(join(w, f), "utf8")]));
  for (const [f, text] of before) {
    // 後ろから足す：前の場所がずれない。
    const out = states.filter((s) => s.file === f).sort((a, b) => b.end - a.end).reduce((t, s) => t.slice(0, s.end) + s.add + t.slice(s.end), text);
    writeFileSync(join(w, f), out);
  }
  const n = await errors(w);
  for (const [f, text] of before) writeFileSync(join(w, f), text);
  return n > 0;
}

/**
 * 写しの中で状態を足して、素通りだった id を返す。いまのファイルには触らない。
 * 素通りのはずの型（expected）は、先にまとめて足す。1 つも止まらなければ、全部が素通りと分かる（1 つずつ見る時間を省く）。
 */
async function findSilent(states, expected) {
  const top = mkdtempSync(join(tmpdir(), "silent-types-"));
  try {
    const workers = Array.from({ length: Math.max(1, Math.min(4, availableParallelism()) - 1) }, (_, i) => join(top, String(i)));
    for (const w of workers) {
      for (const p of ["src", "shared", "worker", "scripts", "package.json", "worker-configuration.d.ts", "tsconfig.app.json", "tsconfig.worker.json"]) cpSync(p, join(w, p), { recursive: true });
      writeFileSync(join(w, SCRIPTS.name), JSON.stringify(SCRIPTS.body));
      symlinkSync(resolve("node_modules"), join(w, "node_modules"));
    }
    if (await errors(workers[0])) throw new Error("何も足す前から型の誤りがある。先に npm run typecheck を通す");
    const silent = new Set();
    const together = states.filter((s) => expected.includes(s.id));
    if (together.length && !(await stops(workers[0], together))) for (const s of together) silent.add(s.id);
    const left = states.filter((s) => !silent.has(s.id));
    await Promise.all(
      workers.map(async (w) => {
        for (let s = left.shift(); s; s = left.shift()) if (!(await stops(w, [s]))) silent.add(s.id);
      }),
    );
    return states.map((s) => s.id).filter((id) => silent.has(id));
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
}

/** main の一覧。取れない（始めの PR・main を取っていない手元）ときは null。 */
function baseLedger(ref) {
  try {
    return JSON.parse(execFileSync("git", ["show", `${ref}:${LEDGER}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    return null;
  }
}

async function main(args) {
  if (args.includes("--write") && args.includes("--only")) throw new Error("--write は全部を見たときだけ使える");
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
  const all = allStates();
  const unseen = all.filter((s) => !s.add);
  const states = all.filter((s) => s.add && (!only || only.includes(s.name)));
  const inScope = (id) => !only || only.includes(id.split("#")[1]);
  const ledger = Object.fromEntries(Object.entries(JSON.parse(readFileSync(LEDGER, "utf8"))).filter(([id]) => inScope(id)));
  const silent = await findSilent(states, Object.keys(ledger));
  console.log(`状態の型 ${states.length} 個に状態を 1 つずつ足した：止まる ${states.length - silent.length}・素通り ${silent.length}`);
  if (!only && unseen.length) console.log(`見ていない形の型 ${unseen.length} 個：${unseen.map((s) => s.name).join("、")}`);
  const { problems, drop } = judge(states, silent, ledger, baseLedger(process.env.SILENT_BASE ?? "origin/main"));
  if (args.includes("--write")) {
    for (const id of drop) delete ledger[id];
    writeFileSync(LEDGER, `${JSON.stringify(ledger, null, 2)}\n`);
    console.log(`一覧から外した ${drop.length} 個`);
  }
  const rest = args.includes("--write") ? problems.filter((p) => !drop.some((id) => p.startsWith(`${id}：`))) : problems;
  for (const p of rest) console.error(`✗ ${p}`);
  if (rest.length) process.exitCode = 1;
  else console.log(`一覧（${LEDGER}）と合っている`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
