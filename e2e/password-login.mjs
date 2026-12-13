// Вход для сквозных и нагрузочного тестов без рук: тестовый пользователь с паролем.
// Переменные (НЕ в git, задаются в окружении): E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD,
// NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (публичный ключ, не секретный).
// Сессию пишет в e2e/.auth/user.json в том же формате cookie, что и сайт (@supabase/ssr).
import { createServerClient } from "@supabase/ssr";
import { mkdirSync, writeFileSync } from "node:fs";

const { E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } = process.env;
for (const [k, v] of Object.entries({ E2E_BASE_URL, E2E_EMAIL, E2E_PASSWORD, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key }))
  if (!v) throw new Error(`Не задана переменная ${k}`);

const jar = new Map();
const supabase = createServerClient(url, key, {
  cookies: {
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)),
  },
});
const { error } = await supabase.auth.signInWithPassword({ email: E2E_EMAIL, password: E2E_PASSWORD });
if (error) throw new Error(`Вход не удался: ${error.message}`);

const domain = new URL(E2E_BASE_URL).hostname;
const cookies = [...jar].map(([name, value]) => ({
  name, value, domain, path: "/", expires: Math.floor(Date.now() / 1000) + 3600,
  httpOnly: false, secure: domain !== "localhost", sameSite: "Lax",
}));
mkdirSync("e2e/.auth", { recursive: true });
writeFileSync("e2e/.auth/user.json", JSON.stringify({ cookies, origins: [] }, null, 2));
console.log(`Сессия тестового пользователя сохранена (${cookies.length} cookie) для ${domain}`);
