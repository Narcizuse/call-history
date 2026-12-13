import { connection } from "next/server";

import { checkHealth } from "@/lib/health";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

// GET /api/health — первое, что открываем, когда пишут «сайт лежит».
// 200 {status:"ok"} — приложение работает и база ответила; 503 {status:"error", db:"down"} — нет.
// Наружу не отдаём ни данных, ни ключей: только «живо / не живо» и время ответа базы.
export async function GET() {
  await connection(); // не готовить маршрут при сборке: проверка нужна в момент запроса

  const { httpStatus, body } = await checkHealth(async () => {
    const admin = getSupabaseAdmin();
    if (!admin) throw new Error("база не подключена (нет переменных окружения)");
    const { error } = await admin.from("plan_periods").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw new Error(`база: ${error.message}`);
  });

  return Response.json(body, { status: httpStatus, headers: { "Cache-Control": "no-store" } });
}
