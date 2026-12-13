import { connection } from "next/server";

import { checkHealth } from "@/lib/health";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

// GET /api/health — первое, что открываем, когда пишут «сайт лежит».
// 200 {status:"ok"} — приложение работает и база ответила; 503 {status:"error", db:"down"} — нет.
// Наружу не отдаём ни данных, ни текста ошибок: только «живо / не живо».
export async function GET() {
  await connection(); // не готовить маршрут при сборке: проверка нужна в момент запроса

  const { httpStatus, body, reason } = await checkHealth(async () => {
    const admin = getSupabaseAdmin();
    if (!admin) throw new Error("база не подключена (нет переменных окружения)");
    const { error } = await admin.from("plan_periods").select("id").limit(1);
    if (error) throw new Error(`база: ${error.message}`);
  });

  if (reason) console.error(`[health] база недоступна: ${reason}`); // подробности только в логах Vercel
  return Response.json(body, { status: httpStatus, headers: { "Cache-Control": "no-store" } });
}
