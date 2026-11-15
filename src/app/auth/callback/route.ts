import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { getSupabase } from "@/lib/supabase";

// Сюда Supabase возвращает человека после Google или после клика по ссылке из письма.
// Здесь одноразовый код меняется на сессию (cookie), и человек попадает на сайт.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const fail = (message: string) =>
    NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(message)}`, url.origin));

  // Supabase сам сообщил об ошибке (например, ссылка устарела)
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (providerError) return fail(describe(providerError));

  const supabase = await getSupabase();
  if (!supabase) return fail("База не подключена.");

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  let error: { message: string } | null = null;
  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code)); // Google и стандартное письмо
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })); // если шаблон письма изменят на token_hash
  } else {
    return fail("В ссылке нет кода входа. Попробуйте войти ещё раз.");
  }

  if (error) return fail(describe(error.message));
  return NextResponse.redirect(new URL(next, url.origin));
}

function safeNext(v: string | null) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

function describe(message: string) {
  if (/code verifier|both auth code and code verifier/i.test(message))
    return "Откройте ссылку из письма в том же браузере, в котором запрашивали вход.";
  if (/expired|invalid/i.test(message)) return "Ссылка для входа устарела или уже использована. Запросите новую.";
  return `Не удалось войти: ${message}`;
}
