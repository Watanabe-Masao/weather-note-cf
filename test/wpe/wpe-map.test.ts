// WPE の依存の図と変更差分の検査（Phase 1・V15-1-03、2026-12-01）。
// docs/wpe-map.md と test/wpe/op-versions.json は、この試験が作る（npm run wpe-map）。手で直さない。
//   - 図：登録した演算の needs・uses（shared/wpe/map.ts）と、使っている所（構文木で src を読む）から。
//   - 落とすもの：登録に無い演算を使う・知らない材料・循環（自分自身を含む）・入力や登録を書き換える演算・
//     段 2・3 の演算を画面で使う・中身を変えたのに版が同じ（指紋が記録と違う）。
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { type Asset, assetsOf } from "../../shared/wpe/assets";
import { cycleOf, MATERIALS, unknownDeps, wpeEdges, wpeMermaid } from "../../shared/wpe/map";
import { defineOp, type Op, opName, run } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import { PATTERNS, patternName } from "../../shared/wpe/patterns";
import { RECIPES, recipeName } from "../../shared/wpe/recipes";
import { REFERENCES, referenceName } from "../../shared/wpe/reference";
import type { Series } from "../../shared/wpe/types";
import { storageSites } from "./boundary";
import { fixturesFor, overFor, seriesFor, varsFor } from "./fixtures";
import { opPrints, opUsers } from "./opSources";

const DOC = resolve(__dirname, "../../docs/wpe-map.md");
const VERSIONS = resolve(__dirname, "op-versions.json");
const GOLDEN = resolve(__dirname, "op-golden.json");
/** 演算ごとの、決まった fixture での結果（JSON の文字）。 */
const goldenNow = (): Record<string, string> => Object.fromEntries(OPS.map((op) => [opName(op), JSON.stringify(varsFor(op).flatMap((id) => Object.entries(fixturesFor(op)).map(([k, vals]) => [id, k, run(op, seriesFor(id, vals, op.axis), overFor(op) as never)])))]));
const WRITE = !!process.env.WPE_MAP_WRITE;

