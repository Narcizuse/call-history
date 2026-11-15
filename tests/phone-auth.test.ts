import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

import { CODE_TTL_SECONDS, checkCode, hashCode, isOwnContact, normalizePhone, type CodeRecord } from "@/lib/phone-auth";
import { createPhoneAuth, createPhoneAuthStore } from "@/lib/phone-auth-service";
import { createTestDb } from "./helpers/db";
import { appUser, createUser, fakeTelegram, pgliteCaller } from "./helpers/phone";

// Вымышленные люди и чаты
const ANNA = { id: "aaaaaaaa-0000-4000-8000-000000000001", email: "anna.test@example.com", chat: 1001, phone: "+77001110011" };
const BORIS = { id: "bbbbbbbb-0000-4000-8000-000000000002", email: "boris.test@example.com", chat: 2002, phone: "+77002220022" };

/** Сообщение «Поделиться контактом» из Telegram. */
const contactMessage = (chat: number, fromId: number, contactUserId: number, phoneNumber: string) => ({
  chat: { id: chat },
  from: { id: fromId },
  contact: { user_id: contactUserId, phone_number: phoneNumber },
});

let db: PGlite;
let tg: ReturnType<typeof fakeTelegram>;
let auth: ReturnType<typeof createPhoneAuth>;

beforeEach(async () => {
  db = await createTestDb(); // новая база на каждый тест — тесты не мешают друг другу
  tg = fakeTelegram();
  auth = createPhoneAuth(createPhoneAuthStore(pgliteCaller(db)), tg.send);
  await createUser(db, ANNA.id, ANNA.email);
  await createUser(db, BORIS.id, BORIS.email);
});
afterEach(async () => {
  await db.close();
});

/** Привязка «как в жизни»: сайт → ссылка на бота → /start → контакт → код на сайте. */
async function linkPhone(person: typeof ANNA) {
  const token = await auth.startLink(person.id);
  expect((await auth.onStart(person.chat, `/start ${token}`)).ok).toBe(true);
  expect((await auth.onContact(contactMessage(person.chat, person.chat, person.chat, person.phone))).ok).toBe(true);
  const code = tg.lastCode(person.chat)!;
  expect(code).toMatch(/^\d{6}$/);
  return { code, result: await auth.confirmLink(person.id, code) };
}

describe("test 3: неподтверждённый телефон не привязывается к аккаунту", () => {
  test("поделился контактом, но код на сайте не ввёл → телефона нет, войти по нему нельзя", async () => {
    const token = await auth.startLink(ANNA.id);
    await auth.onStart(ANNA.chat, `/start ${token}`);
    await auth.onContact(contactMessage(ANNA.chat, ANNA.chat, ANNA.chat, ANNA.phone));
    expect(tg.codesSentTo(ANNA.chat)).toBe(1); // код привязки отправлен…

    const row = await appUser(db, ANNA.id); // …но телефон НЕ записан
    expect(row.phone).toBeNull();
    expect(row.phone_verified_at).toBeNull();

    const login = await auth.requestLogin(ANNA.phone);
    expect(login).toMatchObject({ ok: true, sent: false }); // код для входа не отправлен
    expect(tg.codesSentTo(ANNA.chat)).toBe(1);
  });

  test("неверный код привязки → телефон не записан", async () => {
    const token = await auth.startLink(ANNA.id);
    await auth.onStart(ANNA.chat, `/start ${token}`);
    await auth.onContact(contactMessage(ANNA.chat, ANNA.chat, ANNA.chat, ANNA.phone));
    const real = tg.lastCode(ANNA.chat)!;
    const wrong = real === "000000" ? "111111" : "000000";

    expect(await auth.confirmLink(ANNA.id, wrong)).toMatchObject({ ok: false, reason: "mismatch" });
    expect((await appUser(db, ANNA.id)).phone).toBeNull();
  });

  test("чужой контакт (contact.user_id ≠ from.id) не принимается, код не выдаётся", async () => {
    const token = await auth.startLink(ANNA.id);
    await auth.onStart(ANNA.chat, `/start ${token}`);
    const res = await auth.onContact(contactMessage(ANNA.chat, ANNA.chat, 999999, "+77009999999"));

    expect(res).toMatchObject({ ok: false, reason: "not_own_contact" });
    expect(tg.codesSentTo(ANNA.chat)).toBe(0);
    expect((await appUser(db, ANNA.id)).phone).toBeNull();
    expect(isOwnContact(contactMessage(1, 1, 2, "+77000000000"))).toBe(false);
    expect(isOwnContact(contactMessage(1, 1, 1, "+77000000000"))).toBe(true);
  });

  test("в обход кода база не даёт записать телефон без подтверждения", async () => {
    await expect(
      db.query("update public.app_users set phone = $1 where user_id = $2", [ANNA.phone, ANNA.id])
    ).rejects.toMatchObject({ code: "23514", message: expect.stringContaining("app_users_phone_verified") });
  });

  test("пользователи сайта и аноним не видят коды и не вызывают функции", async () => {
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      try {
        await expect(db.query("select * from public.phone_codes")).rejects.toMatchObject({ code: "42501" });
        await expect(db.query("select public.phone_login_lookup('+77001110011')")).rejects.toMatchObject({
          code: "42501",
        });
      } finally {
        await db.exec("reset role");
      }
    }
  });
});

