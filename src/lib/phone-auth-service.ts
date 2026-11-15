// Вход по телефону через Telegram: СЦЕНАРИИ (привязка и вход).
// База и Telegram передаются снаружи — поэтому этот же код работает и на сайте
// (Supabase + настоящий бот), и в тестах (PGlite + бот-заглушка).

import {
  CODE_ERROR_TEXT,
  CODE_TTL_SECONDS,
  LINK_TOKEN_TTL_SECONDS,
  RESEND_COOLDOWN_SECONDS,
  checkCode,
  formatPhone,
  generateCode as defaultGenerateCode,
  generateLinkToken as defaultGenerateLinkToken,
  hashCode,
  hashToken,
  isOwnContact,
  normalizePhone,
  parseStartToken,
  type CodePurpose,
  type CodeRecord,
} from "@/lib/phone-auth";

// ---------------------------------------------------------------------
// Хранилище: тонкая обёртка над функциями из миграции 20261117100000
// ---------------------------------------------------------------------

/** Вызов функции базы. scalar — одно значение (или null), rows — список строк. */
export type DbCaller = {
  scalar: (fn: string, args: Record<string, unknown>) => Promise<unknown>;
  rows: (fn: string, args: Record<string, unknown>) => Promise<Record<string, unknown>[]>;
};

export type PhoneAuthStore = ReturnType<typeof createPhoneAuthStore>;

export function createPhoneAuthStore(db: DbCaller) {
  const toRecord = (r: Record<string, unknown>): CodeRecord => ({
    id: String(r.id),
    purpose: r.purpose as CodePurpose,
    user_id: String(r.user_id),
    chat_id: Number(r.chat_id),
    phone: String(r.phone),
    code_hash: String(r.code_hash),
    attempts: Number(r.attempts),
    expires_at: new Date(r.expires_at as string),
    used_at: r.used_at ? new Date(r.used_at as string) : null,
    created_at: new Date(r.created_at as string),
  });

  return {
    createLinkToken: (userId: string, tokenHash: string) =>
      db.scalar("phone_link_token_create", {
        p_user_id: userId,
        p_token_hash: tokenHash,
        p_ttl_seconds: LINK_TOKEN_TTL_SECONDS,
      }),
    bindLinkToken: async (tokenHash: string, chatId: number) =>
      ((await db.scalar("phone_link_token_bind", { p_token_hash: tokenHash, p_chat_id: chatId })) as string | null) ??
      null,
    takeLinkToken: async (chatId: number) =>
      ((await db.scalar("phone_link_token_take", { p_chat_id: chatId })) as string | null) ?? null,
    createCode: (row: { purpose: CodePurpose; userId: string; chatId: number; phone: string; codeHash: string }) =>
      db.scalar("phone_code_create", {
        p_purpose: row.purpose,
        p_user_id: row.userId,
        p_chat_id: row.chatId,
        p_phone: row.phone,
        p_code_hash: row.codeHash,
        p_ttl_seconds: CODE_TTL_SECONDS,
      }),
    latestCode: async (purpose: CodePurpose, userId: string) => {
      const rows = await db.rows("phone_code_latest", { p_purpose: purpose, p_user_id: userId });
      return rows[0] ? toRecord(rows[0]) : null;
    },
    registerFailure: (codeId: string) => db.scalar("phone_code_register_failure", { p_code_id: codeId }),
    confirmLink: async (codeId: string, userId: string) =>
      String(await db.scalar("phone_link_confirm", { p_code_id: codeId, p_user_id: userId })) as
        | "ok"
        | "code_invalid"
        | "phone_taken"
        | "no_user",
    consumeLogin: async (codeId: string, userId: string) =>
      Boolean(await db.scalar("phone_login_consume", { p_code_id: codeId, p_user_id: userId })),
    lookupVerifiedPhone: async (phone: string) => {
      const rows = await db.rows("phone_login_lookup", { p_phone: phone });
      return rows[0] ? { userId: String(rows[0].user_id), chatId: Number(rows[0].chat_id) } : null;
    },
  };
}

// ---------------------------------------------------------------------
// Сценарии
// ---------------------------------------------------------------------