function wpeMapDoc(users: Record<string, string[]>): string {
  const rows = OPS.map((o) => `| \`${opName(o)}\` | ${o.label} | ${o.stage} | ${o.grain} | ${o.needs.map((m) => `\`${m}\``).join("・")} | ${(o.uses ?? []).map((u) => `\`${u}\``).join("・") || "—"} | ${(users[opName(o)] ?? []).map((f) => `\`${f}\``).join("<br>") || "（まだ無い）"} |`);
  return [
    "# WPE の依存の図",
    "",
    "`shared/wpe/map.ts` が、登録した演算（`shared/wpe/registry.ts`）の `needs`・`uses` から作る図（`npm run wpe-map`）。手で直さない。使っている所は、`src` の import を構文木で読んで作る。",
    "演算を足す・変えると、試験（`test/wpe/wpe-map.test.ts`）がこの文書との違いを知らせる。線があることは、コードがそう書いてあるという意味だけ（実行時の記録は持たない：A07）。",
    "",
    "```mermaid",
    wpeMermaid(OPS, users),
    "```",
    "",
    "## 演算の一覧",
    "",
    "| 演算 | 何を出すか | 段 | 細かさ | 材料 | 使う演算 | 使っている所 |",
    "|---|---|---|---|---|---|---|",
    ...rows,
    "",
    "## 組み合わせ（ER-08）",
    "",
    "登録した演算の結果を合わせて1つのことを言うもの（`shared/wpe/recipes.ts`）。汎用の実行の仕組みは作らず、1つずつ関数で書く。",
    "",
    "| 組み合わせ | 何を言うか | 使う演算 |",
    "|---|---|---|",
    ...RECIPES.map((r) => `| \`${recipeName(r)}\` | ${r.label} | ${r.uses.map((u) => `\`${u}\``).join("・")} |`),
    "",
    "## パターン（第2層、第2回 R2-08）",
    "",
    "共通の特徴量（`series.features`）に当てる、版のある条件の組（`shared/wpe/patterns.ts`）。型は排他にせず、それぞれ「成り立つ・成り立たない・判定できない」と理由を返す。閾値は仮（高知の観測で確かめる）。",
    "",
    "| パターン | 何か | 変数 | 条件 |",
    "|---|---|---|---|",
    ...PATTERNS.map((d) => `| \`${patternName(d)}\` | ${d.label} | \`${d.var}\` | ${d.all.map((c) => `${c.feature} ${c.cmp} ${c.value}`).join("・")} |`),
    "",
    "## 比べる基準（ER-10）",
    "",
    "基準の定義（`shared/wpe/reference.ts`）。結果は使った定義の名前（id@版）と、採用した年・採用しなかった年のわけを持つ。",
    "",
    "| 基準 | 何か | 誰の | 期間 | 重み | 使う所 | 計算 |",
    "|---|---|---|---|---|---|---|",
    ...REFERENCES.map((r) => `| \`${referenceName(r)}\` | ${r.label} | ${r.provider === "JMA" ? "気象庁" : "Weather Note"} | ${r.period.kind === "fixed" ? `${r.period.from}〜${r.period.to}` : r.period.kind === "rolling" ? `直近 ${r.period.years} 年（見る日から数える）` : `その日の前の ${r.period.windows.join("・")} 日`} | ${r.weights?.join("・") ?? "—"} | ${r.usedIn.join("・")} | \`${r.code}\` |`),
    "",
    "## 解析資産の台帳（M1a・計画 3-4）",
    "",
    "`shared/wpe/assets.ts` の登録から作る（手で直さない）。検証状態は、確かめた条件（地点・取得の仕様）と研究で選んだ閾値と組で持つ。研究済みでも、公開の承認が無ければ画面・API に出さない。「研究は要らない」は「試験なしで公開してよい」ではない。",
    "",
    "| 資産 | 種類 | 検証状態 | 確かめた条件 | 研究で選んだ閾値 | データ | 主張 | 公開 | 使う資産 | 限界・言わないこと | 根拠 |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...assetsOf().map(ledgerRow),
    "",
    "## API の道と定時処理の段（Phase 2・V15-2-01）",
    "",
    "Worker の振り分けの形（`switch (url.pathname)` の case・`pathname.startsWith`・`=== \"/api/…\"`、accounts の入口）から道を作り、定時処理の `stage(…)` の名前とあわせて `test/wpe/api-routes.json` と比べる（`test/wpe/routes.ts`）。足した・消したら一覧を書き直す。画面側の取得経路の照合（`front.test.ts`）は、この道を正本に使う（文字があるだけの道は数えない）。",
    "",
    "## 時間の区切り（Phase 2・V15-2-02）",
    "",
    "演算に渡す系列は、`shared/wpe/bands.ts` で区切りに切る。区切りの正本は `shared/timeBands.ts`（`docs/time-bands.md`）。",
    "",
    "- **1日の中の区切り**（`bandSeries`）：午前・午後、3・6時間ごと、気象庁の最高・最低の範囲、太陽の8区分。1時間の値の入れ方は `hoursOf` と同じ（n 時の値は n:00 で入れ、from < n×60 ≤ to）。太陽基準の境目は1時間の端に寄せ、本当の境目と寄せたこと（snapped）を系列に残す。入る1時間が無い区切りは切らない（null）。",
    "- **日の範囲**（`recentDays`・`calendarDays`）：この日を含む直近 N 日（DS-11）と、暦の範囲。",
    "- **基準を混ぜない**（`bandMismatch`）：合わせる系列は同じ区切り・同じ基準だけ。組み合わせ（`recipe.wetCool`）は混ざった材料を断る。",
    "- 結果の `subject.band` に区切りの名前（`clock.half:pm` など）が残る。",
    "",
    "## 境目（V15-1-04）",
    "",
    "- **演算は画面と Worker で同じコード**：`shared/wpe` は `shared` の外を import せず、どちらかにしか無い物（端末の保存・画面・Worker の束縛）を使わない（`test/wpe/boundary.test.ts`）。Worker の型の確かめ（`tsconfig.worker.json`）にも `shared` が入っている。",
    "- **受け渡しは JSON**：系列と結果は JSON で往復でき、名前で走らせる入口 `runNamed`（`shared/wpe/registry.ts`）は、JSON を通した系列でも同じ答えを出す（同じ fixture で確かめる）。",
    "- **Worker の実行環境でも同じ答え**（ER-15・段階4）：本番と同じ互換性の日付・フラグの workerd（wrangler の unstable_startWorker）で、登録した演算すべての fixture での結果・名前で走らせた結果・降水のパターン・組み合わせを走らせ、Node の答えと JSON の文字まで同じかを比べる（`test/wpe/parity.test.ts`）。",
    "- **ブラウザでも同じ答え**（第5回 R5-06・V15-2-04）：同じ答え（`parityCases()`）を1つのファイルにまとめ、CI の「parity (browsers)」が Chromium と WebKit（Safari の仕組み）の空の頁で走らせて、Node の答えと文字まで比べる（`test/wpe/parity-browser.test.ts`・`e2e/parity.py`）。iPhone の実機の Safari とは同じではないので、正式に出す前には実機でも確かめる。",
    "- **未登録の取得経路**（第2回 R2-05）：Worker と、Worker も使う共通のコード（shared）から外へ取りに行く場所（fetch・retryingFetch・https の文字、fetch を呼ばずに渡す・別名にする所＝alias：第5回 R5-02）を識別子で `test/wpe/outbound.json` に登録し、取得の仕様の id か outside に分ける。増えたら落ちる。取得のコードが読む欄・値の許容範囲・時間の区切りも契約と突き合わせる（`test/wpe/contracts.test.ts`）",
    "- **画面側の取得経路**（段階4）：画面（`src`）・共通のコード（`shared`）・service worker から取りに行く場所（fetch（window.・globalThis.・self. を付けても）・sendBeacon・api・XMLHttpRequest・EventSource・WebSocket）・データの取得のまとめ fetchJson・fetch の別名（alias）を、行き先つきの識別子で `test/wpe/outbound-front.json` に登録する。行き先は URL として解いた origin で比べる（第5回 R5-02）。外へ直接取りに行く行き先・Worker に無い `/api/…`・理由の無い行き先の分からない取得・数の増えは落ちる。CSP（`public/_headers`）は、報告だけのモードと止めるモードのどちらの行も（ヘッダーの名前の大文字小文字を問わず）、ディレクティブごとの決まった許可値だけにする（必要なディレクティブが無い・値が無い・同じディレクティブが重なる、でも落ちる）（`test/wpe/front.test.ts`）。気象の値は Worker を通り、Worker 側は上の一覧で見張る。",
    "- **変更の影響**（ER-05）：変わったファイルから、変数の登録の `from` → 変数 → 演算（指紋と同じコードの範囲も）→ 組み合わせ → 使っている所をたどる（`test/wpe/impact.ts`、`npm run wpe-impact`）。PR では CI が実行のまとめに書く。",
    "- **D1 の表**は `docs/data-map.md`（4章）が正本。演算は D1 を読まない（読むのは呼ぶ側）。",
    "- **端末に置く物**（下の表、構文木で `src`・`shared` を読んで作る）。演算はどれも端末に置かない。",
    "",
    "| 置き場所 | キー・入れ物 | ファイル |",
    "|---|---|---|",
    ...storageSites().map((x) => `| ${x.kind} | \`${x.key}\` | \`${x.file}\` |`),
    "",
    "## 試験が落とすもの",
    "",
    "- 登録に無い演算を `uses` に書く・知らない材料を `needs` に書く（材料の名前は `shared/wpe/map.ts` の `MATERIALS`）",
    "- 循環（自分自身を使うのも含む）",
    "- 入力の系列や、演算の登録そのものを書き換える演算",
    "- 段 2・3（予定の型、A06）の演算を `src` で使う",
    "- 画面（`src`）から、共通のファイルを経由しても、段 2・3 の演算・公開していないパターンと組み合わせ・資産の台帳に届く（型だけの import は数えない。`test/wpe/assets.test.ts`）",
    "- 入力の指紋（`shared/wpe/digest.ts`）の SHA-256 が公表の値・node:crypto と違う・値や品質や疑問値や欠測の理由の訂正を見落とす・文字の中の区切りや配列の境目で違う入力が同じ指紋になる・時間の区切りの違いを見落とす（書式 2）・0:00 の値を前の日に振らない・指紋があるだけで、または保存したという申告だけで「再現できる」と言う（コミットと保存した指紋の一致が要る）・由来を付けると結果が変わる・データ不足で由来が消える（`test/wpe/provenance.test.ts`）。指紋は Node・Worker・ブラウザで同じ（parity）",
    "- 時間区間と関係（`shared/wpe/intervals.ts`）：接するだけを重なりにする・許す差で広げた区間を実際の共通の時間として返す・3値の積の順を誤る・不明の組を捨てる・成立と不明が並ぶのに complete にする・欠測があるだけで不成立を不明にする・地点や観測と予報や asOf や区切りのそろわない系列を合わせる・存在しない日付や後ろに余計な文字のある時刻を読む（区間・対象の期間・入力の期間で同じ読み方 `strictMsOf`）・候補が空のときに不正な関係や許す差や候補を「不成立」として返す（`test/wpe/intervals.test.ts`）",
    "- 組み合わせの答えが、資産・版・事例ごとの記録（`test/wpe/recipe-golden.json`）と違う・記録のある事例が消える・まだ記録の無い事例がある（`npm run wpe-map` で足す）・登録した組み合わせに事例が無い・境目の事例が名前のとおりの境目を確かめていない。答えが変わるなら版を上げる。欄を足すだけ（記録にある欄の値・型・意味が一切変わらない）なら、足した欄を名前で除いて記録と完全に一致することを確かめてから、版を保って記録し直せる（`WPE_GOLDEN_ADDED=\"id@版:欄\" npm run wpe-map`。記録し直したあとは、また全体の完全一致を守る）（`test/wpe/recipe-golden.test.ts`）",
    "- 雨と冷え込み（`recipe.rainCool@1`、`shared/wpe/rainCool.ts`）：研究済みの気温の計算（`tempChangePairs`：中の欠測は両端があれば計算・端の欠測は不明）と `temp.fallSharp@2` の閾値を使わない・前の日に終わった変化を数える・雨の欠測を「降っていない」にする（正常な 0 mm と区別しない）・区切りの本当の境目が違う系列を合わせる・由来に構成資産と値が残らない（`test/wpe/rainCool.test.ts`）",
    "- 公開の入口（`shared/wpe/gate.ts`）：許していないデータの用途・主張の用途を通す・公開の経路で未公開の資産や未公開の資産に頼る資産を通す・研究済みの資産を確かめた地点や取得の仕様（とその版）の外で公開に使う・研究で選んだ閾値を上書きした結果を研究済みのままにする・名前での公開の実行で段 2 の演算を走らせる・断ったのに結果を返す（`test/wpe/gate.test.ts`）",
    "- 資産の情報が登録と1対1でない・研究記録と違う検証状態（研究済みを暫定に戻すのも）・研究で選んだ閾値が定義と違う・確かめた条件の地点や取得の仕様が無い・研究で確かめた範囲より広い（無断の拡大）・研究で選んだ閾値を省く・取得の仕様の版が研究のときから変わった・根拠の文書が無い・資産の依存が登録に無いか輪になる・画面で使う演算や基準が公開でない・宣言した依存（uses・patterns）と、組み合わせごとのファイルが実際に import している演算（補助関数も）が違う（`test/wpe/assets.test.ts`）",
    "- 結果を変えたのに版が同じ：決まった fixture（`test/wpe/fixtures.ts`）での結果を `test/wpe/op-golden.json` に記録し、違うと落ちる。結果が変わる直しは版を上げる",
    "- 中身を変えたのに記録が古い：指紋（`defineOp({...})` の文字に、そのファイル全体と、そこから import する共通の関数・定数・参照表を足したもの）を `test/wpe/op-versions.json` に記録し、違うと落ちる。`npm run wpe-map` で記録し直せるのは、結果（golden）が変わらない演算だけ（変わっていれば記録し直しが止まる：外部レビュー ER-06）",
    "",
  ].join("\n");
}

