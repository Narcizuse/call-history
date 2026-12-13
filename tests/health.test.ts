import { describe, expect, it } from "vitest";

import { checkHealth } from "@/lib/health";

// Задание 30: /api/health честный — OK только когда база отвечает.
describe("/api/health", () => {
  it("база отвечает → 200, status ok, db ok", async () => {
    const r = await checkHealth(async () => {});
    expect(r.httpStatus).toBe(200);
    expect(r.body.status).toBe("ok");
    expect(r.body.db).toBe("ok");
  });

  it("база недоступна (ошибка подключения) → 503, status error, db down", async () => {
    const r = await checkHealth(async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:54322");
    });
    expect(r.httpStatus).toBe(503);
    expect(r.body.status).toBe("error");
    expect(r.body.db).toBe("down");
    expect(r.reason).toContain("ECONNREFUSED");
    expect(JSON.stringify(r.body)).not.toContain("ECONNREFUSED"); // наружу причина не уходит
  });

  it("база зависла и не отвечает → 503 по таймауту, а не вечное ожидание", async () => {
    const r = await checkHealth(() => new Promise<void>(() => {}));
    expect(r.httpStatus).toBe(503);
    expect(r.body.db).toBe("down");
    expect(r.reason).toContain("не ответила");
  }, 10_000);
});
