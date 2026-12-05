// docs/wpe-research-rules.md 3章：期間とデータ利用の制御（v4 の外部レビュー V4-11〜V4-17、追加の反証試験 V4-T01〜T12）。
// 研究ごとの設定（S1 で承認した要素ごとの調整・評価の期間）から使ってよい日を決め、呼ぶ側が期間を広げられないこと、
// 承認の印を研究・段階・要素・期間・固定のコミット・固定したファイルと照らし合わせること、取得の記録の完全性と観測の欠測を分けることを確かめる。
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  assertComplete,
  assertCounts,
  assertTuningOnly,
  daysBetween,
  fingerprint,
  isDate,
  loadDays,
  openAccess,
  readStudy,
} from "../../research/wpe-common/access";

const STUDY = {
  study: "wpe-humidity-1",
  s1: { approvedBy: "渡辺さん", approvedAt: "2026-12-20" },
  elements: {
    humidity: { tuning: { from: "2016-01-01", to: "2022-12-31" }, eval: { from: "2023-01-01", to: "2025-12-31" } },
    temp: { tuning: { from: "2016-01-01", to: "2022-12-31" }, eval: { from: "2023-01-01", to: "2025-12-31" } },
  },
};
const FIXED_FILES = ["research/h/study.json", "research/h/固定するもの.md", "research/h/fixed-files.json", "research/h/evaluate.ts", "research/h/lib.ts"];
const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));
const put = (dir: string, name: string, v: unknown) => {
  const p = join(dir, name);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, typeof v === "string" ? v : JSON.stringify(v));
  return p;
};

// 一時の git リポジトリ（固定のコミット F と、承認の印のコミット A。V4-11）。
function repo() {
  const dir = tmp("wpe-repo-");
  const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test", "-c", "commit.gpgsign=false", ...a], { cwd: dir, encoding: "utf-8" }).trim();
  git("init", "-q", "-b", "main");
  put(dir, "research/h/study.json", STUDY);
  put(dir, "research/h/固定するもの.md", "# 固定するもの\n閾値 20 ポイント\n");
  put(dir, "research/h/evaluate.ts", "export const THRESHOLD = 20;\n");
  put(dir, "research/h/lib.ts", "export const round = (x: number) => Math.round(x);\n");
  // 固定するファイルの一覧も F で固定する（V4R-04）。
  put(dir, "research/h/fixed-files.json", FIXED_FILES);
  git("add", ".");
  git("commit", "-q", "-m", "F");
  const F = git("rev-parse", "HEAD");
  const approval = {
    study: "wpe-humidity-1",
    stage: "S3",
    elements: { humidity: { from: "2023-01-01", to: "2025-12-31" } },
    fixed: F,
    approvedBy: "渡辺さん",
    approvedAt: "2026-12-21",
  };
  const commitApproval = (a: unknown = approval) => {
    put(dir, "research/h/approved-S3.json", a);
    git("add", ".");
    git("commit", "-q", "-m", "A");
  };
  const open = (stage: "S2" | "S3" | "S5" = "S3") =>
    openAccess({ repo: dir, study: "research/h/study.json", stage, approval: stage === "S3" ? "research/h/approved-S3.json" : undefined });
  return { dir, git, F, approval, commitApproval, open };
}

describe("日付（V4-16）", () => {
  it("実在しない日付・形の違う日付を断る（V4-T06）", () => {
    expect(isDate("2024-02-29")).toBe(true);
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("2023-02-29")).toBe(false);
    expect(isDate("2023-13-01")).toBe(false);
    expect(isDate("2023/01/01")).toBe(false);
    const dir = tmp("wpe-date-");
    expect(() => readStudy(put(dir, "a.json", { ...STUDY, s1: { ...STUDY.s1, approvedAt: "2026-02-30" } }))).toThrow(/日付/);
    expect(() => readStudy(put(dir, "b.json", { ...STUDY, elements: { humidity: { tuning: { from: "2023-02-30", to: "2023-12-31" } } } }))).toThrow(/日付/);
  });
  it("始まりが終わりより後の期間を断る（V4-T07）", () => {
    expect(() => daysBetween("2025-01-01", "2023-12-31")).toThrow(/後/);
    expect(() => daysBetween("2023-02-30", "2023-03-02")).toThrow(/日付/);
    const dir = tmp("wpe-rev-");
    expect(() => readStudy(put(dir, "c.json", { ...STUDY, elements: { humidity: { tuning: { from: "2022-12-31", to: "2016-01-01" } } } }))).toThrow(/後/);
  });
  it("うるう年も含め、指定した期間から日の一覧を作る", () => {
    expect(daysBetween("2024-02-27", "2024-03-01")).toEqual(["2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01"]);
  });
});

