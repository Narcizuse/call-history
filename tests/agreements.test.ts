// Тесты фичи «Договорённость с подтверждением».
// Все правила проверяются на настоящей базе (PGlite + миграции из supabase/migrations),
// боевая база Supabase не используется.

import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { PGlite } from "@electric-sql/pglite";

import { createTestDb } from "./helpers/db";

// Аккаунты (auth.users) для сценариев
const USERS = {
  founder: "00000000-0000-4000-8000-000000000001", // Учредитель
  head: "00000000-0000-4000-8000-000000000002", // Руководитель
  mgrA: "00000000-0000-4000-8000-000000000003", // Менеджер А
  mgrB: "00000000-0000-4000-8000-000000000004", // Менеджер Б (аккаунта у участника нет в сценарии «без аккаунта»)
  admin: "00000000-0000-4000-8000-000000000009", // admin, но не участник команды
} as const;

let db: PGlite;
const ids: Record<string, string> = {};

/** Выполнить запрос от имени вошедшего пользователя (как приходит из сайта). */
async function asUser<T>(user: keyof typeof USERS, sql: string, params: unknown[] = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [USERS[user]]);
  await db.exec("set role authenticated");
  try {
    return await db.query<T>(sql, params);
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

/** Записать договорённость от имени пользователя; возвращает id касания. */
async function record(opts: {
  by: keyof typeof USERS;
  who: string; // имя участника, который говорил
  decider?: string | null; // имя решающего
  text?: string;
}) {
  const res = await asUser<{ id: string }>(
    opts.by,
    `select id from public.record_agreement($1, $2, $3, $4, current_date + 3, $5)`,
    [
      "ТЕСТ-001",
      ids[opts.who],
      opts.text ?? "Согласовать техзадание",
      "Позвонить и узнать ответ",
      opts.decider ? ids[opts.decider] : null,
    ]
  );
  return res.rows[0].id;
}

async function decide(by: keyof typeof USERS, touchId: string, decision: "confirmed" | "rejected") {
  return asUser(by, `select * from public.decide_agreement($1, $2)`, [touchId, decision]);
}

async function state(touchId: string) {
  const r = await db.query<{ decision: string | null; decided_at: Date | null; agreement: string }>(
    "select decision, decided_at, agreement from public.touches where id = $1",
    [touchId]
  );
  return r.rows[0];
}

async function countTouches() {
  const r = await db.query<{ n: number }>("select count(*)::int as n from public.touches");
  return r.rows[0].n;
}

beforeAll(async () => {
  db = await createTestDb();

  const members = await db.query<{ id: string; name: string }>("select id, name from public.team_members");
  for (const m of members.rows) ids[m.name] = m.id;

  for (const [key, id] of Object.entries(USERS)) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${key}@example.com`]);
  }
  // Связываем участников с аккаунтами (у Менеджера Б аккаунта нет)
  await db.query("update public.team_members set user_id = $1 where name = 'Учредитель'", [USERS.founder]);
  await db.query("update public.team_members set user_id = $1 where name = 'Руководитель'", [USERS.head]);
  await db.query("update public.team_members set user_id = $1 where name = 'Менеджер А'", [USERS.mgrA]);
  await db.query("update public.app_users set role = 'admin' where user_id = $1", [USERS.admin]);
});

afterAll(async () => {
  await db.close();
});

describe("переходы между статусами", () => {
  test("T1: записать с решающим → статус «ждёт решения», «записал» берётся из аккаунта", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    const row = await db.query<{ decision: string; decided_at: Date | null; recorded_by_id: string; decider_id: string }>(
      "select decision, decided_at, recorded_by_id, decider_id from public.touches where id = $1",
      [id]
    );
    expect(row.rows[0].decision).toBe("pending");
    expect(row.rows[0].decided_at).toBeNull();
    expect(row.rows[0].recorded_by_id).toBe(ids["Менеджер А"]);
    expect(row.rows[0].decider_id).toBe(ids["Руководитель"]);
  });

  test("T2: записать без решающего → обычное касание, статуса нет", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер А", decider: null });
    const s = await state(id);
    expect(s.decision).toBeNull();
    expect(s.decided_at).toBeNull();
  });

  test("T3: решающий подтверждает → «подтверждена», время решения записано", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    await decide("head", id, "confirmed");
    const s = await state(id);
    expect(s.decision).toBe("confirmed");
    expect(s.decided_at).not.toBeNull();
  });

  test("T4: решающий отклоняет → «отклонена», время решения записано", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    await decide("head", id, "rejected");
    const s = await state(id);
    expect(s.decision).toBe("rejected");
    expect(s.decided_at).not.toBeNull();
  });

  test("T5 (запрещено): повторное решение — база отклоняет (код 55000), второй записи нет, первое решение цело", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    await decide("head", id, "confirmed");
    const first = await state(id);
    const before = await countTouches();

    // двойной клик: то же решение ещё раз
    await expect(decide("head", id, "confirmed")).rejects.toMatchObject({ code: "55000" });
    // вторая вкладка: противоположное решение
    await expect(decide("head", id, "rejected")).rejects.toMatchObject({
      code: "55000",
      message: expect.stringContaining("Уже решено"),
    });

    const after = await state(id);
    expect(after.decision).toBe("confirmed");
    expect(after.decided_at).toEqual(first.decided_at); // время не перезаписано
    expect(await countTouches()).toBe(before); // ничего не создано
  });

  test("T6 (запрещено): ждущую договорённость нельзя править — текст, шаг, дату, решающего", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });

    await expect(
      db.query("update public.touches set agreement = 'Другой текст' where id = $1", [id])
    ).rejects.toMatchObject({ message: expect.stringContaining("нельзя править") });
    await expect(
      db.query("update public.touches set decider_id = $2 where id = $1", [id, ids["Учредитель"]])
    ).rejects.toMatchObject({ message: expect.stringContaining("нельзя править") });
    await expect(
      db.query("update public.touches set next_step_date = current_date + 30 where id = $1", [id])
    ).rejects.toMatchObject({ message: expect.stringContaining("нельзя править") });

    expect((await state(id)).agreement).toBe("Согласовать техзадание");
    expect((await state(id)).decision).toBe("pending");
  });

  test("T7 (запрещено): решает не решающий — менеджер, другой участник, admin, аккаунт без участника → отказ 42501", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });

    for (const intruder of ["mgrA", "founder", "admin"] as const) {
      await expect(decide(intruder, id, "confirmed")).rejects.toMatchObject({
        code: "42501",
        message: expect.stringContaining("Вы не можете решить"),
      });
    }
    const s = await state(id);
    expect(s.decision).toBe("pending");
    expect(s.decided_at).toBeNull();
  });

  test("T8 (запрещено): подтверждённая договорённость больше не меняется и не удаляется", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    await decide("head", id, "confirmed");

    await expect(
      db.query("update public.touches set decision = 'rejected' where id = $1", [id])
    ).rejects.toMatchObject({ message: expect.stringContaining("Решение уже принято") });
    await expect(
      db.query("update public.touches set agreement = 'Другой текст' where id = $1", [id])
    ).rejects.toMatchObject({ message: expect.stringContaining("Решение уже принято") });
    await expect(db.query("delete from public.touches where id = $1", [id])).rejects.toMatchObject({
      message: expect.stringContaining("удалить нельзя"),
    });
    expect((await state(id)).decision).toBe("confirmed");
  });

  test("T9 (запрещено): отклонённая договорённость не возвращается в активные", async () => {
    const id = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
    await decide("head", id, "rejected");

    await expect(
      db.query("update public.touches set decision = 'pending', decided_at = null where id = $1", [id])
    ).rejects.toMatchObject({ message: expect.stringContaining("Решение уже принято") });
    await expect(decide("head", id, "confirmed")).rejects.toMatchObject({ code: "55000" });
    expect((await state(id)).decision).toBe("rejected");
  });
});

describe("правила «только один» и права", () => {
  test("решающий — не тот, кто говорил (проверка в базе)", async () => {
    await expect(
      record({ by: "mgrA", who: "Руководитель", decider: "Руководитель" })
    ).rejects.toMatchObject({ code: "23514", message: expect.stringContaining("touches_decider_not_speaker") });
  });

  test("решающий — не тот, кто записал (проверка в базе)", async () => {
    await expect(
      record({ by: "founder", who: "Менеджер Б", decider: "Учредитель" })
    ).rejects.toMatchObject({ code: "23514", message: expect.stringContaining("touches_decider_not_speaker") });
  });

  test("решающий — только учредитель или руководитель", async () => {
    await expect(
      record({ by: "founder", who: "Менеджер Б", decider: "Менеджер А" })
    ).rejects.toMatchObject({ message: expect.stringContaining("только учредитель или руководитель") });
  });

  test("решающий без аккаунта на сайте не назначается", async () => {
    await db.query("update public.team_members set user_id = null where name = 'Руководитель'");
    try {
      await expect(
        record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" })
      ).rejects.toMatchObject({ message: expect.stringContaining("нет аккаунта") });
    } finally {
      await db.query("update public.team_members set user_id = $1 where name = 'Руководитель'", [USERS.head]);
    }
  });

  test("записать может только аккаунт, связанный с участником (admin прав не добавляет)", async () => {
    await expect(
      asUser("admin", `select * from public.record_agreement($1, $2, 'текст', 'шаг', current_date, null)`, [
        "ТЕСТ-001",
        ids["Менеджер А"],
      ])
    ).rejects.toMatchObject({ code: "42501", message: expect.stringContaining("только участники команды") });
  });

  test("прямая запись в touches у вошедших закрыта: только через функции", async () => {
    await expect(
      asUser(
        "mgrA",
        `insert into public.touches (company_idk, who_id, agreement, next_step, next_step_date)
         values ('ТЕСТ-001', $1, 'мимо функции', 'шаг', current_date)`,
        [ids["Менеджер А"]]
      )
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      asUser("head", `update public.touches set decision = 'confirmed' where decision = 'pending'`)
    ).rejects.toMatchObject({ code: "42501" });
  });

  test("у касания либо есть решающий и решение, либо нет ни того ни другого", async () => {
    await expect(
      db.query(
        `insert into public.touches (company_idk, who_id, agreement, next_step, next_step_date, decision)
         values ('ТЕСТ-001', $1, 'текст', 'шаг', current_date, 'pending')`,
        [ids["Менеджер А"]]
      )
    ).rejects.toMatchObject({ code: "23514", message: expect.stringContaining("touches_decision_pair") });
  });

  test("время решения заполнено только при принятом решении", async () => {
    await expect(
      db.query(
        `insert into public.touches (company_idk, who_id, agreement, next_step, next_step_date, decider_id, decision, decided_at)
         values ('ТЕСТ-001', $1, 'текст', 'шаг', current_date, $2, 'pending', now())`,
        [ids["Менеджер А"], ids["Руководитель"]]
      )
    ).rejects.toMatchObject({ code: "23514", message: expect.stringContaining("touches_decided_at_matches") });
  });

  test("старые касания (с confirmed_by_id, без решающего) читаются и не ломаются", async () => {
    const r = await db.query<{ n: number }>(
      "select count(*)::int as n from public.touches where confirmed_by_id is not null and decision is null"
    );
    expect(r.rows[0].n).toBeGreaterThan(0);
  });
});

describe("таблица статусов с подсчётом записей", () => {
  test("в каждом статусе столько записей, сколько создано", async () => {
    const fresh = await createTestDb();
    const prev = db;
    db = fresh; // используем помощники на чистой базе
    try {
      const m = await db.query<{ id: string; name: string }>("select id, name from public.team_members");
      for (const row of m.rows) ids[row.name] = row.id;
      for (const [key, id] of Object.entries(USERS)) {
        await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${key}@example.com`]);
      }
      await db.query("update public.team_members set user_id = $1 where name = 'Учредитель'", [USERS.founder]);
      await db.query("update public.team_members set user_id = $1 where name = 'Руководитель'", [USERS.head]);
      await db.query("update public.team_members set user_id = $1 where name = 'Менеджер А'", [USERS.mgrA]);

      const seedTouches = await countTouches(); // старые касания: без решающего

      // 2 ждут, 1 подтверждена, 1 отклонена, 1 обычное
      await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
      await record({ by: "mgrA", who: "Менеджер Б", decider: "Учредитель" });
      const c = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
      const r = await record({ by: "mgrA", who: "Менеджер Б", decider: "Руководитель" });
      await record({ by: "mgrA", who: "Менеджер А", decider: null });
      await decide("head", c, "confirmed");
      await decide("head", r, "rejected");

      const table = await db.query<{ status: string; n: number }>(
        `select coalesce(decision::text, 'нет статуса (обычное касание)') as status, count(*)::int as n
           from public.touches group by decision order by decision nulls last`
      );
      console.table(table.rows);

      const byStatus = Object.fromEntries(table.rows.map((x) => [x.status, x.n]));
      expect(byStatus["pending"]).toBe(2);
      expect(byStatus["confirmed"]).toBe(1);
      expect(byStatus["rejected"]).toBe(1);
      expect(byStatus["нет статуса (обычное касание)"]).toBe(seedTouches + 1);
    } finally {
      await fresh.close();
      db = prev;
    }
  });
});
