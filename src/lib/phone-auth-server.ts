import "server-only";

import { createPhoneAuth, createPhoneAuthStore } from "@/lib/phone-auth-service";
import { getSupabaseAdmin, supabaseCaller } from "@/lib/supabase-admin";
import { telegramSender } from "@/lib/telegram";

// Сборка входа по телефону для сайта: Supabase (секретный ключ) + настоящий бот.

const REQUIRED = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SECRET_KEY",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_BOT_USERNAME",
  "TELEGRAM_WEBHOOK_SECRET",
] as const;

/** Каких переменных не хватает (только имена — значения никогда не показываем). */
export function missingPhoneLoginEnv(): string[] {
  return REQUIRED.filter((name) => !process.env[name]);
}

export const NOT_CONFIGURED_PHONE =
  "Вход по телефону пока не настроен: на сервере не заданы переменные Telegram или секретный ключ Supabase.";

export function getPhoneAuth() {
  if (missingPhoneLoginEnv().length > 0) return null;
  const admin = getSupabaseAdmin()!;
  const send = telegramSender(process.env.TELEGRAM_BOT_TOKEN!);
  return {
    admin,
    botUsername: process.env.TELEGRAM_BOT_USERNAME!.replace(/^@/, ""),
    send,
    auth: createPhoneAuth(createPhoneAuthStore(supabaseCaller(admin)), send),
  };
}