describe("研究ごとの設定（S1 で承認した期間。V4-14）", () => {
  it("調整の期間と評価の期間が重なる設定を断る", () => {
    const dir = tmp("wpe-study-");
    expect(() =>
      readStudy(put(dir, "o.json", { ...STUDY, elements: { humidity: { tuning: { from: "2016-01-01", to: "2023-06-30" }, eval: { from: "2023-01-01", to: "2025-12-31" } } } })),
    ).toThrow(/重なる/);
  });
  it("S2 は設定の調整の期間だけ。呼ぶ側は期間を渡せない（評価の期間・設定に無い要素は使わない）", () => {
    const dir = tmp("wpe-s2-");
    const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
    expect(a.allowed("humidity", "2022-12-31")).toBe(true);
    expect(a.allowed("humidity", "2023-01-01")).toBe(false);
    expect(a.allowed("humidity", "2015-12-31")).toBe(false);
    expect(a.allowed("wind", "2018-01-01")).toBe(false);
  });
});

describe("承認の印の照らし合わせ（V4-11〜V4-13）", () => {
  it("正しい印（F のあとの A で足した S3 の印）なら、印にある要素の評価の期間を使える", () => {
    const r = repo();
    r.commitApproval();
    const a = r.open();
    expect(a.allowed("humidity", "2023-01-01")).toBe(true);
    expect(a.allowed("humidity", "2025-12-31")).toBe(true);
    expect(a.allowed("humidity", "2026-01-01")).toBe(false);
    expect(a.allowed("temp", "2023-01-01")).toBe(false); // 印に無い要素
    expect(a.allowed("temp", "2022-12-31")).toBe(true); // 調整の期間
  });
  it("S2・S5 に承認の印を渡したら断る（V4-T01）", () => {
    const r = repo();
    r.commitApproval();
    for (const stage of ["S2", "S5"] as const)
      expect(() => openAccess({ repo: r.dir, study: "research/h/study.json", stage, approval: "research/h/approved-S3.json" })).toThrow(/段階/);
  });
  it("S3 で、段階が S3 でない印を断る", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, stage: "S5" });
    expect(() => r.open()).toThrow(/段階/);
  });
  it("別の研究の印を断る（V4-T02）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, study: "wpe-temp-1" });
    expect(() => r.open()).toThrow(/研究/);
  });
  it("設定の評価の期間を超える印・設定に無い要素の印を断る（V4-T03）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2026-06-30" } } });
    expect(() => r.open()).toThrow(/評価の期間/);
    const s = repo();
    s.commitApproval({ ...s.approval, elements: { wind: { from: "2023-01-01", to: "2025-12-31" } } });
    expect(() => s.open()).toThrow(/評価の期間/);
  });
  it("固定するもの.md が同じでも、評価のコードが変わっていたら断る（V4-T04）", () => {
    const r = repo();
    r.commitApproval();
    put(r.dir, "research/h/lib.ts", "export const round = (x: number) => Math.floor(x);\n");
    r.git("commit", "-q", "-am", "lib を変える");
    expect(() => r.open()).toThrow(/lib\.ts/);
  });
  it("コミットしていない変更でも断る", () => {
    const r = repo();
    r.commitApproval();
    put(r.dir, "research/h/evaluate.ts", "export const THRESHOLD = 15;\n");
    expect(() => r.open()).toThrow(/evaluate\.ts/);
  });
  it("固定のコミットが無い・今のコミットの祖先でないなら断る（V4-T05）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, fixed: "0123456789abcdef0123456789abcdef01234567" });
    expect(() => r.open()).toThrow(/固定のコミット/);
    const s = repo();
    s.git("checkout", "-q", "-b", "other");
    put(s.dir, "research/h/memo.md", "別の枝\n");
    s.git("add", ".");
    s.git("commit", "-q", "-m", "other");
    const other = s.git("rev-parse", "HEAD");
    s.git("checkout", "-q", "main");
    s.commitApproval({ ...s.approval, fixed: other });
    expect(() => s.open()).toThrow(/祖先/);
  });
  it("承認の印を固定と同じコミットで足したら断る（V4-11：2つのコミットに分ける）", () => {
    const r = repo();
    // 印を、評価のコードを変えたのと同じコミットで足し、その前のコミットを固定と呼ぶ
    put(r.dir, "research/h/evaluate.ts", "export const THRESHOLD = 15;\n");
    r.commitApproval({ ...r.approval, fixed: r.F });
    expect(() => r.open()).toThrow(/evaluate\.ts/);
    // 固定のコミットそのものに印を入れた（F のあとで印を足したコミットが無い）
    const s = repo();
    put(s.dir, "research/h/approved-S3.json", s.approval);
    s.git("add", ".");
    s.git("commit", "-q", "-m", "F と印を一緒に");
    put(s.dir, "research/h/approved-S3.json", { ...s.approval, fixed: s.git("rev-parse", "HEAD") });
    s.git("commit", "-q", "--amend", "-a", "--no-edit");
    expect(() => openAccess({ repo: s.dir, study: "research/h/study.json", stage: "S3", approval: "research/h/approved-S3.json" })).toThrow(/固定のコミット|2つのコミット/);
  });
  it("F の固定するファイルの一覧に、研究の設定・固定するもの.md・一覧そのものが無ければ断る", () => {
    const r = repo();
    put(r.dir, "research/h/fixed-files.json", ["research/h/evaluate.ts"]);
    r.git("add", ".");
    r.git("commit", "-q", "--amend", "--no-edit");
    r.commitApproval({ ...r.approval, fixed: r.git("rev-parse", "HEAD") });
    expect(() => r.open()).toThrow(/固定するファイル/);
  });
  it("印の日付が実在しなければ断る（V4-T06）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, approvedAt: "2026-02-30" });
    expect(() => r.open()).toThrow(/日付/);
  });
});

