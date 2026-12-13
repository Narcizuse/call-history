import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { DbCaller } from "@/lib/phone-auth-service";

// Подключение к Supabase с СЕКРЕТНЫМ ключом (SUPABASE_SECRET_KEY).
// Только на сервере: «server-only» не даст случайно импортировать файл в браузерный код.
// Нужен для входа по телефону: функции кодов доступны только серверу,
// и только сервер может создать сессию для найденного по номеру пользователя.

export function getSupabaseAdmin(): SupabaseClient | null {
  // SUPABASE_URL (только сервер, читается при запуске) — чтобы на локальном сервере можно было
  // «остановить базу» для проверки /api/health; по умолчанию — общий адрес проекта.
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  return createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Вызов функций базы через Supabase (rpc) — в том же виде, что и в тестах через PGlite. */
export function supabaseCaller(admin: SupabaseClient): DbCaller {
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw new Error(`База: ${fn}: ${error.message}`);
    return data as unknown;
  };
  return {
    scalar: async (fn, args) => (await rpc(fn, args)) ?? null,
    rows: async (fn, args) => ((await rpc(fn, args)) as Record<string, unknown>[] | null) ?? [],
  };
}