describe("test 4a: код нельзя использовать дважды", () => {
  test("код привязки второй раз не принимается", async () => {
    const { code, result } = await linkPhone(ANNA);
    expect(result.ok).toBe(true);
    expect(await auth.confirmLink(ANNA.id, code)).toMatchObject({ ok: false, reason: "used" });
  });

  test("код входа второй раз не принимается", async () => {
    await linkPhone(ANNA);
    await auth.requestLogin(ANNA.phone);
    const code = tg.lastCode(ANNA.chat)!;

    expect(await auth.verifyLogin(ANNA.phone, code)).toMatchObject({ ok: true, userId: ANNA.id });
    expect(await auth.verifyLogin(ANNA.phone, code)).toMatchObject({ ok: false, reason: "used" });
  });
});

describe("test 4b: код, выданный одному chat_id / номеру, не подтверждает другого", () => {
  test("код входа Анны не подходит для номера Бориса (и наоборот)", async () => {
    await linkPhone(ANNA);
    await linkPhone(BORIS);
    await auth.requestLogin(ANNA.phone);
    await auth.requestLogin(BORIS.phone);
    const annaCode = tg.lastCode(ANNA.chat)!;
    const borisCode = tg.lastCode(BORIS.chat)!;
    expect(annaCode).not.toBe(borisCode);

    expect((await auth.verifyLogin(BORIS.phone, annaCode)).ok).toBe(false);
    expect((await auth.verifyLogin(ANNA.phone, borisCode)).ok).toBe(false);
    // свои коды при этом работают
    expect(await auth.verifyLogin(ANNA.phone, annaCode)).toMatchObject({ ok: true, userId: ANNA.id });
    expect(await auth.verifyLogin(BORIS.phone, borisCode)).toMatchObject({ ok: true, userId: BORIS.id });
  });

  test("код привязки Анны не привязывает телефон Борису", async () => {
    const token = await auth.startLink(ANNA.id);
    await auth.onStart(ANNA.chat, `/start ${token}`);
    await auth.onContact(contactMessage(ANNA.chat, ANNA.chat, ANNA.chat, ANNA.phone));
    const annaCode = tg.lastCode(ANNA.chat)!;

    expect((await auth.confirmLink(BORIS.id, annaCode)).ok).toBe(false);
    expect((await appUser(db, BORIS.id)).phone).toBeNull();
  });

  test("ссылку привязки нельзя «перехватить» из другого чата", async () => {
    const token = await auth.startLink(ANNA.id);
    expect((await auth.onStart(ANNA.chat, `/start ${token}`)).ok).toBe(true);
    expect(await auth.onStart(BORIS.chat, `/start ${token}`)).toMatchObject({ ok: false, reason: "bad_token" });
    // Борис делится своим контактом — у его чата нет запроса на привязку
    expect(await auth.onContact(contactMessage(BORIS.chat, BORIS.chat, BORIS.chat, BORIS.phone))).toMatchObject({
      ok: false,
      reason: "no_link_request",
    });
  });

  test("чистая функция: тот же код с другим chat_id / номером отклоняется", () => {
    const now = new Date("2026-11-17T10:00:00Z");
    const ctx = { purpose: "login" as const, userId: ANNA.id, chatId: ANNA.chat, phone: ANNA.phone };
    const record: CodeRecord = {
      id: "c1",
      purpose: "login",
      user_id: ANNA.id,
      chat_id: ANNA.chat,
      phone: ANNA.phone,
      code_hash: hashCode("123456", ctx),
      attempts: 0,
      expires_at: new Date(now.getTime() + CODE_TTL_SECONDS * 1000),
      used_at: null,
      created_at: now,
    };
    const attempt = { code: "123456", purpose: "login" as const, userId: ANNA.id, chatId: ANNA.chat, phone: ANNA.phone };

    expect(checkCode(record, attempt, now)).toEqual({ ok: true });
    expect(checkCode(record, { ...attempt, chatId: BORIS.chat }, now)).toMatchObject({ reason: "wrong_target" });
    expect(checkCode(record, { ...attempt, phone: BORIS.phone }, now)).toMatchObject({ reason: "wrong_target" });
    expect(checkCode(record, { ...attempt, userId: BORIS.id }, now)).toMatchObject({ reason: "wrong_target" });
    // хэш «привязан» к чату: перенести запись кода на другой chat_id не поможет
    expect(checkCode({ ...record, chat_id: BORIS.chat }, { ...attempt, chatId: BORIS.chat }, now)).toMatchObject({
      reason: "mismatch",
    });
    // и срок: через 5 минут код мёртв
    expect(checkCode(record, attempt, new Date(now.getTime() + CODE_TTL_SECONDS * 1000))).toMatchObject({
      reason: "expired",
    });
  });
});