// 年ごとのファイル（kochi-<年>.json）。hourly の日付のかぎが取得の記録：行の配列＝取れた、null＝取れなかった（failed）、かぎが無い＝記録が無い。
const row = (n: number, raw: Record<string, string | null>) => ({ n, raw });
const full = (h = "80", t = "10.0") => Array.from({ length: 24 }, (_, i) => row(i + 1, { humidity: h, temp: t }));

describe("読み込みと、解析に渡すもの（V4-15・V4-T10・V4-T11）", () => {
  it("使ってよい日が1日も無い年のファイルは開かない。開いたファイルでも、使ってよい要素・日の値だけを解析に渡す（V4-T10）", () => {
    const dir = tmp("wpe-load-");
    const study = put(dir, "study.json", { ...STUDY, elements: { humidity: STUDY.elements.humidity } });
    put(dir, "data/kochi-2022.json", { hourly: { "2021-12-31": full(), "2022-12-31": full() } });
    put(dir, "data/kochi-2023.json", "これは開いたら壊れる");
    const a = openAccess({ repo: dir, study, stage: "S2" });
    const got = loadDays(join(dir, "data"), { humidity: "humidity", temp: "temp" }, a);
    expect([...got.keys()]).toEqual(["2021-12-31", "2022-12-31"]);
    const d = got.get("2022-12-31")!;
    expect(d.fetch).toBe("ok");
    expect(d.fetch === "ok" && d.rows[0].raw).toEqual({ humidity: "80" }); // 設定に無い要素（temp）は渡さない
  });
  it("前の日の値を借りる計算でも、使ってはいけない日の値は渡さない（V4-T11）", () => {
    const dir = tmp("wpe-edge-");
    const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
    // 2016 年のファイルには、年の先頭の変化のために 2015-12-31 も入っている。調整の期間の外なので渡さない。
    put(dir, "data/kochi-2016.json", { hourly: { "2015-12-31": full("99"), "2016-01-01": full() } });
    const got = loadDays(join(dir, "data"), { humidity: "humidity" }, a);
    expect(got.has("2015-12-31")).toBe(false);
    expect([...got.keys()]).toEqual(["2016-01-01"]);
  });
});

