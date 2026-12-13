import { expect, test, type Page } from "@playwright/test";

// Неделя 8. Основной сценарий Pulse — «записать договорённость» — тем же путём, что прокликал Claude in Chrome:
// главная → компания → «Записать договорённость» → заполнить → «Сохранить» → ПЕРЕЗАГРУЗИТЬ → запись на месте.
//
// Как сломать нарочно (задание 29): E2E_SABOTAGE=1 — тест сам обрывает запрос на сохранение
// (как будто эндпоинт пропал). Тест 1 должен стать красным; без флага — снова зелёный.

const COMPANY = process.env.E2E_COMPANY_IDK; // № ИДК тестовой компании; если не задан — первая в списке

async function openCompany(page: Page) {
  if (COMPANY) {
    await page.goto(`/companies/${encodeURIComponent(COMPANY)}`);
  } else {
    await page.goto("/");
    await page.locator('a[href^="/companies/"]:not([href$="/new"])').first().click();
  }
  await expect(page.getByRole("link", { name: "Записать договорённость" })).toBeVisible();
}

/** Обрывает запросы серверных действий (POST с заголовком Next-Action) — «сохранение не дошло до сервера». */
async function breakSaving(page: Page) {
  await page.route("**/*", (route) => {
    const r = route.request();
    if (r.method() === "POST" && r.headers()["next-action"]) return route.abort("failed");
    return route.continue();
  });
}

async function fillAgreement(page: Page, text: string) {
  await page.getByRole("link", { name: "Записать договорённость" }).click();
  await page.getByLabel("О чём договорились").fill(text);
  await page.getByLabel("Следующий шаг").fill("Отправить КП (e2e)");
  const d = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  await page.getByLabel("Дата следующего шага").fill(d);
  await page.getByLabel("Кто подтверждает").selectOption(""); // без подтверждения — тест не ждёт решающего
}

test("1. договорённость сохраняется и остаётся после перезагрузки", async ({ page }) => {
  if (process.env.E2E_SABOTAGE === "1") await breakSaving(page); // нарочно ломаем сохранение

  const text = `e2e ${new Date().toISOString()} — договорились о встрече`;
  await openCompany(page);
  await fillAgreement(page, text);

  const save = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await page.getByRole("button", { name: "Сохранить" }).click();
  const res = await save; // упадёт, если запрос на сохранение не прошёл
  expect(res.status(), "запрос на сохранение должен пройти").toBeLessThan(400);

  await expect(page).toHaveURL(/saved=1/);
  await page.reload(); // главное: перезагрузка доказывает, что значение дошло до базы
  await expect(page.getByText(text)).toBeVisible();
});

test("2. если сохранение упало — пользователь видит ошибку, а введённое не теряется", async ({ page }) => {
  const text = `e2e-сбой ${new Date().toISOString()}`;
  await openCompany(page);
  await fillAgreement(page, text);
  await breakSaving(page); // сеть «пропала» прямо перед нажатием

  await page.getByRole("button", { name: "Сохранить" }).click();
  // именно алерт формы: у Next есть ещё свой невидимый role=alert (объявления переходов)
  await expect(page.locator("form [role=alert]")).toContainText("Не удалось сохранить");
  await expect(page.getByLabel("О чём договорились")).toHaveValue(text);
});
