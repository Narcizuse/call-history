"use server";

// Вход и выход. Всё выполняется на сервере.

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { NOT_CONFIGURED_MESSAGE, getSupabase } from "@/lib/supabase";

export type MagicLinkState = { sentTo?: string; error?: string; email?: string };

/** Адрес сайта, с которого пришёл запрос (Vercel или localhost) — туда вернёт Supabase. */
async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Куда вернуться после входа: только пути внутри сайта, никаких чужих адресов. */
function safeNext(value: FormDataEntryValue | null) {
  const v = typeof value === "string" ? value : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

function callbackUrl(origin: string, next: string) {
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await getSupabase();
  if (!supabase) redirect(`/login?error=${encodeURIComponent(NOT_CONFIGURED_MESSAGE)}`);

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(await siteOrigin(), safeNext(formData.get("next"))) },
  });
  if (error || !data.url)
    redirect(`/login?error=${encodeURIComponent("Не удалось начать вход через Google: " + (error?.message ?? ""))}`);

  redirect(data.url); // на страницу Google
}

export async function sendMagicLink(_prev: MagicLinkState, formData: FormData): Promise<MagicLinkState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Введите почту в виде name@example.com", email };

  const supabase = await getSupabase();
  if (!supabase) return { error: NOT_CONFIGURED_MESSAGE, email };

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl(await siteOrigin(), safeNext(formData.get("next"))) },
  });

  if (error) {
    if (error.status === 429 || /rate limit|security purposes/i.test(error.message))
      return {
        error:
          "Слишком много писем подряд. Встроенная почта Supabase отправляет лишь несколько писем в час — подождите и попробуйте снова или войдите через Google.",
        email,
      };
    return { error: `Не удалось отправить письмо: ${error.message}`, email };
  }
  return { sentTo: email };
}

export async function signOut() {
  const supabase = await getSupabase();
  await supabase?.auth.signOut();
  redirect("/login");
}