describe("取得の記録の完全性と、観測の欠測（V4-17）", () => {
  const setup = (hourly: Record<string, unknown>) => {
    const dir = tmp("wpe-comp-");
    const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
    put(dir, "data/kochi-2020.json", { hourly });
    return () => loadDays(join(dir, "data"), { humidity: "humidity" }, a);
  };
  it("取れなかった日（記録に null）は対象日に残し、判定できない日として数える（V4-T08）", () => {
    const got = setup({ "2020-01-01": full(), "2020-01-02": null, "2020-01-03": full() })();
    expect(got.get("2020-01-02")).toEqual({ fetch: "failed" });
    expect(() => assertComplete(got, "2020-01-01", "2020-01-03")).not.toThrow();
  });
  it("取得の記録が無い日があれば止める（V4-T09）", () => {
    const got = setup({ "2020-01-01": full(), "2020-01-03": full() })();
    expect(() => assertComplete(got, "2020-01-01", "2020-01-03")).toThrow(/2020-01-02/);
  });
  it("行の無い日（取れたが観測の行が0）は、記録として残し、観測の欠測として扱う", () => {
    const got = setup({ "2020-01-01": [] })();
    expect(got.get("2020-01-01")).toEqual({ fetch: "empty" });
  });
  it("使う要素の欄そのものが無い日（その要素を取っていない）は止める。値の欠測（null）は止めない", () => {
    expect(() => setup({ "2020-01-01": Array.from({ length: 24 }, (_, i) => row(i + 1, { temp: "10.0" })) })()).toThrow(/humidity/);
    const got = setup({ "2020-01-01": Array.from({ length: 24 }, (_, i) => row(i + 1, { humidity: null })) })();
    expect(got.get("2020-01-01")?.fetch).toBe("ok");
  });
  it("観測の時刻が重なる・1〜24 の外の行があれば止める", () => {
    expect(() => setup({ "2020-01-01": [row(1, { humidity: "80" }), row(1, { humidity: "81" })] })()).toThrow(/重/);
    expect(() => setup({ "2020-01-01": [row(25, { humidity: "80" })] })()).toThrow(/時刻/);
  });
});

describe("いつもの値（参照値）は調整の期間だけで作る（V4-T12）", () => {
  it("S3 でも、参照値の用途で読むと評価の期間の日は渡さない。評価の期間の日で参照値を作ろうとしたら止める", () => {
    const r = repo();
    r.commitApproval();
    const a = r.open();
    put(r.dir, "data/kochi-2022.json", { hourly: { "2022-12-31": full() } });
    put(r.dir, "data/kochi-2023.json", { hourly: { "2022-12-31": full(), "2023-01-01": full() } });
    const analyze = loadDays(join(r.dir, "data"), { humidity: "humidity" }, a);
    const baseline = loadDays(join(r.dir, "data"), { humidity: "humidity" }, a, "baseline");
    expect([...analyze.keys()]).toEqual(["2022-12-31", "2023-01-01"]);
    expect([...baseline.keys()]).toEqual(["2022-12-31"]);
    expect(a.allowed("humidity", "2023-01-01", "baseline")).toBe(false);
    expect(() => assertTuningOnly(a, "humidity", ["2022-12-30", "2023-01-01"])).toThrow(/2023-01-01/);
    expect(() => assertTuningOnly(a, "humidity", ["2022-12-30", "2022-12-31"])).not.toThrow();
  });
});

