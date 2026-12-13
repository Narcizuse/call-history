# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: agreement.spec.ts >> 1. договорённость сохраняется и остаётся после перезагрузки
- Location: e2e/agreement.spec.ts:39:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForResponse: Test timeout of 60000ms exceeded.
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - banner [ref=e2]:
    - generic [ref=e3]:
      - link "RG Energy Pulse — на главную" [ref=e4] [cursor=pointer]:
        - /url: /
        - img "RG Energy" [ref=e5]
        - generic [ref=e6]: Pulse
      - link "Ждут моего решения" [ref=e10] [cursor=pointer]:
        - /url: /decisions
      - link "rahimzhanov.art+e2e@gmail.com пользователь" [ref=e12] [cursor=pointer]:
        - /url: /account
        - generic [aria-hidden] [ref=e13]: RA
        - generic [ref=e14]: rahimzhanov.art+e2e@gmail.com
        - generic [ref=e15]: пользователь
      - button "Выйти" [ref=e17]
  - main [ref=e23]:
    - link "К компании" [ref=e24] [cursor=pointer]:
      - /url: /companies/%D0%A2%D0%95%D0%A1%D0%A2-005
    - heading "Записать договорённость" [level=1] [ref=e27]
    - paragraph [ref=e28]: "АО «Мебельная фабрика Арна». Записать можно только один раз: повторно отправить то же нельзя."
    - generic [ref=e29]:
      - alert [ref=e30]: "Не удалось сохранить: нет связи с сервером. Данные не записаны — проверьте интернет и нажмите «Сохранить» ещё раз."
      - generic [ref=e33]:
        - generic [ref=e34]: Говорил
        - combobox "Говорил" [ref=e35]:
          - option "Менеджер А"
          - option "Менеджер Б"
          - option "Руководитель"
          - option "Тестировщик (e2e) (это вы)" [selected]
          - option "Учредитель"
        - paragraph [ref=e36]: "Записал: Тестировщик (e2e). Это ставится само, по вашему аккаунту."
      - generic [ref=e37]:
        - generic [ref=e38]: О чём договорились
        - textbox "О чём договорились" [ref=e39]: e2e 2026-12-13T14:17:35.887Z — договорились о встрече
      - generic [ref=e40]:
        - generic [ref=e41]: Следующий шаг
        - textbox "Следующий шаг" [ref=e42]: Отправить КП (e2e)
      - generic [ref=e43]:
        - generic [ref=e44]: Дата следующего шага
        - textbox "Дата следующего шага" [ref=e45]: 2026-12-16
      - generic [ref=e46]:
        - generic [ref=e47]: Кто подтверждает
        - combobox "Кто подтверждает" [ref=e48]:
          - option "Подтверждение не требуется" [selected]
          - option "Руководитель"
        - paragraph [ref=e49]: Назначить можно только учредителя или руководителя, у которого есть аккаунт на сайте.
      - generic [ref=e50]:
        - link "Отмена" [ref=e51] [cursor=pointer]:
          - /url: /companies/%D0%A2%D0%95%D0%A1%D0%A2-005
        - button "Сохранить" [ref=e52]
  - alert [ref=e53]: Pulse — история компании перед звонком
```

# Test source

```ts
  1  | import { expect, test, type Page } from "@playwright/test";
  2  | 
  3  | // Неделя 8. Основной сценарий Pulse — «записать договорённость» — тем же путём, что прокликал Claude in Chrome:
  4  | // главная → компания → «Записать договорённость» → заполнить → «Сохранить» → ПЕРЕЗАГРУЗИТЬ → запись на месте.
  5  | //
  6  | // Как сломать нарочно (задание 29): E2E_SABOTAGE=1 — тест сам обрывает запрос на сохранение
  7  | // (как будто эндпоинт пропал). Тест 1 должен стать красным; без флага — снова зелёный.
  8  | 
  9  | const COMPANY = process.env.E2E_COMPANY_IDK; // № ИДК тестовой компании; если не задан — первая в списке
  10 | 
  11 | async function openCompany(page: Page) {
  12 |   if (COMPANY) {
  13 |     await page.goto(`/companies/${encodeURIComponent(COMPANY)}`);
  14 |   } else {
  15 |     await page.goto("/");
  16 |     await page.locator('a[href^="/companies/"]:not([href$="/new"])').first().click();
  17 |   }
  18 |   await expect(page.getByRole("link", { name: "Записать договорённость" })).toBeVisible();
  19 | }
  20 | 
  21 | /** Обрывает запросы серверных действий (POST с заголовком Next-Action) — «сохранение не дошло до сервера». */
  22 | async function breakSaving(page: Page) {
  23 |   await page.route("**/*", (route) => {
  24 |     const r = route.request();
  25 |     if (r.method() === "POST" && r.headers()["next-action"]) return route.abort("failed");
  26 |     return route.continue();
  27 |   });
  28 | }
  29 | 
  30 | async function fillAgreement(page: Page, text: string) {
  31 |   await page.getByRole("link", { name: "Записать договорённость" }).click();
  32 |   await page.getByLabel("О чём договорились").fill(text);
  33 |   await page.getByLabel("Следующий шаг").fill("Отправить КП (e2e)");
  34 |   const d = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  35 |   await page.getByLabel("Дата следующего шага").fill(d);
  36 |   await page.getByLabel("Кто подтверждает").selectOption(""); // без подтверждения — тест не ждёт решающего
  37 | }
  38 | 
  39 | test("1. договорённость сохраняется и остаётся после перезагрузки", async ({ page }) => {
  40 |   if (process.env.E2E_SABOTAGE === "1") await breakSaving(page); // нарочно ломаем сохранение
  41 | 
  42 |   const text = `e2e ${new Date().toISOString()} — договорились о встрече`;
  43 |   await openCompany(page);
  44 |   await fillAgreement(page, text);
  45 | 
> 46 |   const save = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
     |                     ^ Error: page.waitForResponse: Test timeout of 60000ms exceeded.
  47 |   await page.getByRole("button", { name: "Сохранить" }).click();
  48 |   const res = await save; // упадёт, если запрос на сохранение не прошёл
  49 |   expect(res.status(), "запрос на сохранение должен пройти").toBeLessThan(400);
  50 | 
  51 |   await expect(page).toHaveURL(/saved=1/);
  52 |   await page.reload(); // главное: перезагрузка доказывает, что значение дошло до базы
  53 |   await expect(page.getByText(text)).toBeVisible();
  54 | });
  55 | 
  56 | test("2. если сохранение упало — пользователь видит ошибку, а введённое не теряется", async ({ page }) => {
  57 |   const text = `e2e-сбой ${new Date().toISOString()}`;
  58 |   await openCompany(page);
  59 |   await fillAgreement(page, text);
  60 |   await breakSaving(page); // сеть «пропала» прямо перед нажатием
  61 | 
  62 |   await page.getByRole("button", { name: "Сохранить" }).click();
  63 |   // именно алерт формы: у Next есть ещё свой невидимый role=alert (объявления переходов)
  64 |   await expect(page.locator("form [role=alert]")).toContainText("Не удалось сохранить");
  65 |   await expect(page.getByLabel("О чём договорились")).toHaveValue(text);
  66 | });
  67 | 
```