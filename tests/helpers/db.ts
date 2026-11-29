// Тестовая база: PostgreSQL в памяти (PGlite) + все миграции из supabase/migrations по порядку.
// Боевая база Supabase в тестах НЕ используется.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

// MIGRATIONS_DIR нужен только для демонстрации «сломанного кода» (tests/sabotage.mjs): тест берёт
// миграции из временной папки с намеренно испорченной копией. Обычно переменная не задана.
const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? join(process.cwd(), "supabase", "migrations");

/**
 * Минимальные заглушки того, что в Supabase есть «из коробки», а в чистом PostgreSQL нет:
 * роли anon, authenticated и service_role, схема auth с таблицей users и функцией auth.uid(),
 * права по умолчанию на новые таблицы (как в Supabase).
 */
const SUPABASE_STUBS = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls; -- как в Supabase: сервер с секретным ключом обходит RLS

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  grant usage on schema public to service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/** Имена файлов миграций по порядку (имя начинается с даты-времени). */
export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/** Новая пустая база в памяти со всеми миграциями. Каждому тесту — своя, они не мешают друг другу. */
export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const file of migrationFiles()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }
  return db;
}
