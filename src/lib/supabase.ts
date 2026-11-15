import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

// Подключение к Supabase на сервере. Сессия (кто вошёл) хранится в cookie,
// поэтому каждый запрос к базе идёт от имени вошедшего пользователя — и RLS
// в базе знает, кто это и какая у него роль.
// Адрес и ключ — только из переменных окружения (Vercel / .env.local).

export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export async function getSupabase(): Promise<SupabaseClient | null> {
  // Данные пользователя нужны строго в момент запроса — сначала connection().
  // Без этого Next.js 16 может подготовить (или «запечь» при сборке) страницу заранее.
  await connection();

  const env = supabaseEnv();
  if (!env) return null;

  const cookieStore = await cookies();
  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Из серверного компонента cookie записать нельзя — это нормально:
          // сессию продлевает src/proxy.ts при каждом запросе.
        }
      },
    },
  });
}

export const NOT_CONFIGURED_MESSAGE =
  "База не подключена: не заданы переменные NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.";

export const CONNECTION_ERROR_MESSAGE =
  "Не удалось связаться с базой данных. Проверьте интернет и попробуйте ещё раз.";
