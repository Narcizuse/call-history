// Утренние напоминания о просроченных шагах: ЧИСТЫЕ функции (без базы и без сети).
// Что написать — buildReminders; кому можно запускать рассылку — authorizeReminderRun.

import { createHash, timingSafeEqual } from "node:crypto";

import { daysBetween } from "@/lib/companies";

/** Компания для напоминаний: кто ответственный и какой следующий шаг в последнем касании. */
export type ReminderCompany = {
  name: string;
  responsible: { id: string; name: string };
  lastTouch: { next_step: string; next_step_date: string } | null; // ГГГГ-ММ-ДД
};

export type OverdueItem = { company: string; step: string; dueDate: string; daysOverdue: number };

export type ResponsibleReminder = {
  responsibleId: string;
  responsibleName: string;
  items: OverdueItem[];
  text: string;
};

export type Reminders = {
  today: string;
  perResponsible: ResponsibleReminder[];
  summary: { total: number; byResponsible: { name: string; count: number }[]; text: string };
};

export function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

const days = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

/** «ТОО …: следующий шаг просрочен на N дней — <шаг>» */
export function reminderLine(item: OverdueItem) {
  return `${item.company}: следующий шаг просрочен на ${days(item.daysOverdue)} — ${item.step}`;
}

/**
 * Собирает напоминания на `today` (ГГГГ-ММ-ДД по Алматы).
 * Просрочен = дата следующего шага из последнего касания строго раньше сегодняшней.
 * Сегодняшний шаг и компании без касаний — не просрочены.
 */
export function buildReminders(companies: ReminderCompany[], today: string): Reminders {
  const byResponsible = new Map<string, { name: string; items: OverdueItem[] }>();

  for (const c of companies) {
    const due = c.lastTouch?.next_step_date;
    if (!due || due >= today) continue;
    const item: OverdueItem = {
      company: c.name,
      step: c.lastTouch!.next_step,
      dueDate: due,
      daysOverdue: daysBetween(due, today),
    };
    const group = byResponsible.get(c.responsible.id) ?? { name: c.responsible.name, items: [] };
    group.items.push(item);
    byResponsible.set(c.responsible.id, group);
  }

  const perResponsible: ResponsibleReminder[] = [...byResponsible.entries()]
    .map(([id, g]) => {
      const items = g.items.sort((a, b) => b.daysOverdue - a.daysOverdue || a.company.localeCompare(b.company, "ru"));
      const header = `Доброе утро! Просроченные шаги (${items.length}):`;
      return {
        responsibleId: id,
        responsibleName: g.name,
        items,
        text: [header, ...items.map((i) => "• " + reminderLine(i))].join("\n"),
      };
    })
    .sort((a, b) => b.items.length - a.items.length || a.responsibleName.localeCompare(b.responsibleName, "ru"));

  const total = perResponsible.reduce((s, r) => s + r.items.length, 0);
  const summaryRows = perResponsible.map((r) => ({ name: r.responsibleName, count: r.items.length }));
  const summaryText =
    total === 0
      ? `Сводка на ${today}: просроченных шагов нет.`
      : [
          `Сводка на ${today}: просрочено ${total} ${plural(total, "шаг", "шага", "шагов")}.`,
          ...summaryRows.map((r) => `• ${r.name} — ${r.count}`),
        ].join("\n");

  return { today, perResponsible, summary: { total, byResponsible: summaryRows, text: summaryText } };
}

// ---------------------------------------------------------------------
// Кто может запустить рассылку
// ---------------------------------------------------------------------

/** Кто запускает: Vercel Cron (заголовок Authorization) или человек с сайта (его роль с сервера). */
export type ReminderTrigger =
  | { kind: "cron"; authorization: string | null }
  | { kind: "manual"; role: "user" | "admin" | null };

export type RunDecision = { ok: true } | { ok: false; status: 401 | 403; message: string };

function sameSecret(a: string, b: string) {
  // Сравниваем хэши — одинаковая длина, без утечки по времени
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export function authorizeReminderRun(trigger: ReminderTrigger, cronSecret: string | undefined): RunDecision {
  if (trigger.kind === "cron") {
    if (!cronSecret) return { ok: false, status: 401, message: "CRON_SECRET не задан на сервере." };
    if (!trigger.authorization || !sameSecret(trigger.authorization, `Bearer ${cronSecret}`))
      return { ok: false, status: 401, message: "Неверный секрет." };
    return { ok: true };
  }
  if (trigger.role === null) return { ok: false, status: 401, message: "Войдите, чтобы отправить напоминания." };
  if (trigger.role !== "admin")
    return { ok: false, status: 403, message: "Отправлять напоминания может только администратор." };
  return { ok: true };
}

/** Сначала проверка прав, и только потом — отправка. Без прав `send` не вызывается вовсе. */
export async function runReminders<T>(
  trigger: ReminderTrigger,
  deps: { cronSecret: string | undefined; send: () => Promise<T> }
): Promise<({ ok: true; result: T }) | Exclude<RunDecision, { ok: true }>> {
  const decision = authorizeReminderRun(trigger, deps.cronSecret);
  if (!decision.ok) return decision;
  return { ok: true, result: await deps.send() };
}
