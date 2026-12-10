// 入力の指紋と解析の由来の試験（WPE M1a PR 2、設計 第3版 6章、反証 MD-T05〜T07）。
// 守ること：SHA-256 が公表の値・node:crypto と同じ／正規化（数の書き方・欄の順・欠測）／日の振り分け（0:00 は前の日）／
//   値・品質・疑問値・出どころ・欠測の理由の訂正を見つけ、どの日かまで絞る（T05）／指紋があっても実体が無ければ再現できるとは言わない（T06）／
//   データ不足でも由来が残る（T07）／由来を付けても結果は run と同じ（今の golden を弱めない、MD-18）。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { canonicalPoint, compareDigest, DIGEST_FORMAT, dayOfPoint, inputDigest, sha256 } from "../../shared/wpe/digest";
import { opName, run } from "../../shared/wpe/op";
import { READER_NAMES, restore, type SavedEntry, savedEntries, verifyRegistered, verifySaved } from "../../research/wpe-common/verify";
import { type InputOrigin, PROVENANCE_CONTRACT, provenanceOf, type ReproEvidence, reproducibilityOf, runTraced } from "../../shared/wpe/provenance";
import { OPS } from "../../shared/wpe/registry";
import type { Series, Val } from "../../shared/wpe/types";
import { FIXTURES, overFor, seriesFor, varsFor } from "./fixtures";
import { hourly } from "./parity";

const node = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

