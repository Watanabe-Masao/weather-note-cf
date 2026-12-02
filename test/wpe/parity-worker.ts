// Worker の実行環境（workerd）で parityCases() を走らせる入口（ER-15）。試験（parity.test.ts）だけが使い、本番の Worker には入れない。
import { parityCases } from "./parity";

export default {
  fetch(): Response {
    try {
      return Response.json(parityCases());
    } catch (e) {
      return new Response(String((e as Error)?.stack ?? e), { status: 500 });
    }
  },
};
