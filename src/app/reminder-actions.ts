"use server";

import { getViewer } from "@/lib/auth";
import { runReminders } from "@/lib/reminders";
import { describeReport, sendReminders } from "@/lib/reminders-server";

export type RemindersState = { message?: string; error?: string };

/** Кнопка «Отправить напоминания сейчас». Роль проверяется здесь, на сервере. */
export async function sendRemindersNow(): Promise<RemindersState> {
  const { viewer } = await getViewer();
  try {
    const res = await runReminders(
      { kind: "manual", role: viewer?.role ?? null },
      { cronSecret: process.env.CRON_SECRET, send: () => sendReminders() }
    );
    if (!res.ok) return { error: res.message };
    return { message: describeReport(res.result) };
  } catch (e) {
    return { error: "Не удалось отправить: " + (e instanceof Error ? e.message : "неизвестная ошибка") };
  }
}
