// Честный адрес здоровья (урок 7 недели 8).
// OK — только если приложение работает И база отвечает. Ping базы передаётся снаружи,
// чтобы ту же логику можно было проверить тестом с «упавшей» базой.

export type HealthReport = {
  status: "ok" | "error";
  app: "ok";
  db: "ok" | "down";
  db_ms: number | null;
  error?: string;
  checked_at: string;
};

export const DB_TIMEOUT_MS = 3000;

export async function checkHealth(
  pingDb: () => Promise<void>,
  now: () => number = Date.now,
): Promise<{ httpStatus: 200 | 503; body: HealthReport }> {
  const started = now();
  try {
    await Promise.race([
      pingDb(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`база не ответила за ${DB_TIMEOUT_MS} мс`)), DB_TIMEOUT_MS)),
    ]);
    return {
      httpStatus: 200,
      body: { status: "ok", app: "ok", db: "ok", db_ms: now() - started, checked_at: new Date().toISOString() },
    };
  } catch (e) {
    return {
      httpStatus: 503,
      body: {
        status: "error",
        app: "ok",
        db: "down",
        db_ms: null,
        error: e instanceof Error ? e.message : "база недоступна",
        checked_at: new Date().toISOString(),
      },
    };
  }
}
