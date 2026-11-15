import { describe, expect, test, vi } from "vitest";

import { todayISO } from "@/lib/companies";
import { buildReminders, reminderLine, runReminders, type ReminderCompany } from "@/lib/reminders";
import { createTestDb } from "./helpers/db";

const HEAD = { id: "m-head", name: "Руководитель" };
const MANAGER_B = { id: "m-b", name: "Менеджер Б" };
const MANAGER_A = { id: "m-a", name: "Менеджер А" };

const company = (
  name: string,
  responsible: { id: string; name: string },
  next_step_date: string | null,
  next_step = "Позвонить"
): ReminderCompany => ({
  name,
  responsible,
  lastTouch: next_step_date ? { next_step, next_step_date } : null,
});

describe("test 6a: buildReminders — только просроченные, дни считаются верно", () => {
  const TODAY = "2026-11-18";
  const companies: ReminderCompany[] = [
    company("ТОО «Ак-Жол Логистик»", MANAGER_B, "2026-11-13", "Позвонить директору по бюджету"), // −5
    company("АО «Степной кирпичный завод»", HEAD, "2026-11-16", "Прислать пакет документов"), // −2
    company("ТОО «Северный элеватор»", HEAD, "2026-11-17", "Отправить проект договора"), // −1 (вчера)
    company("АО «Мебельная фабрика Арна»", HEAD, "2026-11-18"), // сегодня — НЕ просрочен
    company("ТОО «Тепло-Сервис Восток»", MANAGER_A, "2026-11-21"), // будущее — НЕ просрочен
    company("ТОО «Южный молочный комбинат»", MANAGER_A, null), // касаний нет — НЕ просрочен
    company("ТОО «Старый долг»", MANAGER_B, "2026-10-28", "Напомнить о КП"), // −21, через границу месяца
  ];
  const r = buildReminders(companies, TODAY);

  test("в напоминания попали только просроченные", () => {
    const names = r.perResponsible.flatMap((p) => p.items.map((i) => i.company)).sort();
    expect(names).toEqual(
      ["АО «Степной кирпичный завод»", "ТОО «Ак-Жол Логистик»", "ТОО «Северный элеватор»", "ТОО «Старый долг»"].sort()
    );
    expect(r.summary.total).toBe(4);
    // у Менеджера А ничего не просрочено — ему напоминания нет
    expect(r.perResponsible.map((p) => p.responsibleName)).not.toContain("Менеджер А");
  });

  test("дни просрочки: 1, 2, 5, 21 (в том числе через границу месяца)", () => {
    const days = Object.fromEntries(r.perResponsible.flatMap((p) => p.items.map((i) => [i.company, i.daysOverdue])));
    expect(days).toEqual({
      "ТОО «Северный элеватор»": 1,
      "АО «Степной кирпичный завод»": 2,
      "ТОО «Ак-Жол Логистик»": 5,
      "ТОО «Старый долг»": 21,
    });
  });

  test("текст: «ТОО …: следующий шаг просрочен на N дней — <шаг>», группировка по ответственному", () => {
    const head = r.perResponsible.find((p) => p.responsibleName === "Руководитель")!;
    expect(head.items).toHaveLength(2);
    expect(head.text).toContain("АО «Степной кирпичный завод»: следующий шаг просрочен на 2 дня — Прислать пакет документов");
    expect(head.text).toContain("ТОО «Северный элеватор»: следующий шаг просрочен на 1 день — Отправить проект договора");

    const b = r.perResponsible.find((p) => p.responsibleName === "Менеджер Б")!;
    expect(b.items.map((i) => i.daysOverdue)).toEqual([21, 5]); // самые старые долги — первыми
    expect(reminderLine(b.items[1])).toBe(
      "ТОО «Ак-Жол Логистик»: следующий шаг просрочен на 5 дней — Позвонить директору по бюджету"
    );
  });

  test("сводка для admin: сколько и по кому", () => {
    expect(r.summary.byResponsible).toEqual([
      { name: "Менеджер Б", count: 2 },
      { name: "Руководитель", count: 2 },
    ]);
    expect(r.summary.text).toContain("просрочено 4 шага");
    expect(r.summary.text).toContain("• Руководитель — 2");
  });

  test("«сегодня» берётся по Алматы: 23:30 UTC 17-го — это уже 18-е в Алматы", () => {
    expect(todayISO(new Date("2026-11-17T23:30:00Z"))).toBe("2026-11-18");
    const late = buildReminders([company("ТОО «Северный элеватор»", HEAD, "2026-11-17")], todayISO(new Date("2026-11-17T23:30:00Z")));
    expect(late.summary.total).toBe(1);
  });

  test("нет просрочек — нет напоминаний", () => {
    const none = buildReminders([company("ТОО «Х»", HEAD, "2026-11-18")], TODAY);
    expect(none.perResponsible).toEqual([]);
    expect(none.summary.total).toBe(0);
  });
});