describe("数（D-04）", () => {
  it("日数・成り立つ日・判定できない日・版が記録と違えば止める", () => {
    const c = { days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@2" };
    expect(() => assertCounts(c, c)).not.toThrow();
    expect(() => assertCounts({ ...c, match: 204 }, c)).toThrow();
    expect(() => assertCounts({ ...c, version: "temp.fallSharp@3" }, c)).toThrow();
  });
});

// v4 の第2回の審査（94 点・条件付き承認）の追加の反証試験 V4-T13〜T20：確かめた内容と、実際に使う内容が同じであること。
describe("承認の印そのものの確定（V4R-03）", () => {
  it("承認の印がコミットされていなければ断る（V4-T13）", () => {
    const r = repo();
    put(r.dir, "research/h/approved-S3.json", r.approval);
    expect(() => r.open()).toThrow(/コミットされていない/);
  });
  it("承認の印にコミットしていない変更があれば断る（V4-T14）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2023-01-02" } } });
    put(r.dir, "research/h/approved-S3.json", { ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2023-12-31" } } });
    expect(() => r.open()).toThrow(/コミットしていない変更/);
  });
  it("承認の印をあとのコミットで書き換えたら断る（承認し直すときは、新しい固定のコミットから）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2023-01-02" } } });
    r.commitApproval({ ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2023-12-31" } } });
    expect(() => r.open()).toThrow(/書き換/);
    // 承認し直す：新しい固定のコミット F'（中身はそのまま）と、それを指す印のコミット
    r.git("commit", "-q", "--allow-empty", "-m", "F'");
    const F2 = r.git("rev-parse", "HEAD");
    r.commitApproval({ ...r.approval, fixed: F2, elements: { humidity: { from: "2023-01-01", to: "2023-12-31" } } });
    expect(r.open().allowed("humidity", "2023-12-31")).toBe(true);
  });
});

describe("固定するファイルの一覧も F で固定する（V4R-04）", () => {
  it("F の一覧から評価のコードを外して、そのコードを変えたら断る（V4-T15）", () => {
    const r = repo();
    r.commitApproval();
    put(r.dir, "research/h/fixed-files.json", FIXED_FILES.filter((f) => !f.endsWith("evaluate.ts")));
    put(r.dir, "research/h/evaluate.ts", "export const THRESHOLD = 15;\n");
    r.git("commit", "-q", "-am", "一覧から外して変える");
    expect(() => r.open()).toThrow(/fixed-files\.json/);
  });
  it("承認の印に一覧を書くなら、F の一覧と同じでなければ断る", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, fixedFiles: FIXED_FILES.filter((f) => !f.endsWith("lib.ts")) });
    expect(() => r.open()).toThrow(/一覧/);
  });
});

describe("確かめたあとの設定を変えられない（V4R-05）", () => {
  const tryWrite = (f: () => void) => {
    try {
      f();
    } catch {
      /* 凍っているので書けない */
    }
  };
  it("Access を受け取ったあとで調整の期間を書き換えても、期間は広がらない（V4-T16）", () => {
    const dir = tmp("wpe-frozen-");
    const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
    tryWrite(() => ((a.study.elements.humidity.tuning as { to: string }).to = "2025-12-31"));
    tryWrite(() => ((a.study.elements as Record<string, unknown>).wind = { tuning: { from: "2016-01-01", to: "2025-12-31" } }));
    expect(a.allowed("humidity", "2025-12-31")).toBe(false);
    expect(a.allowed("wind", "2018-01-01")).toBe(false);
    expect(a.study.elements.humidity.tuning.to).toBe("2022-12-31");
  });
  it("Access を受け取ったあとで承認の期間を書き換えても、期間は広がらない（V4-T17）", () => {
    const r = repo();
    r.commitApproval({ ...r.approval, elements: { humidity: { from: "2023-01-01", to: "2023-01-02" } } });
    const a = r.open();
    tryWrite(() => ((a.approval!.elements.humidity as { to: string }).to = "2025-12-31"));
    tryWrite(() => ((a.approval!.elements as Record<string, unknown>).temp = { from: "2023-01-01", to: "2025-12-31" }));
    expect(a.allowed("humidity", "2023-12-31")).toBe(false);
    expect(a.allowed("temp", "2023-01-01")).toBe(false);
  });
  it("実行の記録（研究の設定のコミットと、コミットしていない変更があるか）を持つ", () => {
    const r = repo();
    const a = r.open("S2");
    expect(a.record.commit).toBe(r.F);
    expect(a.record.studyClean).toBe(true);
    put(r.dir, "research/h/study.json", { ...STUDY, s1: { ...STUDY.s1, note: "書きかけ" } });
    expect(r.open("S2").record.studyClean).toBe(false);
  });
});

