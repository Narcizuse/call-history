import "server-only";

import { redirect } from "next/navigation";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { getSupabase } from "@/lib/supabase";

export type Role = "user" | "admin";

export type Viewer = {
  id: string;
  email: string | null;
  role: Role;
  phone: string | null; // только подтверждённый (другого в базе не бывает)
  user: User;
};

export const ROLE_LABEL: Record<Role, string> = {
  user: "пользователь",
  admin: "администратор",
};

/**
 * Кто сейчас вошёл и с какой ролью. Проверяется НА СЕРВЕРЕ:
 * getUser() спрашивает сервер Supabase, а не верит cookie на слово;
 * роль читается из таблицы app_users (RLS отдаёт только свою строку).
 */
export async function getViewer(): Promise<{ supabase: SupabaseClient | null; viewer: Viewer | null }> {
  const supabase = await getSupabase();
  if (!supabase) return { supabase: null, viewer: null };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, viewer: null };

  let { data, error } = await supabase.from("app_users").select("role, phone").eq("user_id", user.id).maybeSingle();
  if (error) {
    // Миграция с телефоном ещё не применена — читаем только роль, как раньше
    ({ data, error } = await supabase.from("app_users").select("role").eq("user_id", user.id).maybeSingle());
  }
  const role: Role = data?.role === "admin" ? "admin" : "user"; // нет строки — самые маленькие права

  const phone = typeof data?.phone === "string" ? data.phone : null;
  return { supabase, viewer: { id: user.id, email: user.email ?? null, role, phone, user } };
}

/** Для страниц: не вошёл — на /login. */
export async function requireViewer(nextPath = "/") {
  const ctx = await getViewer();
  if (ctx.supabase && !ctx.viewer) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return ctx;
}
