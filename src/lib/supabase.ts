import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Подключение к Supabase. Адрес и ключ берутся только из переменных окружения:
// на Vercel — из настроек проекта, локально — из файла .env.local (он не попадает в git).
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const NOT_CONFIGURED_MESSAGE =
  "База не подключена: не заданы переменные NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.";

export const CONNECTION_ERROR_MESSAGE =
  "Не удалось связаться с базой данных. Проверьте интернет и попробуйте ещё раз.";
