"use server";

// Привязка телефона и вход по телефону. Всё — на сервере.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getViewer } from "@/lib/auth";
import { NOT_CONFIGURED_PHONE, getPhoneAuth } from "@/lib/phone-auth-server";
import { getSupabase } from "@/lib/supabase";

// ---------- Привязка (страница «Аккаунт», только для вошедших) ----------

export type LinkStartState = { url?: string; error?: string };

/** «Привязать телефон»: одноразовая ссылка на бота. */
export async function createPhoneLinkUrl(): Promise<LinkStartState> {
  const { viewer } = await getViewer(); // кто вошёл — проверка на сервере
  if (!viewer) return { error: "Войдите заново." };
  const phone = getPhoneAuth();
  if (!phone) return { error: NOT_CONFIGURED_PHONE };

  const token = await phone.auth.startLink(viewer.id);
  return { url: `https://t.me/${phone.botUsername}?start=${token}` };
}

export type LinkConfirmState = { error?: string; done?: boolean };

/** Ввод кода из Telegram. Только после верного кода телефон записывается как подтверждённый. */
export async function confirmPhoneLink(_prev: LinkConfirmState, formData: FormData): Promise<LinkConfirmState> {
  const { viewer } = await getViewer();
  if (!viewer) return { error: "Войдите заново." };
  const phone = getPhoneAuth();
  if (!phone) return { error: NOT_CONFIGURED_PHONE };

  const result = await phone.auth.confirmLink(viewer.id, String(formData.get("code") ?? ""));
  if (!result.ok) return { error: result.message };

  revalidatePath("/account");
  return { done: true };
}

// ---------- Вход по телефону (страница «Вход») ----------

export type PhoneLoginState = { step: "phone" | "code"; phone?: string; info?: string; error?: string };

const SENT_INFO =
  "Если этот номер привязан к аккаунту, бот @Pulse_deals_bot прислал код в Telegram. Код действует 5 минут.";

export async function requestPhoneLoginCode(_prev: PhoneLoginState, formData: FormData): Promise<PhoneLoginState> {
  const phone = getPhoneAuth();
  if (!phone) return { step: "phone", error: NOT_CONFIGURED_PHONE };

  const result = await phone.auth.requestLogin(String(formData.get("phone") ?? ""));
  if (!result.ok) return { step: "phone", error: result.message, phone: String(formData.get("phone") ?? "") };
  // Ответ одинаковый, есть такой номер или нет — чтобы нельзя было перебором узнать чужие номера
  return { step: "code", phone: result.phone, info: SENT_INFO.replace("@Pulse_deals_bot", "@" + phone.botUsername) };
}

export async function verifyPhoneLoginCode(_prev: PhoneLoginState, formData: FormData): Promise<PhoneLoginState> {
  const phoneNumber = String(formData.get("phone") ?? "");
  const nextRaw = String(formData.get("next") ?? "/");
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
  const phone = getPhoneAuth();
  if (!phone) return { step: "code", phone: phoneNumber, error: NOT_CONFIGURED_PHONE };

  const result = await phone.auth.verifyLogin(phoneNumber, String(formData.get("code") ?? ""));
  if (!result.ok) return { step: "code", phone: phoneNumber, error: result.message };

  // Код верный → сессия для ТОГО ЖЕ пользователя (тот же ID): одноразовая ссылка входа
  // по его почте создаётся и сразу проверяется на сервере — письмо никуда не отправляется.
  const { data: found } = await phone.admin.auth.admin.getUserById(result.userId);
  const email = found?.user?.email;
  if (!email)
    return { step: "code", phone: phoneNumber, error: "У аккаунта нет почты — войдите через Google или по почте." };

  const { data: link, error: linkError } = await phone.admin.auth.admin.generateLink({ type: "magiclink", email });
  const supabase = await getSupabase();
  if (linkError || !link?.properties?.hashed_token || !supabase)
    return { step: "code", phone: phoneNumber, error: "Не удалось создать сессию. Попробуйте ещё раз." };

  const { error: sessionError } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.properties.hashed_token,
  });
  if (sessionError) return { step: "code", phone: phoneNumber, error: "Не удалось войти: " + sessionError.message };

  redirect(next);
}