describe("SHA-256（WPE の中の実装）", () => {
  it("公表の試験の値と同じ（FIPS 180-2 の例）", () => {
    expect(sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
    expect(sha256("a".repeat(1_000_000))).toBe("cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
  });

  it("node:crypto と同じ（長さの境目 0〜200・日本語・絵文字・区切りの文字）", () => {
    const pieces = ["a", "あ", "℃", "🌧", "\u001f", "\n", "0.1"];
    for (let n = 0; n <= 200; n++) {
      const s = Array.from({ length: n }, (_, i) => pieces[(i * 7 + n) % pieces.length]).join("");
      expect(sha256(s), `長さ ${n}`).toBe(node(s));
    }
  });
});

const v = (x: number, extra: Partial<Extract<Val, { v: number }>> = {}): Val => ({ v: x, unit: "℃", q: "normal", src: "JMA", ...extra });

describe("正規化と日の振り分け", () => {
  it("数の書き方を1つに：18.4 と 18.40 は同じ・-0 は 0・NaN と無限は投げる", () => {
    expect(canonicalPoint("t", v(18.4))).toBe(canonicalPoint("t", v(Number("18.40"))));
    expect(canonicalPoint("t", v(-0))).toBe(canonicalPoint("t", v(0)));
    expect(() => canonicalPoint("t", v(Number.NaN))).toThrow();
    expect(() => canonicalPoint("t", v(Number.POSITIVE_INFINITY))).toThrow();
  });

  it("欄の順は値の書き方によらない（{q, v} と {v, q}）", () => {
    const a = { src: "JMA", q: "normal", unit: "℃", v: 1 } as Val;
    expect(canonicalPoint("t", a)).toBe(canonicalPoint("t", v(1)));
  });

  it("MI-09：文字の中の区切りや配列の境目で、違う入力が同じ行・同じ指紋にならない（書式 2）", () => {
    expect(canonicalPoint("t", v(1, { src: "JMA" }))).not.toBe(canonicalPoint("t", v(1, { src: "J\u001fMA" })));
    expect(canonicalPoint("t", v(1, { src: "a,b" }))).not.toBe(canonicalPoint("t", v(1, { src: "a" })));
    const s = twoDays();
    const r1 = inputDigest({ ...s, asOf: { cutoff: "x", receipts: ["a,b", "c"] } });
    const r2 = inputDigest({ ...s, asOf: { cutoff: "x", receipts: ["a", "b,c"] } });
    expect(r1.digest).not.toBe(r2.digest);
    expect(DIGEST_FORMAT).toBe(2);
  });

  it("MI-08：時間の区切り（組・区切り・基準・日・本当の境目・端に寄せたか）が違えば、指紋が違う。表示名だけの違いは同じ", () => {
    const s = twoDays();
    const am = { set: "clock.half", id: "am", label: "午前", basis: "clock" as const, date: "2026-12-04", fromMin: 0, toMin: 720, snapped: false };
    const d = (b: typeof am | undefined) => inputDigest({ ...s, band: b }).digest;
    const base = d(am);
    expect(d(undefined)).not.toBe(base);
    for (const ch of [{ set: "sun.day" }, { id: "pm" }, { basis: "sun" as const }, { date: "2026-12-05" }, { fromMin: 30 }, { toMin: 690 }, { snapped: true }]) expect(d({ ...am, ...ch } as typeof am), JSON.stringify(ch)).not.toBe(base);
    expect(d({ ...am, label: "ごぜん" })).toBe(base);
  });

  it("欠測も、理由つきで入れる（欠測と無い点は違う）", () => {
    expect(canonicalPoint("t", { none: "absent" })).not.toBe(canonicalPoint("t", { none: "pending" }));
  });

  it("時別は区間の終わりの時刻：0:00 の値は前の日。+09:00 つきでも同じ。日別は t の日", () => {
    expect(dayOfPoint({ grain: "1h" }, "2026-12-06T00:00")).toBe("2026-12-05");
    expect(dayOfPoint({ grain: "1h" }, "2026-12-06T00:00+09:00")).toBe("2026-12-05");
    expect(dayOfPoint({ grain: "1h" }, "2026-12-06T01:00")).toBe("2026-12-06");
    expect(dayOfPoint({ grain: "1d" }, "2026-12-06")).toBe("2026-12-06");
    expect(dayOfPoint({ grain: "1h" }, "3")).toBe("-");
  });
});

/** 2日（48時間）の気温。 */
const twoDays = (edit: (vals: (number | null)[]) => void = () => {}): Series => {
  const vals: (number | null)[] = Array.from({ length: 48 }, (_, i) => 10 + Math.round(Math.sin(i / 4) * 50) / 10);
  edit(vals);
  return { ...hourly("hour.temp", "temp", "℃", vals, "2026-12-04T00:00"), source: "jma.hourly" };
};
const at = (s: Series, i: number, val: Val): Series => ({ ...s, points: s.points.map((p, j) => (j === i ? { ...p, val } : p)) });

describe("入力の指紋：訂正を見つけ、どの日かまで絞る（MD-T05）", () => {
  const base = twoDays();
  const d0 = inputDigest(base);

  it("同じ系列からは同じ指紋（形：書式の版・全体・見出し・日ごと 2 日・点 48）", () => {
    expect(inputDigest(twoDays())).toEqual(d0);
    expect(d0.format).toBe(DIGEST_FORMAT);
    expect(d0.days.map((d) => [d.date, d.points])).toEqual([["2026-12-04", 24], ["2026-12-05", 24]]);
    expect(compareDigest(d0, inputDigest(twoDays()))).toEqual({ same: true });
  });

  it("同じ取得の仕様のまま、1つの値が直された（18.4 → 18.6 に当たる 0.2 の訂正）→ その日だけ違う", () => {
    const fixed = at(base, 30, v(((base.points[30].val as { v: number }).v + 0.2)));
    expect(compareDigest(d0, inputDigest(fixed))).toEqual({ same: false, head: false, days: ["2026-12-05"], comparable: true });
  });

  it("品質・疑問値・出どころ・打ち切り・欠測の理由の変化も見つける", () => {
    const p = base.points[5].val as Extract<Val, { v: number }>;
    for (const changed of [v(p.v, { q: "partial" }), v(p.v, { doubt: true }), v(p.v, { src: "アメダス" }), v(p.v, { bound: "atLeast" })]) {
      expect(compareDigest(d0, inputDigest(at(base, 5, changed))).same, JSON.stringify(changed)).toBe(false);
    }
    const missing = at(base, 5, { none: "absent" });
    expect(compareDigest(inputDigest(missing), inputDigest(at(base, 5, { none: "pending" })))).toMatchObject({ same: false, days: ["2026-12-04"] });
  });

  it("24時（翌日 0:00 の時刻）の訂正は、前の日の訂正として出る", () => {
    expect(base.points[23].t).toBe("2026-12-05T00:00");
    expect(compareDigest(d0, inputDigest(at(base, 23, v(99))))).toMatchObject({ days: ["2026-12-04"] });
  });

  it("見出し（期間・地点・観測か予報か）が違えば、日は同じでも違うと出る", () => {
    expect(compareDigest(d0, inputDigest({ ...base, where: "47898" }))).toEqual({ same: false, head: true, days: [], comparable: true });
    expect(compareDigest(d0, inputDigest({ ...base, origin: "fc" })).same).toBe(false);
  });

  it("書式の版が違う指紋とは比べない", () => {
    expect(compareDigest({ ...d0, format: d0.format + 1 }, d0)).toEqual({ same: false, head: false, days: [], comparable: false });
  });
});

const HEAD = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
const FIX = "fixture.temp-change.normal";
/** アメダスの保存データ（research/wpe-prep）。対象の期間の記録が無く演算が走らないので、一覧（saved.json）には載せない（最終確認 最終-02 の B）。 */
const AMEDAS_ENTRY: SavedEntry = {
  id: "research.amedas-74182-20261124",
  basis: "saved-research",
  file: "research/wpe-prep/amedas_74182_20261124_12.json",
  sha256: "7be1c44c47633e63505141107cab3164798864921318fd1f0daaf0e9883c8035",
  reader: "amedas-hourly-temp@1",
  commit: "9a26337bd54e752414479edee6fdaba6f224199b",
  assets: ["temp.change@2", "ref.tempRiseNormal@2"],
  prints: { "temp.change@2": "5c793b9ff064" },
};
const entry = (id: string): SavedEntry => savedEntries().find((e) => e.id === id)!;
/** 登録した保存物から、登録した読み取りで、今の入力と条件を作る（呼ぶ側が別の系列を差し込まない）。 */
const restored = (id: string) => {
  const e = entry(id);
  return restore(e.reader, readFileSync(e.file), e.file);
};
const originOf = (id: string): InputOrigin => {
  const v = verifyRegistered(id);
  if (!v.ok) throw new Error(v.why);
  return { kind: "verified", evidence: v.evidence };
};

describe("再現の区分：確かめる側の証拠が無ければ、再現できるとは言わない（MD-T06、完了審査 MC-04・MF-01、限定の確認 MR-01・MR-02）", () => {
  const s = twoDays();
  it("本番の日々のデータは追跡まで・失ったデータは再現できない", () => {
    expect(reproducibilityOf({ kind: "production" })).toEqual({ kind: "traceable" });
    expect(reproducibilityOf({ kind: "lost", why: "元のデータが無い" })).toEqual({ kind: "not-reproducible", why: "元のデータが無い" });
  });

  it("登録した保存物は、どれも今のコードで確かめられる", () => {
    for (const e of savedEntries()) expect(verifySaved(e), e.id).toMatchObject({ ok: true });
  });

  it("確かめる側の証拠があり、保存物から読んだ入力が今の入力と同じで、構成資産も証拠にあるときだけ再現できる", () => {
    const o = originOf(FIX);
    const { series } = restored(FIX).inputs;
    expect(provenanceOf("temp.change@2", {}, { series }, o, {}, [{ asset: "ref.tempRiseNormal@2", kind: "reference" }]).reproducibility).toEqual({
      kind: "reproducible",
      basis: "fixture",
      ref: `${entry(FIX).file}@${entry(FIX).commit}`,
    });
    // 入力が違う（呼ぶ側が、別の系列で同じ証拠を使う）
    expect(provenanceOf("temp.change@2", {}, { series: s }, o).reproducibility).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("指紋が違う") });
    // 証拠が確かめていない資産
    expect(provenanceOf("hour.mean@4", {}, { series }, o).reproducibility).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("確かめていない") });
    // 証拠に無い構成資産を使った → 追跡まで（MR-02）
    expect(provenanceOf("temp.change@2", {}, { series }, o, {}, [{ asset: "ref.sameHourBefore@1", kind: "reference" }]).reproducibility).toEqual({ kind: "traceable" });
  });

  it("MR-01：保存実体から固定 fixture の入力と条件を復元し、同じ結果（op-golden.json の記録）を得る", () => {
    const e = entry(FIX);
    const raw = JSON.parse(readFileSync(e.file, "utf8")) as { asset: string; case: [string, string] };
    const v = verifyRegistered(FIX);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const { inputs, params } = restored(FIX);
    const op = OPS.find((o) => opName(o) === raw.asset)!;
    const t = runTraced(op, inputs.series, { kind: "verified", evidence: v.evidence }, v.evidence.params as never);
    expect(t.provenance.reproducibility).toMatchObject({ kind: "reproducible", basis: "fixture" });
    expect(params).toEqual(v.evidence.params);
    const golden = JSON.parse((JSON.parse(readFileSync(join(__dirname, "op-golden.json"), "utf8")) as Record<string, string>)[raw.asset]) as [string, string, unknown][];
    const want = golden.find(([id, k]) => id === raw.case[0] && k === raw.case[1]);
    expect(want, `${raw.asset} ${raw.case.join(" ")} の記録`).toBeDefined();
    expect(JSON.parse(JSON.stringify(t.result))).toEqual(want![2]);
  });

  it("呼ぶ側が同じ形で書いた証拠（偽物）は、証拠としない。確かめた証拠は書き換えられない", () => {
    const d = inputDigest(s).digest;
    const fake: ReproEvidence = { basis: "saved-research", ref: "research/x", sha256: "0".repeat(64), commit: HEAD, digests: { series: d }, assets: ["temp.change@2"], prints: {}, params: {} };
    expect(reproducibilityOf({ kind: "verified", evidence: fake }, [{ name: "series", digest: inputDigest(s) }])).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("証拠ではない") });
    const o = originOf(FIX) as { evidence: { digests: Record<string, string>; prints: Record<string, string>; params: Record<string, number> } };
    expect(() => {
      o.evidence.digests.series = "x";
    }).toThrow();
    expect(() => {
      o.evidence.prints["temp.change@2"] = "x";
    }).toThrow();
    expect(() => {
      o.evidence.params.win = 9;
    }).toThrow();
  });

  it("確かめる側が断る：保存物が無い・中身が記録と違う・記録が無い・コミットが無い・資産の版が無い・中身から入力を作れない", () => {
    const base = AMEDAS_ENTRY;
    expect(verifySaved({ ...base, file: "research/wpe-prep/無い.json" })).toEqual({ ok: false, why: expect.stringContaining("保存物が無い") });
    expect(verifySaved({ ...base, sha256: "0".repeat(64) })).toEqual({ ok: false, why: expect.stringContaining("記録と違う") });
    expect(verifySaved({ ...base, sha256: "" })).toEqual({ ok: false, why: expect.stringContaining("SHA-256 の記録が無い") });
    expect(verifySaved({ ...base, commit: "0123456789abcdef0123456789abcdef01234567" })).toEqual({ ok: false, why: expect.stringContaining("コードの版") });
    expect(verifySaved({ ...base, commit: "HEAD; rm -rf /" })).toEqual({ ok: false, why: expect.stringContaining("コードの版") });
    expect(verifySaved({ ...base, assets: ["temp.change@1"] })).toEqual({ ok: false, why: expect.stringContaining("台帳に無い") });
    // 別の形の保存物を、違う読み取りで読む → 作れない
    expect(verifySaved({ ...base, reader: "wpe-case@1" })).toEqual({ ok: false, why: expect.stringContaining("保存物から入力を作れない") });
    expect(verifyRegistered("無い")).toEqual({ ok: false, why: expect.stringContaining("登録していない保存物") });
  });

  it("MR-01：読み取りは登録した物だけ。呼ぶ側の関数は受け取らず、無関係な保存ファイルから証拠を作れない", () => {
    const base = entry(FIX);
    expect(verifySaved({ ...base, reader: "my-loader" })).toEqual({ ok: false, why: expect.stringContaining("登録していない読み取り") });
    expect(verifySaved({ ...base, reader: "constructor" })).toEqual({ ok: false, why: expect.stringContaining("登録していない読み取り") });
    // 呼ぶ側が load を添えても使わない（型の外から渡しても、読むのは登録した読み取り）
    const sneaky = { ...base, load: () => ({ series: s }) } as SavedEntry;
    const v = verifySaved(sneaky);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.evidence.digests.series).toBe(inputDigest(restored(FIX).inputs.series).digest);
    expect(v.evidence.digests.series).not.toBe(inputDigest(s).digest);
    // 無関係な保存ファイル（このリポジトリの package.json）：中身の記録を合わせても、登録した読み取りで入力を作れない
    const sha = createHash("sha256").update(readFileSync("package.json")).digest("hex");
    for (const reader of READER_NAMES) expect(verifySaved({ ...base, file: "package.json", sha256: sha, reader }).ok, reader).toBe(false);
  });

  it("MR-02：構成資産・参照値が書かれていない・演算の指紋の記録が無い・記録と今の指紋が違う、は断る", () => {
    const base = entry(FIX);
    expect(verifySaved({ ...base, assets: ["temp.change@2"] })).toEqual({ ok: false, why: expect.stringContaining("構成資産・参照値が書かれていない：ref.tempRiseNormal@2") });
    expect(verifySaved({ ...base, prints: {} })).toEqual({ ok: false, why: expect.stringContaining("指紋の記録が無い：temp.change@2") });
    expect(verifySaved({ ...base, prints: { "temp.change@2": "000000000000" } })).toEqual({ ok: false, why: expect.stringContaining("今の実行コードの指紋が違う") });
    // 記録の指紋は、試験の記録（op-versions.json）と同じ（コードを変えて記録し直すと、ここも合わせることになる）
    const versions = JSON.parse(readFileSync(join(__dirname, "op-versions.json"), "utf8")) as Record<string, string>;
    for (const e of savedEntries()) for (const [a, p] of Object.entries(e.prints)) expect(p, `${e.id} ${a}`).toBe(versions[a]);
  });

  it("最終-02：アメダスの保存データは、読めても演算が走らない（対象の期間が無い）ので証拠を作らない。本番と同じく traceable のまま", () => {
    const v = verifySaved(AMEDAS_ENTRY);
    expect(v).toEqual({ ok: false, why: expect.stringMatching(/temp\.change@2 を実行できない.*frame/) });
    const { series } = restore(AMEDAS_ENTRY.reader, readFileSync(AMEDAS_ENTRY.file), AMEDAS_ENTRY.file).inputs;
    expect(series).toMatchObject({ var: "hour.temp", where: "74182", origin: "obs" });
    expect(series.frame).toBeUndefined();
    expect(provenanceOf("temp.change@2", {}, { series }, { kind: "production" }).reproducibility).toEqual({ kind: "traceable" });
    // 一覧に載っている保存物は、どれも演算が実際に走る（確かめる側が走らせてから証拠を作る）
    for (const e of savedEntries()) {
      const { inputs, params } = restored(e.id);
      for (const a of e.assets) {
        const op = OPS.find((o) => opName(o) === a);
        if (op) expect(() => run(op, inputs.series, params as never), `${e.id} ${a}`).not.toThrow();
      }
    }
  });

  it("最終-01：保存した条件と、実際に使った条件を、既定を補って照らす。同じ証拠で win を 1 → 2 にすると再現できるとは言わない", () => {
    const v = verifyRegistered(FIX);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const o: InputOrigin = { kind: "verified", evidence: v.evidence };
    const { series } = restored(FIX).inputs;
    const op = OPS.find((x) => opName(x) === "temp.change@2")!;
    expect(v.evidence.params).toEqual({});
    // 保存した {} と、実行の { win: 1, x: 2 }（既定を全部書いたもの）は同じ条件
    expect(runTraced(op, series, o).provenance.params).toEqual({ win: 1, x: 2 });
    expect(runTraced(op, series, o).provenance.reproducibility).toMatchObject({ kind: "reproducible" });
    expect(runTraced(op, series, o, { win: 1, x: 2 } as never).provenance.reproducibility).toMatchObject({ kind: "reproducible" });
    // 条件を変えると、結果も変わり、再現できるとは言わない
    const w2 = runTraced(op, series, o, { win: 2 } as never);
    expect(w2.result).not.toEqual(run(op, series));
    expect(w2.provenance.reproducibility).toEqual({ kind: "not-reproducible", why: expect.stringContaining("条件が違う（win）") });
    expect(runTraced(op, series, o, { x: 3 } as never).provenance.reproducibility).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("（x）") });
  });

  it("証拠を作る関数（issueEvidence）を import してよいのは、確かめる側（research/wpe-common/verify.ts）だけ", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (n === "node_modules" || n.startsWith(".")) continue;
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(n)) files.push(p);
      }
    };
    for (const r of ["src", "shared", "worker", "research", "test", "scripts"]) walk(r);
    const users = files.filter((f) => /\bissueEvidence\b/.test(readFileSync(f, "utf8")) && f !== "shared/wpe/provenance.ts" && f !== "test/wpe/provenance.test.ts");
    expect(users).toEqual(["research/wpe-common/verify.ts"]);
  });

  it("本番のデータの由来は、指紋を持っていても traceable のまま", () => {
    const p = provenanceOf("temp.change@2", { win: 2 }, { series: s }, { kind: "production" }, { series: [{ period: "2026-12-04", fetchedAt: "2026-12-05T01:10:00Z", fixed: true }] });
    expect(p.inputs[0].digest.digest).toMatch(/^[0-9a-f]{64}$/);
    expect(p.inputs[0].source).toEqual({ id: "jma.hourly", spec: 1 });
    expect(p.inputs[0].fetched).toEqual([{ period: "2026-12-04", fetchedAt: "2026-12-05T01:10:00Z", fixed: true }]);
    expect(p.reproducibility).toEqual({ kind: "traceable" });
    expect(p.contract).toBe(PROVENANCE_CONTRACT);
  });
});

