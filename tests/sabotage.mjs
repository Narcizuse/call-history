// Демонстрация: каждое правило «только один раз» действительно держит база.
// Берём копию миграций, намеренно ломаем одно правило и запускаем тесты: они должны упасть.
// Потом те же тесты на настоящих миграциях: они проходят.
//
//   node tests/sabotage.mjs once      — сломать «решение только одно»
//   node tests/sabotage.mjs who       — сломать «решает только решающий»
//   node tests/sabotage.mjs frozen    — сломать «ждущее и решённое не меняется»
//   node tests/sabotage.mjs record    — сломать «записать с подтверждающим → pending» (T1)
//   node tests/sabotage.mjs plain     — сломать «записать без подтверждающего» (T2)
//   node tests/sabotage.mjs confirm   — сломать «подтвердить → confirmed» (T3)
//   node tests/sabotage.mjs reject    — сломать «отклонить → rejected» (T4)
//   node tests/sabotage.mjs ok        — настоящие миграции (всё зелёное)

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const FILE = "20261129100000_agreement_decisions.sql";
const SRC = join(process.cwd(), "supabase", "migrations");

const BREAKS = {
  once: {
    title: "СЛОМАНО: функция решает и повторно (нет условия decision = 'pending'), триггер-запрет отключён",
    edit: (sql) =>
      sql
        .replace("where id = p_touch_id and decision = 'pending' and decider_id = me", "where id = p_touch_id and decider_id = me")
        .replace(/create trigger touches_guard_agreement\n[\s\S]*?;\n/, ""),
  },
  who: {
    title: "СЛОМАНО: функция решения не проверяет, что решает именно решающий",
    edit: (sql) =>
      sql
        .replace("where id = p_touch_id and decision = 'pending' and decider_id = me", "where id = p_touch_id and decision = 'pending'"),
  },
  frozen: {
    title: "СЛОМАНО: триггер, запрещающий менять ждущие и решённые договорённости, отключён",
    edit: (sql) => sql.replace(/create trigger touches_guard_agreement\n[\s\S]*?;\n/, ""),
  },
  record: {
    title: "СЛОМАНО: запись с подтверждающим не ставит статус pending (T1)",
    edit: (sql) => sql.replace("case when p_decider_id is null then null else 'pending'::public.decision_status end", "null::public.decision_status"),
  },
  plain: {
    title: "СЛОМАНО: запись без подтверждающего тоже ставит статус pending (T2)",
    edit: (sql) => sql.replace("case when p_decider_id is null then null else 'pending'::public.decision_status end", "'pending'::public.decision_status"),
  },
  confirm: {
    title: "СЛОМАНО: любое решение записывается как «отклонена» (подтвердить не работает, T3)",
    edit: (sql) => sql.replace("set decision = p_decision, decided_at = now()", "set decision = 'rejected', decided_at = now()"),
  },
  reject: {
    title: "СЛОМАНО: любое решение записывается как «подтверждена» (отклонить не работает, T4)",
    edit: (sql) => sql.replace("set decision = p_decision, decided_at = now()", "set decision = 'confirmed', decided_at = now()"),
  },
  ok: { title: "НАСТОЯЩИЕ МИГРАЦИИ (ничего не сломано)", edit: (sql) => sql },
};

const name = process.argv[2];
const variant = BREAKS[name];
if (!variant) {
  console.error("Укажите: once | who | frozen | record | plain | confirm | reject | ok");
  process.exit(2);
}

const dir = mkdtempSync(join(tmpdir(), "migrations-"));
cpSync(SRC, dir, { recursive: true });
const sql = readFileSync(join(dir, FILE), "utf8");
const edited = variant.edit(sql);
if (name !== "ok" && edited === sql) {
  console.error("Не удалось сломать правило: изменение не применилось. Проверьте tests/sabotage.mjs");
  process.exit(2);
}
writeFileSync(join(dir, FILE), edited);

console.log(`\n=== ${variant.title} ===\n`);
const run = spawnSync("npx", ["vitest", "run", "tests/agreements.test.ts", "--reporter=dot"], {
  env: { ...process.env, MIGRATIONS_DIR: dir },
  encoding: "utf8",
  timeout: 5 * 60 * 1000, // зависший прогон не держит скрипт вечно
});
rmSync(dir, { recursive: true, force: true }); // временная копия миграций больше не нужна

const out = (run.stdout ?? "") + (run.stderr ?? "");
const failed = [...out.matchAll(/FAIL\s+tests\/agreements\.test\.ts\s+>\s+(.+)/g)].map((m) => m[1].trim());
const unique = [...new Set(failed)];

if (run.error) {
  console.error(`ОШИБКА: vitest не удалось запустить или он не уложился в 5 минут (${run.error.message}).`);
  process.exit(1);
}
// Решение «зелёное / красное» берём из НАСТОЯЩЕГО кода выхода vitest, а не из разбора текста:
// если миграции ломают сам набор тестов (createTestDb падает), отдельных «FAIL … > тест» нет вовсе.
const vitestPassed = run.status === 0;

console.log(out.split("\n").filter((l) => /Tests\s|Test Files/.test(l)).join("\n"));
if (unique.length) {
  console.log("\nУПАЛИ ПРОВЕРКИ:");
  for (const t of unique) console.log("  ✗ " + t);
} else if (!vitestPassed) {
  console.log("\nНАБОР ТЕСТОВ УПАЛ ЦЕЛИКОМ (ошибка до запуска проверок — например, миграции не применились):");
  console.log(out.slice(-1500));
} else {
  console.log("\nВсе проверки прошли.");
}

// Код выхода — чтобы скрипт можно было запускать в CI:
//   ok      → 0, если vitest зелёный; 1, если упал хоть один тест или весь набор.
//   поломка → 0, если отдельные проверки поймали поломку;
//             1, если всё зелёное (поломку никто не заметил) или набор упал целиком (непонятно, что именно поймано).
//   2       → неизвестный вариант или правка не применилась к миграции (см. выше).
if (name === "ok") {
  process.exit(vitestPassed ? 0 : 1);
}
if (vitestPassed) {
  console.error("\nПОЛОМКА НЕ ПОЙМАНА: правило сломано, а все проверки зелёные.");
  process.exit(1);
}
if (!unique.length) {
  console.error("\nНабор тестов упал целиком — это не доказывает, что поймано именно сломанное правило.");
  process.exit(1);
}
process.exit(0);
