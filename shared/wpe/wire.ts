// 外から受け取った JSON で演算を走らせる入口（WPE 外部レビュー ER-09、2026-12-03）。
//
// runNamed（shared/wpe/registry.ts）は内部の入口で、型の合った系列を前提にしている。Worker の API・MCP など、外から来た JSON を
// 渡すときは必ずここを通す：
//   1. 形の検査：知っている欄だけを、型を確かめて新しい物に写す（知らない欄・__proto__ は写さない）。
//   2. 量の上限：点の数・文字の長さ・パラメータの数（RUN_LIMITS）。越えたら走らせない。
//   3. 意味の検査：変数の登録・単位・物理的な範囲・パラメータの範囲（checkSeries・checkParams、run の中）。投げずに答えにする。
// 答えはいつも { ok } の形で、例外を外に出さない。
import type { NoValueWhy } from "../availability";
import type { Quality } from "../types";
import type { SeriesBand } from "./bands";
import { OPS, runNamed } from "./registry";
import { opName } from "./op";
import type { Outcome, Series, Val } from "./types";
import type { Bound, Grain } from "./vars";

/** 1回に受け取る量の上限。点は 10 分の値の 2 か月（約 8,800）より少し上。 */
export const RUN_LIMITS = { points: 10_000, text: 64, params: 16, receipts: 64 } as const;

export type RunError = { code: "shape" | "limit" | "unknownOp" | "invalid"; message: string };
export type RunReply = { ok: true; outcome: Outcome } | { ok: false; error: RunError };
export type RunRequest = { name: string; series: Series; params: Record<string, number>; band?: string };

const QUALITY: readonly Quality[] = ["normal", "partial", "insufficient", "none", "missing"];
const NONE: readonly (NoValueWhy | "insufficient")[] = ["outside", "gone", "absent", "pending", "failed", "partial", "undetermined", "unobserved", "insufficient"];
const BOUND: readonly Bound[] = ["atLeast", "above", "atMost", "below"];
const GRAIN: readonly Grain[] = ["10m", "1h", "1d"];
const ORIGIN: readonly NonNullable<Series["origin"]>[] = ["obs", "fc", "est"];