describe("test 5: полный сценарий «привязка → вход по телефону» даёт тот же user ID", () => {
  test("Анна привязывает номер и входит по нему — это тот же пользователь", async () => {
    // 1. Привязка: в контакте номер в «домашнем» формате — приводится к +7…
    const token = await auth.startLink(ANNA.id);
    await auth.onStart(ANNA.chat, `/start ${token}`);
    await auth.onContact(contactMessage(ANNA.chat, ANNA.chat, ANNA.chat, "8 (700) 111-00-11"));
    const linkCode = tg.lastCode(ANNA.chat)!;
    expect(await auth.confirmLink(ANNA.id, linkCode)).toEqual({ ok: true });

    const row = await appUser(db, ANNA.id);
    expect(row.phone).toBe(ANNA.phone);
    expect(row.phone_verified_at).not.toBeNull();
    expect(Number(row.telegram_chat_id)).toBe(ANNA.chat);

    // 2. Вход по телефону: номер введён как угодно, код приходит в ЕЁ чат
    expect(await auth.requestLogin("+7 700 111 00 11")).toMatchObject({ ok: true, sent: true, phone: ANNA.phone });
    const loginCode = tg.lastCode(ANNA.chat)!;
    expect(loginCode).not.toBe(linkCode);

    const login = await auth.verifyLogin("8 700 111 00 11", loginCode);
    expect(login).toEqual({ ok: true, userId: ANNA.id }); // тот же ID, новый аккаунт не создан

    const users = await db.query<{ n: number }>("select count(*)::int as n from auth.users");
    expect(users.rows[0].n).toBe(2);
    expect(normalizePhone("8 (700) 111-00-11")).toBe(ANNA.phone);
  });
});
