import { connection } from "next/server";

import { runReminders } from "@/lib/reminders";
import { sendReminders } from "@/lib/reminders-server";

// Утренние напоминания. Vercel Cron (vercel.json) вызывает этот адрес каждый день в 09:00 по Алматы
// и сам добавляет заголовок «Authorization: Bearer <CRON_SECRET>». Без верного секрета — отказ 401.
export async function GET(request: Request) {
  await connection(); // только в момент запроса: Next не должен готовить этот маршрут заранее при сборке
  try {
    const res = await runReminders(
      { kind: "cron", authorization: request.headers.get("authorization") },
      { cronSecret: process.env.CRON_SECRET, send: () => sendReminders() }
    );
    if (!res.ok) return Response.json({ error: res.message }, { status: res.status });
    return Response.json(res.result);
  } catch (e) {
    console.error("cron reminders:", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "Рассылка не удалась" }, { status: 500 });
  }
}