class Bad extends Error {
  constructor(
    readonly code: RunError["code"],
    message: string,
  ) {
    super(message);
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
function obj(x: unknown, at: string): Record<string, unknown> {
  if (!isObj(x)) throw new Bad("shape", `${at} は物（{}）`);
  return x;
}
function text(x: unknown, at: string): string {
  if (typeof x !== "string") throw new Bad("shape", `${at} は文字`);
  if (x.length > RUN_LIMITS.text) throw new Bad("limit", `${at} は ${RUN_LIMITS.text} 文字まで`);
  return x;
}
function num(x: unknown, at: string): number {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new Bad("shape", `${at} は有限の数`);
  return x;
}
function oneOf<T extends string>(x: unknown, list: readonly T[], at: string): T {
  if (typeof x !== "string" || !(list as readonly string[]).includes(x)) throw new Bad("shape", `${at} は ${list.join("・")} のどれか`);
  return x as T;
}
const opt = <T>(o: Record<string, unknown>, k: string, read: (x: unknown, at: string) => T, at: string): T | undefined => (o[k] === undefined ? undefined : read(o[k], `${at}.${k}`));

function readVal(x: unknown, at: string): Val {
  const o = obj(x, at);
  if ("none" in o) return { none: oneOf(o.none, NONE, `${at}.none`) };
  const bound = opt(o, "bound", (b, a) => oneOf(b, BOUND, a), at);
  const doubt = opt(o, "doubt", (d, a) => {
    if (d !== true) throw new Error(`${a}：疑問値の印は true だけ`);
    return true as const;
  }, at);
  return { v: num(o.v, `${at}.v`), unit: text(o.unit, `${at}.unit`), q: oneOf(o.q, QUALITY, `${at}.q`), src: text(o.src, `${at}.src`), ...(bound ? { bound } : {}), ...(doubt ? { doubt } : {}) };
}

function readBand(x: unknown, at: string): SeriesBand {
  const o = obj(x, at);
  if (typeof o.snapped !== "boolean") throw new Bad("shape", `${at}.snapped は真偽`);
  return {
    set: text(o.set, `${at}.set`),
    id: text(o.id, `${at}.id`),
    label: text(o.label, `${at}.label`),
    basis: oneOf(o.basis, ["clock", "sun"] as const, `${at}.basis`),
    date: text(o.date, `${at}.date`),
    fromMin: num(o.fromMin, `${at}.fromMin`),
    toMin: num(o.toMin, `${at}.toMin`),
    snapped: o.snapped,
  };
}

function readSeries(x: unknown): Series {
  const o = obj(x, "series");
  if (!Array.isArray(o.points)) throw new Bad("shape", "series.points は並び（[]）");
  if (o.points.length > RUN_LIMITS.points) throw new Bad("limit", `series.points は ${RUN_LIMITS.points} 点まで（${o.points.length}）`);
  const points = o.points.map((p, i) => {
    const po = obj(p, `series.points[${i}]`);
    return { t: text(po.t, `series.points[${i}].t`), val: readVal(po.val, `series.points[${i}].val`) };
  });
  const frame = opt(o, "frame", (f, a) => {
    const fo = obj(f, a);
    return { from: text(fo.from, `${a}.from`), to: text(fo.to, `${a}.to`) };
  }, "series");
  const asOf = opt(o, "asOf", (f, a) => {
    const fo = obj(f, a);
    const receipts = opt(fo, "receipts", (r, ra) => {
      if (!Array.isArray(r)) throw new Bad("shape", `${ra} は並び`);
      if (r.length > RUN_LIMITS.receipts) throw new Bad("limit", `${ra} は ${RUN_LIMITS.receipts} 件まで`);
      return r.map((y, i) => text(y, `${ra}[${i}]`));
    }, a);
    return { cutoff: text(fo.cutoff, `${a}.cutoff`), ...(receipts ? { receipts } : {}) };
  }, "series");
  const source = opt(o, "source", text, "series");
  const origin = opt(o, "origin", (v, a) => oneOf(v, ORIGIN, a), "series");
  const where = opt(o, "where", text, "series");
  const band = opt(o, "band", readBand, "series");
  return {
    var: text(o.var, "series.var"),
    key: text(o.key, "series.key"),
    unit: text(o.unit, "series.unit"),
    grain: oneOf(o.grain, GRAIN, "series.grain"),
    ...(source !== undefined ? { source } : {}),
    ...(origin !== undefined ? { origin } : {}),
    ...(frame ? { frame } : {}),
    ...(where !== undefined ? { where } : {}),
    points,
    ...(asOf ? { asOf } : {}),
    ...(band ? { band } : {}),
  };
}

function readParams(x: unknown): Record<string, number> {
  if (x === undefined) return {};
  const o = obj(x, "params");
  const keys = Object.keys(o);
  if (keys.length > RUN_LIMITS.params) throw new Bad("limit", `params は ${RUN_LIMITS.params} 個まで`);
  // 名前はあとで登録と突き合わせる（checkParams）。ここでは形だけ。__proto__ などは新しい物に写さない。
  const out: Record<string, number> = Object.create(null);
  for (const k of keys) out[text(k, "params の名前")] = num(o[k], `params.${k}`);
  return { ...out };
}

/** 受け取った JSON を、演算に渡せる形に読む。読めなければ理由。 */
export function readRunRequest(json: unknown): { ok: true; req: RunRequest } | { ok: false; error: RunError } {
  try {
    const o = obj(json, "頼み");
    const name = text(o.name, "name");
    const band = opt(o, "band", text, "頼み");
    return { ok: true, req: { name, series: readSeries(o.series), params: readParams(o.params), ...(band !== undefined ? { band } : {}) } };
  } catch (e) {
    return { ok: false, error: e instanceof Bad ? { code: e.code, message: e.message } : { code: "shape", message: String(e) } };
  }
}

/** 外から来た JSON で、登録した演算を1回走らせる。例外は外に出さない。 */
export function runRequest(json: unknown): RunReply {
  const read = readRunRequest(json);
  if (!read.ok) return read;
  const { name, series, params, band } = read.req;
  if (!OPS.some((op) => opName(op) === name)) return { ok: false, error: { code: "unknownOp", message: `登録に無い演算 ${name}` } };
  try {
    return { ok: true, outcome: runNamed(name, series, params, band)! };
  } catch (e) {
    return { ok: false, error: { code: "invalid", message: e instanceof Error ? e.message : String(e) } };
  }
}
