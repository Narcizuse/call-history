import { defineConfig } from "@playwright/test";

// Сквозные (end-to-end) тесты: настоящий браузер ходит по сайту как пользователь.
// Адрес — E2E_BASE_URL (превью Vercel или http://localhost:3000). Живой сайт для тестов не используем.
// Вход: один раз сохраняем сессию командой `npm run e2e:login` (файл e2e/.auth/user.json, в git не попадает).
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    storageState: "e2e/.auth/user.json",
    screenshot: "on",
    trace: "retain-on-failure",
    extraHTTPHeaders: process.env.VERCEL_BYPASS ? { "x-vercel-protection-bypass": process.env.VERCEL_BYPASS, "x-vercel-set-bypass-cookie": "true" } : undefined,
    launchOptions: process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : undefined,
  },
});
