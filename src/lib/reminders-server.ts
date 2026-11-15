import "server-only";

import { todayISO } from "@/lib/companies";
import { buildReminders, type ReminderCompany } from "@/lib/reminders";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { telegramSender } from "@/lib/telegram";

// Рассылка утренних напоминаний. Вызывается ТОЛЬКО после проверки прав (runReminders):
// из /api/cron/reminders (Vercel Cron) или кнопкой admin на главной.
// Данные читаются секретным ключом: у cron нет вошедшего пользователя.

export type SendReport = {
  today: string;
  overdue: number;
  sentTo: string[]; // кому из ответственных ушло напоминание
  skipped: { name: string; reason: string }[]; // кому не ушло и почему
  adminsNotified: number;
};

type CompanyRow = {
  name: string;
  responsible: { id: string; name: string; user_id: string | null } | null;
  touches: { touched_on: string; created_at: string; next_step: string; next_step_date: string }[];
};
type AppUserRow = { user_id: string; role: "user" | "admin"; telegram_chat_id: number | string | null };

export async function sendReminders(now: Date = new Date()): Promise<SendReport> {
  const admin = getSupabaseAdmin();
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!admin || !botToken) throw new Error("Не заданы SUPABASE_SECRET_KEY или TELEGRAM_BOT_TOKEN.");
  const send = telegramSender(botToken);

  const [{ data: companyRows, error: e1 }, { data: users, error: e2 }] = await Promise.all([
    admin.from("companies").select(`
      name,
      responsible:team_members!companies_responsible_id_fkey ( id, name, user_id ),
      touches ( touched_on, created_at, next_step, next_step_date )
    `),
    admin.from("app_users").select("user_id, role, telegram_chat_id"),
  ]);
  if (e1 || e2) throw new Error("Не удалось прочитать данные: " + (e1?.message ?? e2?.message));

  const rows = (companyRows ?? []) as unknown as CompanyRow[];
  const appUsers = (users ?? []) as AppUserRow[];
  const chatOf = new Map(appUsers.filter((u) => u.telegram_chat_id).map((u) => [u.user_id, Number(u.telegram_chat_id)]));
  const memberUser = new Map(rows.filter((r) => r.responsible).map((r) => [r.responsible!.id, r.responsible!.user_id]));

  const companies: ReminderCompany[] = rows
    .filter((r) => r.responsible)
    .map((r) => {
      const last = [...r.touches].sort(
        (a, b) => b.touched_on.localeCompare(a.touched_on) || b.created_at.localeCompare(a.created_at)
      )[0];
      return {
        name: r.name,
        responsible: { id: r.responsible!.id, name: r.responsible!.name },
        lastTouch: last ? { next_step: last.next_step, next_step_date: last.next_step_date } : null,
      };
    });

  const today = todayISO(now); // по Алматы
  const reminders = buildReminders(companies, today);
  const report: SendReport = { today, overdue: reminders.summary.total, sentTo: [], skipped: [], adminsNotified: 0 };

  // 1. Каждому ответственному — его просроченные шаги
  for (const r of reminders.perResponsible) {
    const userId = memberUser.get(r.responsibleId);
    const chatId = userId ? chatOf.get(userId) : undefined;
    if (!userId) {
      report.skipped.push({ name: r.responsibleName, reason: "участник не связан с аккаунтом" });
      continue;
    }
    if (!chatId) {
      report.skipped.push({ name: r.responsibleName, reason: "у аккаунта не привязан Telegram" });
      continue;
    }
    try {
      await send(chatId, r.text);
      report.sentTo.push(r.responsibleName);
    } catch {
      report.skipped.push({ name: r.responsibleName, reason: "Telegram не принял сообщение" });
    }
  }

  // 2. Всем admin с привязанным Telegram — сводка (только если есть просрочки)
  if (reminders.summary.total > 0) {
    for (const u of appUsers) {
      const chatId = chatOf.get(u.user_id);
      if (u.role !== "admin" || !chatId) continue;
      try {
        await send(chatId, reminders.summary.text);
        report.adminsNotified += 1;
      } catch {
        // одна неудача не останавливает остальных
      }
    }
  }

  return report;
}

/** Отчёт простыми словами — для кнопки на главной. */
export function describeReport(r: SendReport): string {
  if (r.overdue === 0) return "Просроченных шагов нет — сообщения не отправлялись.";
  const parts = [`Просрочено шагов: ${r.overdue}.`];
  parts.push(r.sentTo.length ? `Напоминания отправлены: ${r.sentTo.join(", ")}.` : "Напоминания никому не отправлены.");
  if (r.skipped.length) parts.push("Не отправлено: " + r.skipped.map((s) => `${s.name} — ${s.reason}`).join("; ") + ".");
  parts.push(`Сводка отправлена администраторам: ${r.adminsNotified}.`);
  return parts.join(" ");
}
