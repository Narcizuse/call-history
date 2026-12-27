import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { createTestDb } from "./helpers/db";

// Неделя 10 (Medium): правила миграций проверяются тестом, а не памятью.
describe("миграции", () => {
  it("каждая новая миграция начинается с лимита блокировки", () => {
    const files = readdirSync("supabase/migrations").filter((f) => f >= "20261227");
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const first = readFileSync(`supabase/migrations/${f}`, "utf8").split("\n")[0].trim();
      expect(first, f).toBe("SET lock_timeout = '5s';");
    }
  });

  it("у компаний есть колонка source со значением по умолчанию 'manual'", async () => {
    const db = await createTestDb();
    const r = await db.query<{ column_default: string; is_nullable: string }>(
      `select column_default, is_nullable from information_schema.columns
        where table_schema = 'public' and table_name = 'companies' and column_name = 'source'`
    );
    expect(r.rows[0].is_nullable).toBe("NO");
    expect(r.rows[0].column_default).toContain("manual");
  });
});
