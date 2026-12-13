// Честный адрес здоровья (урок 7 недели 8).
// OK — только если приложение работает И база отвечает. Ping базы передаётся снаружи,
// чтобы ту же логику можно было проверить тестом с «упавшей» базой.
// Адрес публичный, поэтому наружу — только «живо / не живо». Причина сбоя — в логах сервера.

export type HealthBody = { status: "ok" | "error"; db: "ok" | "down" };

export const DB_TIMEOUT_MS = 3000;

export async function checkHealth(
  pingDb: () => Promise<void>,
): Promise<{ httpStatus: 200 | 503; body: HealthBody; reason?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`база не ответила за ${DB_TIMEOUT_MS} мс`)), DB_TIMEOUT_MS);
  });
  try {
    await Promise.race([pingDb(), timeout]);
    return { httpStatus: 200, body: { status: "ok", db: "ok" } };
  } catch (e) {
    return { httpStatus: 503, body: { status: "error", db: "down" }, reason: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(timer);
  }
}
