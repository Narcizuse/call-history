import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

import { createTestDb, migrationFiles } from "./helpers/db";

describe("правила базы (миграции из supabase/migrations в PGlite)", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createTestDb();
  });
  afterAll(async () => {
    await db.close();
  });

  test("применены все миграции по порядку", () => {
    const files = migrationFiles();
    expect(files.length).toBeGreaterThanOrEqual(3);
    expect(files).toEqual([...files].sort());
  });

  test("test 2a: второй активный период не создаётся (уникальный индекс)", async () => {
    const active = await db.query<{ n: number }>("select count(*)::int as n from plan_periods where is_active");
    expect(active.rows[0].n).toBe(1);

    await expect(
      db.query("insert into plan_periods (month, is_active) values ('2030-01-01', true)")
    ).rejects.toMatchObject({
      code: "23505", // unique_violation
      message: expect.stringContaining("plan_periods_one_active"),
    });

    const after = await db.query<{ n: number }>("select count(*)::int as n from plan_periods where is_active");
    expect(after.rows[0].n).toBe(1);
  });

  test("test 2b: компанию с касаниями удалить нельзя (код 23001)", async () => {
    const touches = await db.query<{ n: number }>(
      "select count(*)::int as n from touches where company_idk = 'ТЕСТ-001'"
    );
    expect(touches.rows[0].n).toBeGreaterThan(0);

    await expect(db.query("delete from companies where idk = 'ТЕСТ-001'")).rejects.toMatchObject({
      code: "23001", // restrict_violation
      message: expect.stringContaining("touches_company_idk_fkey"),
    });

    const still = await db.query("select idk from companies where idk = 'ТЕСТ-001'");
    expect(still.rows).toHaveLength(1);
  });
});