describe("由来を付けても、結果は今と同じ。データ不足でも由来が残る（MD-T07・MD-18）", () => {
  it("すべての演算・すべての fixture で、runTraced の結果は run と同じ", () => {
    for (const op of OPS)
      for (const id of varsFor(op))
        for (const [k, vals] of Object.entries(FIXTURES)) {
          const s = seriesFor(id, vals, op.axis);
          const t = runTraced(op, s, { kind: "production" }, overFor(op) as never);
          expect(t.result, `${opName(op)} ${id} ${k}`).toEqual(run(op, s, overFor(op) as never));
          expect(t.provenance.asset).toBe(opName(op));
        }
  });

  it("データ不足（short）でも、使った入力・パラメータ・指紋が残る", () => {
    const op = OPS.find((o) => opName(o) === "temp.change@2")!;
    const s = hourly("hour.temp", "temp", "℃", [null, null, null, null], "2026-12-04T00:00");
    const t = runTraced(op, s, { kind: "production" });
    expect("short" in t.result).toBe(true);
    expect(t.provenance.inputs.map((i) => [i.name, i.var, i.digest.points])).toEqual([["series", "hour.temp", 4]]);
    expect(Object.keys(t.provenance.params).length).toBeGreaterThan(0);
  });

  it("MC-05：演算が使う基準の名前と版が、由来の構成資産に残る。asOf の受け取りの一覧は写す（元を書き換えても由来は変わらない）", () => {
    const tc = runTraced(OPS.find((o) => opName(o) === "temp.change@2")!, twoDays(), { kind: "production" });
    expect(tc.provenance.components).toEqual([{ asset: "ref.tempRiseNormal@2", kind: "reference" }]);
    const hm = runTraced(OPS.find((o) => opName(o) === "hour.mean@4")!, twoDays(), { kind: "production" });
    expect(hm.provenance.components).toEqual([{ asset: "ref.sameHourBefore@1", kind: "reference" }]);
    const receipts = ["2026-12-05T05:00", "2026-12-05T11:00"];
    const p = provenanceOf("temp.change@2", {}, { series: { ...twoDays(), asOf: { cutoff: "2026-12-05T11:00", receipts } } }, { kind: "production" });
    receipts.push("2026-12-05T17:00");
    expect(p.inputs[0].asOf?.receipts).toEqual(["2026-12-05T05:00", "2026-12-05T11:00"]);
  });

  it("上書きしたパラメータは、実際の値として由来に残る", () => {
    const op = OPS.find((o) => opName(o) === "temp.change@2")!;
    const key = Object.keys(op.params)[0];
    const t = runTraced(op, twoDays(), { kind: "production" }, { [key]: 3 } as never);
    expect(t.provenance.params[key]).toBe(3);
  });
});
