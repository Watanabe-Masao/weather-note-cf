// 台帳（test/quality/rules/*.json）の探り（probe）が、主張の入口と比べ方の計画を 1 つの式で使うための入口（12/15）。
// 期間の主張は planOf で作った計画しか受けないので、探りの式でも計画を作ってから渡す。
export * from "../../shared/claims/period";
export { planFor, planOf } from "../../shared/claims/plan";
