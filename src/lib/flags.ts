// Неделя 10: фича-флаги. Новая функция включена в превью Vercel и выключена в продакшне.
// Включить в продакшне можно только явно: FLAG_LOGIN_TIPS=1 в настройках Vercel (Production).

type Env = Record<string, string | undefined>;

export function isLoginTipsEnabled(env: Env = process.env): boolean {
  if (env.FLAG_LOGIN_TIPS === "1") return true;
  if (env.FLAG_LOGIN_TIPS === "0") return false;
  return env.VERCEL_ENV === "preview" || env.VERCEL_ENV === "development" || !env.VERCEL_ENV;
}
