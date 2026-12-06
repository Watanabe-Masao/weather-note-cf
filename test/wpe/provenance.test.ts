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
import { verifySaved } from "../../research/wpe-common/verify";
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
/** 確かめる側を通した fixture の出どころ（固定の fixture も、保存した研究のデータと同じ道を通す。完了審査 MF-01）。 */
const fixtureOrigin = (asset: string, s: Series, ref = "test/wpe/fixtures.ts"): InputOrigin => {
  const v = verifySaved({ basis: "fixture", file: ref, commit: HEAD, assets: [asset], load: () => ({ series: s }) });
  if (!v.ok) throw new Error(v.why);
  return { kind: "verified", evidence: v.evidence };
};

describe("再現の区分：確かめる側の証拠が無ければ、再現できるとは言わない（MD-T06、完了審査 MC-04・MF-01）", () => {
  const s = twoDays();
  it("本番の日々のデータは追跡まで・失ったデータは再現できない", () => {
    expect(reproducibilityOf({ kind: "production" })).toEqual({ kind: "traceable" });
    expect(reproducibilityOf({ kind: "lost", why: "元のデータが無い" })).toEqual({ kind: "not-reproducible", why: "元のデータが無い" });
  });

  it("確かめる側の証拠（保存物の実体・コミット・資産の版・入力の指紋）があり、今の入力と同じときだけ再現できる", () => {
    const o = fixtureOrigin("temp.change@2", s);
    expect(provenanceOf("temp.change@2", {}, { series: s }, o).reproducibility).toEqual({ kind: "reproducible", basis: "fixture", ref: `test/wpe/fixtures.ts@${HEAD}` });
    // 入力が違う
    const other = twoDays().points.map((p, i) => (i === 3 && "v" in p.val ? { ...p, val: { ...p.val, v: p.val.v + 0.1 } } : p));
    expect(provenanceOf("temp.change@2", {}, { series: { ...s, points: other } }, o).reproducibility).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("指紋が違う") });
    // 証拠が確かめていない資産
    expect(provenanceOf("hour.mean@4", {}, { series: s }, o).reproducibility).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("確かめていない") });
  });

  it("呼ぶ側が同じ形で書いた証拠（偽物）は、証拠としない。確かめた証拠は書き換えられない", () => {
    const d = inputDigest(s).digest;
    const fake: ReproEvidence = { basis: "saved-research", ref: "research/x", sha256: "0".repeat(64), commit: HEAD, digests: { series: d }, assets: ["temp.change@2"] };
    expect(reproducibilityOf({ kind: "verified", evidence: fake }, [{ name: "series", digest: inputDigest(s) }])).toMatchObject({ kind: "not-reproducible", why: expect.stringContaining("証拠ではない") });
    const o = fixtureOrigin("temp.change@2", s);
    expect(() => {
      (o as { evidence: { digests: Record<string, string> } }).evidence.digests.series = "x";
    }).toThrow();
  });

  it("確かめる側が断る：保存物が無い・中身が記録と違う・コミットが無い・資産の版が無い・中身から入力を作れない", () => {
    const base = { basis: "saved-research" as const, file: "research/wpe-prep/amedas_74182_20261124_12.json", commit: HEAD, assets: ["temp.change@2"], load: () => ({ series: s }) };
    expect(verifySaved({ ...base, file: "research/wpe-prep/無い.json" })).toEqual({ ok: false, why: expect.stringContaining("保存物が無い") });
    expect(verifySaved({ ...base, sha256: "0".repeat(64) })).toEqual({ ok: false, why: expect.stringContaining("記録と違う") });
    expect(verifySaved({ ...base, commit: "0123456789abcdef0123456789abcdef01234567" })).toEqual({ ok: false, why: expect.stringContaining("コードの版") });
    expect(verifySaved({ ...base, commit: "HEAD; rm -rf /" })).toEqual({ ok: false, why: expect.stringContaining("コードの版") });
    expect(verifySaved({ ...base, assets: ["temp.change@1"] })).toEqual({ ok: false, why: expect.stringContaining("台帳に無い") });
    expect(verifySaved({ ...base, load: () => { throw new Error("形が違う"); } })).toEqual({ ok: false, why: expect.stringContaining("形が違う") });
    expect(verifySaved(base)).toMatchObject({ ok: true, evidence: { basis: "saved-research", commit: HEAD } });
  });

  it("保存した研究のデータ（research/wpe-prep のアメダス）を、保存物の中身から読んで確かめる。ファイルの記録が変われば断る", () => {
    const file = "research/wpe-prep/amedas_74182_20261124_12.json";
    const load = (bytes: Buffer) => {
      const raw = JSON.parse(bytes.toString("utf8")) as Record<string, { temp?: [number, number] }>;
      const keys = Object.keys(raw).filter((k) => k.slice(10, 12) === "00").sort();
      const iso = (k: string) => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}T${k.slice(8, 10)}:00`;
      const points = keys.map((k) => ({ t: iso(k), val: (raw[k].temp ? { v: raw[k].temp![0], unit: "℃", q: "normal", src: "JMA-amedas" } : { none: "absent" }) as Val }));
      return { series: { var: "hour.temp", key: "temp", unit: "℃", grain: "1h", where: "74182", origin: "obs", points } as Series };
    };
    const v = verifySaved({ basis: "saved-research", file, commit: HEAD, assets: ["temp.change@2"], load });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const series = load(readFileSync(file)).series;
    expect(provenanceOf("temp.change@2", {}, { series }, { kind: "verified", evidence: v.evidence }).reproducibility).toMatchObject({ kind: "reproducible", basis: "saved-research" });
    // 記録した SHA-256 で確かめ直すと、同じ中身なら通る
    expect(verifySaved({ basis: "saved-research", file, sha256: v.evidence.sha256, commit: HEAD, assets: ["temp.change@2"], load }).ok).toBe(true);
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
          const t = runTraced(op, s, fixtureOrigin(opName(op), s, "test/wpe/fixtures.ts"), overFor(op) as never);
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
