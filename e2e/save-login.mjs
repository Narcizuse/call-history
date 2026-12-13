// Один раз: открывает браузер, вы входите в Pulse руками (Google / почта / телефон),
// затем нажимаете Enter в терминале — сессия сохраняется в e2e/.auth/user.json.
// Этот файл — как ключ от вашего аккаунта: он в .gitignore, никому не отправляйте.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import readline from "node:readline/promises";

const base = process.env.E2E_BASE_URL ?? "http://localhost:3000";
mkdirSync("e2e/.auth", { recursive: true });
const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();
await page.goto(`${base}/login`);
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl.question(`Войдите в Pulse в открывшемся окне (${base}), дождитесь списка компаний и нажмите Enter… `);
rl.close();
await context.storageState({ path: "e2e/.auth/user.json" });
console.log("Сессия сохранена: e2e/.auth/user.json");
await browser.close();