/** Кнопка «Поделиться контактом» под полем ввода в Telegram. */
export const SHARE_CONTACT_KEYBOARD = {
  keyboard: [[{ text: "📱 Поделиться контактом", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};
export const REMOVE_KEYBOARD = { remove_keyboard: true };

export type SendMessage = (chatId: number, text: string, replyMarkup?: object) => Promise<void>;

type Fail = { ok: false; reason: string; message: string };

export function createPhoneAuth(
  store: PhoneAuthStore,
  send: SendMessage,
  deps: { generateCode?: () => string; generateLinkToken?: () => string; now?: () => Date } = {}
) {
  const newCode = deps.generateCode ?? defaultGenerateCode;
  const newToken = deps.generateLinkToken ?? defaultGenerateLinkToken;
  const now = deps.now ?? (() => new Date());

  return {
    /** Сайт, /account → «Привязать телефон»: токен для ссылки t.me/<бот>?start=<токен>. */
    async startLink(userId: string): Promise<string> {
      const token = newToken();
      await store.createLinkToken(userId, hashToken(token));
      return token;
    },

    /** Бот: «/start <токен>». Закрепляет токен за этим чатом и просит поделиться контактом. */
    async onStart(chatId: number, text: string | undefined): Promise<{ ok: true } | Fail> {
      const token = parseStartToken(text);
      const userId = token ? await store.bindLinkToken(hashToken(token), chatId) : null;
      if (!userId) {
        const message =
          "Ссылка для привязки устарела или неверна. Откройте сайт → «Аккаунт» → «Привязать телефон» ещё раз.";
        await send(chatId, message);
        return { ok: false, reason: "bad_token", message };
      }
      await send(
        chatId,
        "Чтобы привязать номер к аккаунту, нажмите кнопку «Поделиться контактом» ниже.",
        SHARE_CONTACT_KEYBOARD
      );
      return { ok: true };
    },

    /** Бот: пришёл контакт. Принимаем ТОЛЬКО свой контакт; шлём код привязки. */
    async onContact(message: {
      chat: { id: number };
      from?: { id: number };
      contact?: { user_id?: number; phone_number?: string };
    }): Promise<{ ok: true } | Fail> {
      const chatId = message.chat.id;
      const fail = async (reason: string, text: string): Promise<Fail> => {
        await send(chatId, text, REMOVE_KEYBOARD);
        return { ok: false, reason, message: text };
      };

      if (!isOwnContact(message))
        return fail("not_own_contact", "Можно поделиться только СВОИМ контактом — кнопкой «Поделиться контактом».");

      const phone = normalizePhone(message.contact?.phone_number);
      if (!phone) return fail("bad_phone", "Не удалось прочитать номер телефона из контакта.");

      const userId = await store.takeLinkToken(chatId);
      if (!userId)
        return fail("no_link_request", "Сначала откройте сайт → «Аккаунт» → «Привязать телефон», потом вернитесь сюда.");

      const code = newCode();
      await store.createCode({ purpose: "link", userId, chatId, phone, codeHash: hashCode(code, { purpose: "link", userId, chatId, phone }) });
      await send(
        chatId,
        `Код для привязки номера ${formatPhone(phone)}: ${code}\n\nВведите его на сайте на странице «Аккаунт». Код действует 5 минут. Никому его не сообщайте.`,
        REMOVE_KEYBOARD
      );
      return { ok: true };
    },

    /** Сайт: вошедший пользователь вводит код привязки. Только после этого телефон привязан. */
    async confirmLink(userId: string, codeInput: string): Promise<{ ok: true } | Fail> {
      const record = await store.latestCode("link", userId);
      const check = checkCode(record, { code: codeInput, purpose: "link", userId }, now());
      if (!check.ok) {
        if (check.reason === "mismatch" && record) await store.registerFailure(record.id);
        return { ok: false, reason: check.reason, message: CODE_ERROR_TEXT[check.reason] };
      }

      const result = await store.confirmLink(record!.id, userId);
      if (result === "ok") return { ok: true };
      const message =
        result === "phone_taken"
          ? "Этот номер уже привязан к другому аккаунту."
          : result === "no_user"
            ? "Пользователь не найден. Войдите заново."
            : "Код уже использован или устарел. Запросите новый.";
      return { ok: false, reason: result, message };
    },

    /**
     * Сайт, /login: человек ввёл номер. Если номер подтверждён у пользователя —
     * бот шлёт код в ЕГО chat_id. Наружу ответ одинаковый, есть номер или нет.
     */
    async requestLogin(phoneInput: string): Promise<{ ok: true; sent: boolean; phone: string } | Fail> {
      const phone = normalizePhone(phoneInput);
      if (!phone)
        return { ok: false, reason: "bad_phone", message: "Введите номер с кодом страны, например +7 700 123 45 67." };

      const owner = await store.lookupVerifiedPhone(phone);
      if (!owner) return { ok: true, sent: false, phone };

      const last = await store.latestCode("login", owner.userId);
      if (last && !last.used_at && now().getTime() - last.created_at.getTime() < RESEND_COOLDOWN_SECONDS * 1000)
        return { ok: true, sent: false, phone }; // код уже отправлен меньше минуты назад

      const code = newCode();
      await store.createCode({
        purpose: "login",
        userId: owner.userId,
        chatId: owner.chatId,
        phone,
        codeHash: hashCode(code, { purpose: "login", userId: owner.userId, chatId: owner.chatId, phone }),
      });
      await send(
        owner.chatId,
        `Код для входа на сайт: ${code}\n\nДействует 5 минут. Если вы не входили — просто проигнорируйте и никому не сообщайте код.`
      );
      return { ok: true, sent: true, phone };
    },

    /** Сайт, /login: человек ввёл код. Возвращает ID ТОГО ЖЕ пользователя — сессию создаёт сайт. */
    async verifyLogin(phoneInput: string, codeInput: string): Promise<{ ok: true; userId: string } | Fail> {
      const phone = normalizePhone(phoneInput);
      const owner = phone ? await store.lookupVerifiedPhone(phone) : null;
      if (!phone || !owner) return { ok: false, reason: "no_code", message: CODE_ERROR_TEXT.no_code };

      const record = await store.latestCode("login", owner.userId);
      const check = checkCode(
        record,
        { code: codeInput, purpose: "login", userId: owner.userId, chatId: owner.chatId, phone },
        now()
      );
      if (!check.ok) {
        if (check.reason === "mismatch" && record) await store.registerFailure(record.id);
        return { ok: false, reason: check.reason, message: CODE_ERROR_TEXT[check.reason] };
      }

      // Гасим код в базе одним действием — второй раз тот же код не пройдёт
      if (!(await store.consumeLogin(record!.id, owner.userId)))
        return { ok: false, reason: "used", message: CODE_ERROR_TEXT.used };

      return { ok: true, userId: owner.userId };
    },
  };
}

export type PhoneAuth = ReturnType<typeof createPhoneAuth>;