describe("test 6b: не-admin не может запустить отправку", () => {
  const SECRET = "test-cron-secret-not-real";

  test("user с сайта получает отказ 403, бот не вызывается", async () => {
    const send = vi.fn(async () => "sent");
    const res = await runReminders({ kind: "manual", role: "user" }, { cronSecret: SECRET, send });
    expect(res).toMatchObject({ ok: false, status: 403 });
    expect(send).not.toHaveBeenCalled();
  });

  test("невошедший получает отказ 401, бот не вызывается", async () => {
    const send = vi.fn(async () => "sent");
    expect(await runReminders({ kind: "manual", role: null }, { cronSecret: SECRET, send })).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(send).not.toHaveBeenCalled();
  });

  test("запрос к /api/cron/reminders без секрета или с чужим секретом — отказ 401", async () => {
    const send = vi.fn(async () => "sent");
    for (const authorization of [null, "", "Bearer wrong", SECRET /* без «Bearer » */]) {
      expect(await runReminders({ kind: "cron", authorization }, { cronSecret: SECRET, send })).toMatchObject({
        ok: false,
        status: 401,
      });
    }
    // секрет не задан на сервере — тоже отказ, даже с «пустым» заголовком
    expect(
      await runReminders({ kind: "cron", authorization: "Bearer " }, { cronSecret: undefined, send })
    ).toMatchObject({ ok: false, status: 401 });
    expect(send).not.toHaveBeenCalled();
  });

  test("admin и Vercel Cron с верным секретом — отправка запускается", async () => {
    const send = vi.fn(async () => "sent");
    expect(await runReminders({ kind: "manual", role: "admin" }, { cronSecret: SECRET, send })).toEqual({
      ok: true,
      result: "sent",
    });
    expect(
      await runReminders({ kind: "cron", authorization: `Bearer ${SECRET}` }, { cronSecret: SECRET, send })
    ).toEqual({ ok: true, result: "sent" });
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("миграция: участник команды ↔ пользователь", () => {
  test("team_members.user_id ссылается на app_users и уникален", async () => {
    const db = await createTestDb();
    try {
      const uid = "cccccccc-0000-4000-8000-000000000003";
      await db.query("insert into auth.users (id, email) values ($1, 'head.test@example.com')", [uid]);
      await db.query("update public.team_members set user_id = $1 where name = 'Руководитель'", [uid]);
      const row = await db.query<{ user_id: string }>("select user_id from public.team_members where name = 'Руководитель'");
      expect(row.rows[0].user_id).toBe(uid);

      // тот же пользователь не может быть двумя участниками
      await expect(
        db.query("update public.team_members set user_id = $1 where name = 'Менеджер А'", [uid])
      ).rejects.toMatchObject({ code: "23505" });
      // несуществующий пользователь — отказ
      await expect(
        db.query("update public.team_members set user_id = 'dddddddd-0000-4000-8000-000000000004' where name = 'Менеджер Б'")
      ).rejects.toMatchObject({ code: "23503" });
    } finally {
      await db.close();
    }
  });
});