const KIND: Record<Asset["kind"], string> = { op: "演算", pattern: "パターン", recipe: "組み合わせ", reference: "基準" };
const VER: Record<string, string> = { "no-research": "研究は要らない", provisional: "暫定", validated: "研究・検証済み", failed: "評価不合格", "on-hold": "保留", superseded: "旧版" };
function ledgerRow(a: Asset): string {
  const m = a.meta;
  if (!m) return `| \`${a.name}\` | ${KIND[a.kind]} | （登録が無い） | | | | | | | | |`;
  const cell = (xs: readonly string[] | undefined) => (xs?.length ? xs.join("・") : "—");
  return [
    `\`${a.name}\``,
    KIND[a.kind],
    VER[m.verification],
    m.scope ? `${m.scope.where.join("・")}・\`${m.scope.source}\`` : "—",
    m.researchParams ? Object.entries(m.researchParams).map(([k, v]) => `${k} ${v}`).join("・") : "—",
    cell(m.dataUses),
    cell(m.claimUses),
    m.published ? "する" : "しない",
    cell(a.deps.map((d) => `\`${d}\``)),
    [m.limits, ...(m.claimsNot ?? []).map((c) => `言わない：${c}`)].filter(Boolean).join("。"),
    cell(m.evidence?.map((e) => `\`${e}\``)),
  ].join(" | ").replace(/^/, "| ").replace(/$/, " |");
}

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

