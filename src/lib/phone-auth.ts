// Вход по телефону через Telegram: ЧИСТЫЕ функции (без базы и без сети).
// Здесь принимаются все решения «можно / нельзя»; база и Telegram — в других файлах.

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const CODE_TTL_SECONDS = 5 * 60; // код живёт 5 минут
export const LINK_TOKEN_TTL_SECONDS = 15 * 60; // ссылка на бота для привязки — 15 минут
export const MAX_CODE_ATTEMPTS = 5; // после 5 неверных вводов код сгорает
export const RESEND_COOLDOWN_SECONDS = 60; // новый код для входа — не чаще раза в минуту

export type CodePurpose = "link" | "login";

/** Код, как он хранится в базе (без самого кода — только хэш). */
export type CodeRecord = {
  id: string;
  purpose: CodePurpose;
  user_id: string;
  chat_id: number;
  phone: string;
  code_hash: string;
  attempts: number;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
};

/** С чем человек пришёл проверять код. chatId/phone — если известны (при входе известны). */
export type CodeAttempt = {
  code: string;
  purpose: CodePurpose;
  userId: string;
  chatId?: number;
  phone?: string;
};

export type CheckResult =
  | { ok: true }
  | { ok: false; reason: "no_code" | "used" | "expired" | "too_many_attempts" | "wrong_target" | "mismatch" };

/**
 * Номер → единый вид «+77001234567». Пробелы, скобки и дефисы убираются,
 * казахстанский/российский формат «8 7xx…» превращается в «+7 7xx…».
 * Нужен код страны: без него — null (не угадываем).
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("8")) digits = "7" + digits.slice(1);
  if (digits.length < 11 || digits.length > 15) return null;
  return "+" + digits;
}

/** «+77001234567» → «+7 700 123 45 67» (для показа на экране). */
export function formatPhone(phone: string): string {
  const m = phone.match(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+7 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

/** Контакт из Telegram принимаем, только если это контакт САМОГО отправителя. */
export function isOwnContact(message: {
  from?: { id: number };
  contact?: { user_id?: number; phone_number?: string };
}): boolean {
  const fromId = message.from?.id;
  const contactUserId = message.contact?.user_id;
  return typeof fromId === "number" && typeof contactUserId === "number" && fromId === contactUserId;
}

/** Из «/start TOKEN» достаёт TOKEN (Telegram разрешает только A-Z a-z 0-9 _ -, до 64 символов). */
export function parseStartToken(text: string | undefined): string | null {
  const m = text?.trim().match(/^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{16,64})$/);
  return m ? m[1] : null;
}

/** Одноразовый токен привязки для ссылки t.me/<бот>?start=<токен>. */
export function generateLinkToken(): string {
  return randomBytes(32).toString("base64url"); // 43 символа
}

/** 6-значный код. */
export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Сравнение секретов без утечки по времени (для заголовка webhook). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Хэш кода «привязан» к назначению, пользователю, чату и номеру:
 * тот же код с другим chat_id / номером / пользователем даст другой хэш.
 */
export function hashCode(
  code: string,
  ctx: { purpose: CodePurpose; userId: string; chatId: number; phone: string }
): string {
  return createHash("sha256")
    .update(`${ctx.purpose}|${ctx.userId}|${ctx.chatId}|${ctx.phone}|${code}`)
    .digest("hex");
}

/** Главная проверка кода. Ничего не меняет — только решает. */
export function checkCode(record: CodeRecord | null, attempt: CodeAttempt, now: Date): CheckResult {
  if (!record) return { ok: false, reason: "no_code" };
  if (record.used_at) return { ok: false, reason: "used" };
  if (record.expires_at.getTime() <= now.getTime()) return { ok: false, reason: "expired" };
  if (record.attempts >= MAX_CODE_ATTEMPTS) return { ok: false, reason: "too_many_attempts" };

  // Код выдан другому назначению / пользователю / чату / номеру — чужой
  if (record.purpose !== attempt.purpose || record.user_id !== attempt.userId)
    return { ok: false, reason: "wrong_target" };
  if (attempt.chatId !== undefined && attempt.chatId !== record.chat_id) return { ok: false, reason: "wrong_target" };
  if (attempt.phone !== undefined && attempt.phone !== record.phone) return { ok: false, reason: "wrong_target" };

  const code = attempt.code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: "mismatch" };

  const expected = Buffer.from(record.code_hash, "hex");
  const actual = Buffer.from(
    hashCode(code, { purpose: record.purpose, userId: record.user_id, chatId: record.chat_id, phone: record.phone }),
    "hex"
  );
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return { ok: false, reason: "mismatch" };

  return { ok: true };
}

/** Понятный текст для человека по причине отказа. */
export const CODE_ERROR_TEXT: Record<Exclude<CheckResult, { ok: true }>["reason"], string> = {
  no_code: "Кода нет. Запросите новый.",
  used: "Этот код уже использован. Запросите новый.",
  expired: "Код устарел (живёт 5 минут). Запросите новый.",
  too_many_attempts: "Слишком много неверных попыток. Запросите новый код.",
  wrong_target: "Этот код выдан не для этого номера. Запросите новый.",
  mismatch: "Неверный код.",
};
