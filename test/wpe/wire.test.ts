// 外から受け取った JSON で演算を走らせる入口（ER-09、2026-12-03）：形・量・意味の検査をして、例外を外に出さない。
import { describe, expect, it } from "vitest";
import { opName, run } from "../../shared/wpe/op";
import { OPS } from "../../shared/wpe/registry";
import type { Val } from "../../shared/wpe/types";
import { readRunRequest, RUN_LIMITS, runRequest } from "../../shared/wpe/wire";
import { overFor, seriesFor, varsFor } from "./fixtures";

const v = (x: number): Val => ({ v: x, unit: "℃", q: "normal", src: "JMA" });
const VALS: Val[] = [v(12.3), { none: "absent" }, v(9.8), v(11), v(14.4)];
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const reqOf = (i = 0) => {
  const op = OPS[i];
  return { op, body: json({ name: opName(op), series: seriesFor(varsFor(op)[0], VALS, op.axis), params: overFor(op) }) };
};

describe("JSON の入口（runRequest）", () => {
  it("どの演算も、JSON で受け取った頼みの答え ＝ 直接走らせた答え", () => {
    OPS.forEach((op, i) => {
      const { body } = reqOf(i);
      const r = runRequest(body);
      expect(r.ok, opName(op)).toBe(true);
      if (r.ok) expect(json(r.outcome)).toEqual(json(run(op, seriesFor(varsFor(op)[0], VALS, op.axis), overFor(op) as never)));
    });
  });

  it("形が違えば走らせない（shape）", () => {
    const { body } = reqOf();
    const bad = (b: unknown) => runRequest(b);
    expect(bad(null)).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad([])).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad({ ...body, series: { ...body.series, points: "x" } })).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad({ ...body, series: { ...body.series, points: [{ t: "2026-11-10", val: { v: "12", unit: "℃", q: "normal", src: "JMA" } }] } })).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad({ ...body, series: { ...body.series, points: [{ t: "2026-11-10", val: { v: 1, unit: "℃", q: "good", src: "JMA" } }] } })).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad({ ...body, series: { ...body.series, points: [{ t: "2026-11-10", val: { none: "lost" } }] } })).toMatchObject({ ok: false, error: { code: "shape" } });
    expect(bad({ ...body, params: { minN: "2" } })).toMatchObject({ ok: false, error: { code: "shape" } });
  });

  it("量の上限を越えれば走らせない（limit）", () => {
    const { body } = reqOf();
    const many = Array.from({ length: RUN_LIMITS.points + 1 }, () => ({ t: "2026-11-10", val: { none: "absent" } }));
    expect(runRequest({ ...body, series: { ...body.series, points: many } })).toMatchObject({ ok: false, error: { code: "limit" } });
    expect(runRequest({ ...body, name: "x".repeat(RUN_LIMITS.text + 1) })).toMatchObject({ ok: false, error: { code: "limit" } });
    const params = Object.fromEntries(Array.from({ length: RUN_LIMITS.params + 1 }, (_, i) => [`p${i}`, 1]));
    expect(runRequest({ ...body, params })).toMatchObject({ ok: false, error: { code: "limit" } });
  });

  it("登録に無い演算（unknownOp）と、意味の合わない頼み（invalid）は、投げずに理由を返す", () => {
    const { body } = reqOf();
    expect(runRequest({ ...body, name: "standing.stats@9" })).toMatchObject({ ok: false, error: { code: "unknownOp" } });
    expect(runRequest({ ...body, series: { ...body.series, var: "day.nothing" } })).toMatchObject({ ok: false, error: { code: "invalid" } });
    expect(runRequest({ ...body, params: { nothing: 1 } })).toMatchObject({ ok: false, error: { code: "invalid" } });
    expect(runRequest({ ...body, series: { ...body.series, points: [{ t: "2026-11-10", val: { v: 12, unit: "K", q: "normal", src: "JMA" } }] } })).toMatchObject({ ok: false, error: { code: "invalid" } }); // 単位が系列と違う
  });

  it("知らない欄・__proto__ は写さない", () => {
    const { body } = reqOf();
    const raw = JSON.parse(`{"name":${JSON.stringify(body.name)},"series":${JSON.stringify(body.series)},"params":{"__proto__":{"polluted":1}}}`);
    const r = readRunRequest(raw);
    // __proto__ の値は数でないので形で落ちる。汚れた物が通ることは無い。
    expect(r.ok).toBe(false);
    const r2 = readRunRequest({ ...body, extra: 1, series: { ...body.series, secret: "x" } });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect("extra" in r2.req).toBe(false);
      expect("secret" in r2.req.series).toBe(false);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