describe("要素ごとの取得の記録と、行の形（V4R-06）", () => {
  it("要る要素の、その日の使う許し・取得の記録が無ければ、要素ごとの検査で止める（V4-T18）", () => {
    const r = repo();
    r.commitApproval(); // 評価の期間は humidity だけ
    put(r.dir, "data/kochi-2023.json", { hourly: { "2023-01-01": full(), "2023-01-02": full() } });
    const got = loadDays(join(r.dir, "data"), { humidity: "humidity", temp: "temp" }, r.open());
    expect(() => assertComplete(got, "2023-01-01", "2023-01-02")).not.toThrow(); // 日付だけなら通る
    expect(() => assertComplete(got, "2023-01-01", "2023-01-02", ["humidity"])).not.toThrow();
    expect(() => assertComplete(got, "2023-01-01", "2023-01-02", ["humidity", "temp"])).toThrow(/temp/);
  });
  it("取れなかった日・行が0の日は、どの要素でも記録ありとして通る", () => {
    const dir = tmp("wpe-need-");
    const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
    put(dir, "data/kochi-2020.json", { hourly: { "2020-01-01": null, "2020-01-02": [] } });
    const got = loadDays(join(dir, "data"), { humidity: "humidity", temp: "temp" }, a);
    expect(() => assertComplete(got, "2020-01-01", "2020-01-02", ["humidity", "temp"])).not.toThrow();
  });
  it("観測の行が配列でも null でもない・行の形が違うなら断る（V4-T19）", () => {
    const load = (rows: unknown) => {
      const dir = tmp("wpe-shape-");
      const a = openAccess({ repo: dir, study: put(dir, "study.json", STUDY), stage: "S2" });
      put(dir, "data/kochi-2020.json", { hourly: { "2020-01-01": rows } });
      return () => loadDays(join(dir, "data"), { humidity: "humidity" }, a);
    };
    expect(load({})).toThrow(/形/);
    expect(load("80")).toThrow(/形/);
    expect(load([{ raw: { humidity: "80" } }])).toThrow(/時刻/);
    expect(load([{ n: 1, raw: "80" }])).toThrow(/形/);
    expect(load([{ n: 1, raw: { humidity: 80 } }])).toThrow(/形/);
    expect(load([{ n: 1, raw: { humidity: "80" } }])).not.toThrow();
  });
});

describe("入口の検査（V4R-07）", () => {
  it("allowed に実在しない日付を渡したら断る。決まっていない段階を断る（V4-T20）", () => {
    const dir = tmp("wpe-entry-");
    const study = put(dir, "study.json", STUDY);
    const a = openAccess({ repo: dir, study, stage: "S2" });
    expect(() => a.allowed("humidity", "2020-02-30")).toThrow(/日付/);
    expect(() => openAccess({ repo: dir, study, stage: "S9" as "S2" })).toThrow(/段階/);
  });
});

describe("指紋（V4R-08）", () => {
  it("かぎの順に関わらず同じ中身なら同じ SHA-256、違えば違う", () => {
    expect(fingerprint({ a: 1, b: [1, 2] })).toBe(fingerprint({ b: [1, 2], a: 1 }));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
    expect(fingerprint({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
  });
});
