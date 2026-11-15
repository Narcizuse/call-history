// Помощники для тестов входа по телефону: вызов функций базы в PGlite от роли service_role
// (как на сайте с секретным ключом) и бот-заглушка, которая запоминает сообщения.

import type { PGlite } from "@electric-sql/pglite";

import type { DbCaller, SendMessage } from "@/lib/phone-auth-service";

export function pgliteCaller(db: PGlite): DbCaller {
  const call = async (fn: string, args: Record<string, unknown>) => {
    if (!/^[a-z_]+$/.test(fn)) throw new Error("bad function name " + fn);
    const keys = Object.keys(args);
    const named = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    return { expr: `public.${fn}(${named})`, params: keys.map((k) => args[k]) };
  };
  const asServer = async <T>(work: () => Promise<T>) => {
    await db.exec("set role service_role");
    try {
      return await work();
    } finally {
      await db.exec("reset role");
    }
  };
  return {
    scalar: async (fn, args) => {
      const { expr, params } = await call(fn, args);
      const r = await asServer(() => db.query<{ v: unknown }>(`select ${expr} as v`, params));
      return r.rows[0]?.v ?? null;
    },
    rows: async (fn, args) => {
      const { expr, params } = await call(fn, args);
      const r = await asServer(() => db.query<Record<string, unknown>>(`select * from ${expr}`, params));
      return r.rows;
    },
  };
}

export type SentMessage = { chatId: number; text: string; replyMarkup?: object };

/** Бот-заглушка: ничего не отправляет, только запоминает. */
export function fakeTelegram() {
  const sent: SentMessage[] = [];
  const send: SendMessage = async (chatId, text, replyMarkup) => {
    sent.push({ chatId, text, replyMarkup });
  };
  /** Последний 6-значный код, который «бот» отправил в этот чат. */
  const lastCode = (chatId: number) => {
    const msg = [...sent].reverse().find((m) => m.chatId === chatId && /\b\d{6}\b/.test(m.text));
    return msg?.text.match(/\b(\d{6})\b/)?.[1] ?? null;
  };
  const codesSentTo = (chatId: number) => sent.filter((m) => m.chatId === chatId && /\b\d{6}\b/.test(m.text)).length;
  return { sent, send, lastCode, codesSentTo };
}

/** Новый пользователь (как после входа через Google / почту): строка в app_users создаётся триггером. */
export async function createUser(db: PGlite, id: string, email: string) {
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  return id;
}

export async function appUser(db: PGlite, userId: string) {
  const r = await db.query<{ phone: string | null; phone_verified_at: Date | null; telegram_chat_id: string | number | null }>(
    "select phone, phone_verified_at, telegram_chat_id from public.app_users where user_id = $1",
    [userId]
  );
  return r.rows[0];
}
