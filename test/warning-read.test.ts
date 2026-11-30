// 警報・注意報の電文を読む（worker/src/warningRead.ts）：気象庁の実物（research/warnings/samples、11/10〜17）で。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readWarning, warningLine } from "../worker/src/warningRead";

const sample = (name: string) => readFileSync(`research/warnings/samples/${name}.xml`, "utf8");

describe("警報・注意報の電文の高知市", () => {
  it("VPWW53：その時点の全部の種類と状態（13:49 は雷注意報・強風注意報が継続）", () => {
    const r = readWarning(sample("20261117044919_0_VPWW53_390000"));
    expect(r.issuedAt).toBe("2026-11-17T13:49:00+09:00");
    expect(r.infoType).toBe("発表");
    expect(r.city).toEqual([
      { name: "雷注意報", code: "14", status: "継続" },
      { name: "強風注意報", code: "15", status: "継続" },
    ]);
    expect(warningLine("VPWW53", r)).toBe("11/17 13:49 VPWW53 発表｜雷注意報 継続・強風注意報 継続");
  });
  it("Ｒ０６（VPWW61）：変わった要素の分だけ。LastKind の名前を種類の名前と取り違えない", () => {
    const r = readWarning(sample("20261117044910_0_VPWW61_390000"));
    expect(r.city?.map((c) => [c.name, c.status])).toEqual([["雷注意報", "継続"]]);
    expect(r.city?.[0].last).toBeUndefined();
  });
  it("見本のどの電文でも、高知市の状態は4つのどれか", () => {
    for (const n of ["20261115134151_0_VPWW53_390000", "20261116191810_0_VPWW58_390000", "20261116191823_0_VPWW53_390000", "20261117010534_0_VPWW58_390000", "20261117010549_0_VPWW53_390000", "20261110192917_0_VPWW59_390000"]) {
      const r = readWarning(sample(n));
      for (const c of r.city ?? []) expect(["発表", "継続", "解除", "発表警報・注意報はなし"], `${n} ${c.name}`).toContain(c.status);
    }
  });
  it("高知県の行に解除があっても、高知市の行の状態だけを読む（4:18、強風注意報の解除は室戸など）", () => {
    const r = readWarning(sample("20261117010549_0_VPWW53_390000"));
    expect(r.city?.some((c) => c.status === "解除" && c.name === "強風注意報")).toBe(false);
  });
});

describe("管理者の一覧（期間の VPWW を発表の順に）", () => {
  it("期間の電文を、高知市の状態つきの1行に。最初の保存の時刻も返す", async () => {
    const { d1 } = await import("./d1");
    const { WARNING_ARCHIVE_SCHEMA } = await import("../worker/src/warningArchive");
    const { warningList } = await import("../worker/src/warningRead");
    const db = d1();
    for (const q of WARNING_ARCHIVE_SCHEMA) await db.prepare(q).run();
    const names = ["20261117010549_0_VPWW53_390000", "20261117044919_0_VPWW53_390000", "20261117044910_0_VPWW61_390000", "20261117044257_0_VPHW50_390000"];
    for (const n of names) {
      const xml = sample(n);
      const w = readWarning(xml);
      await db.prepare("INSERT INTO warning_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(n, n.split("_")[2], "390000", "u", w.issuedAt, "2026-11-17T05:00:00Z", "h", xml).run();
    }
    const r = await warningList(db, "2026-11-17", "2026-11-17");
    if ("error" in r) throw new Error(r.error);
    expect(r.first).toBe("2026-11-17T10:05:00+09:00");
    expect(r.lines.map((l) => l.line)).toEqual([
      "11/17 10:05 VPWW53 発表｜雷注意報 発表・強風注意報 発表",
      "11/17 13:49 VPWW53 発表｜雷注意報 継続・強風注意報 継続",
      "11/17 13:49 VPWW61 発表｜雷注意報 継続",
    ]);
    expect("error" in (await warningList(db, "2026-11-18", "2026-11-17"))).toBe(true);
  });
  it("何も出ていない電文は「発表警報・注意報はなし」", () => {
    expect(warningLine("VPWW53", readWarning(sample("20261116191823_0_VPWW53_390000")))).toBe("11/17 04:18 VPWW53 発表｜発表警報・注意報はなし");
  });
});