const sample = (op: Op<string>): Series =>
  seriesFor(
    varsFor(op)[0],
    [12.3, 15.1, 9.8, 15.1, 11].map((v) => ({ v, unit: "", q: "normal" as const, src: "JMA" })),
    op.axis,
  );

describe("WPE の依存の図（V15-1-03）", () => {
  const users = opUsers();

  if (WRITE)
    it("docs/wpe-map.md と op-versions.json を書く", () => {
      writeFileSync(DOC, wpeMapDoc(users));
      // 記録し直してよいのは、結果（golden）が変わらない演算だけ（ER-06）。結果が変わった演算は版を上げる（名前が変わり、新しく記録される）。
      const old = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>;
      const g = goldenNow();
      // 事例を足しただけ（前の行が全部、同じ値のまま残る）なら、版を保って記録し直せる（R4-14、OP_FIXTURES）。
      const rowsKept = (a: string, b: string) => {
        const now = new Map((JSON.parse(b) as [string, string, unknown][]).map(([id, c, r]) => [`${id}\u0000${c}`, JSON.stringify(r)]));
        return (JSON.parse(a) as [string, string, unknown][]).every(([id, c, r]) => now.get(`${id}\u0000${c}`) === JSON.stringify(r));
      };
      const changed = Object.keys(g).filter((k) => k in old && old[k] !== g[k] && !rowsKept(old[k]!, g[k]!));
      if (changed.length) throw new Error(`結果が変わった演算は、記録し直せない（版を上げる）：${changed.join("、")}`);
      writeFileSync(GOLDEN, `${JSON.stringify(g, null, 2)}\n`);
      writeFileSync(VERSIONS, `${JSON.stringify(Object.fromEntries(opPrints().map((p) => [p.name, p.print])), null, 2)}\n`);
    });

  it("docs/wpe-map.md が今のコードと同じ（npm run wpe-map）", () => {
    expect(readFileSync(DOC, "utf8")).toBe(wpeMapDoc(users));
  });

  it("登録に無い演算・知らない材料を使わない", () => {
    expect(unknownDeps()).toEqual([]);
    for (const op of OPS) expect(op.needs.length, opName(op)).toBeGreaterThan(0);
  });

  it("循環が無い（自分自身を使うのも含む）", () => {
    expect(cycleOf()).toBeNull();
  });

  it("検査そのものが効く：未登録・知らない材料・自分自身・輪を見つける", () => {
    const base = { ...OPS[0], version: 1 };
    const a = defineOp({ ...base, id: "t.a", uses: ["t.b@1"] });
    const b = defineOp({ ...base, id: "t.b", uses: ["t.a@1"] });
    const self = defineOp({ ...base, id: "t.self", uses: ["t.self@1"] });
    const odd = defineOp({ ...base, id: "t.odd", needs: ["snowDepth"], uses: ["t.none@1"] });
    expect(cycleOf([a, b])).toEqual(["t.a@1", "t.b@1", "t.a@1"]);
    expect(cycleOf([self])).toEqual(["t.self@1", "t.self@1"]);
    expect(unknownDeps([odd])).toEqual(["t.odd@1 → m:snowDepth", "t.odd@1 → t.none@1"]);
    expect(wpeEdges([odd]).map((e) => e.kind)).toEqual(["material", "op"]);
    // 入力を書き換える演算は、凍らせた系列で走らせると投げる
    const bad = defineOp({ ...base, id: "t.bad", compute: (_p, _q, s) => ((s.points as unknown as unknown[]).push(1), {}) });
    expect(() => run(bad, deepFreeze(sample(bad)))).toThrow();
  });

  it("入力の系列も、演算の登録も書き換えない（凍らせて走らせる）", () => {
    for (const op of OPS) {
      const s = deepFreeze(sample(op));
      const frozen = deepFreeze({ ...op, params: structuredClone(op.params) });
      expect(() => run(frozen, s), opName(op)).not.toThrow();
    }
  });

  it("段 2・3 の演算を画面で使わない（A06）", () => {
    for (const op of OPS.filter((o) => o.stage > 1)) expect(users[opName(op)] ?? [], opName(op)).toEqual([]);
  });

  it("結果を変えたら版を上げる（決まった fixture での結果が test/wpe/op-golden.json と同じ）", () => {
    const old = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>;
    const g = goldenNow();
    for (const [k, v] of Object.entries(g)) expect(v, `${k}：結果が記録と違う。版を上げる（npm run wpe-map で新しい版を記録）`).toBe(old[k]);
  });

  it("中身を変えたら記録し直す（指紋が test/wpe/op-versions.json と同じ。補助関数・定数・参照表も含む）", () => {
    const recorded = JSON.parse(readFileSync(VERSIONS, "utf8")) as Record<string, string>;
    const prints = opPrints();
    expect(prints.map((p) => p.name).sort()).toEqual(OPS.map(opName).sort());
    for (const p of prints) expect(p.print, `${p.name}：中身が記録と違う。結果（golden）が同じなら npm run wpe-map で記録し直す（結果が変わるなら版を上げる）`).toBe(recorded[p.name]);
  });

  it("材料の名前には言葉がある", () => {
    for (const [k, v] of Object.entries(MATERIALS)) expect(v, k).toBeTruthy();
  });
});
