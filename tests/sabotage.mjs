// Демонстрация: каждое правило «только один раз» действительно держит база.
// Берём копию миграций, намеренно ломаем одно правило и запускаем тесты: они должны упасть.
// Потом те же тесты на настоящих миграциях: они проходят.
//
//   node tests/sabotage.mjs once      — сломать «решение только одно»
//   node tests/sabotage.mjs who       — сломать «решает только решающий»
//   node tests/sabotage.mjs frozen    — сломать «ждущее и решённое не меняется»
//   node tests/sabotage.mjs ok        — настоящие миграции (всё зелёное)

import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
  ok: { title: "НАСТОЯЩИЕ МИГРАЦИИ (ничего не сломано)", edit: (sql) => sql },
};

const name = process.argv[2];
const variant = BREAKS[name];
if (!variant) {
  console.error("Укажите: once | who | frozen | ok");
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
});
const out = (run.stdout ?? "") + (run.stderr ?? "");
const failed = [...out.matchAll(/FAIL\s+tests\/agreements\.test\.ts\s+>\s+(.+)/g)].map((m) => m[1].trim());
const unique = [...new Set(failed)];
console.log(out.split("\n").filter((l) => /Tests\s|Test Files/.test(l)).join("\n"));
if (unique.length) {
  console.log("\nУПАЛИ ПРОВЕРКИ:");
  for (const t of unique) console.log("  ✗ " + t);
} else {
  console.log("\nВсе проверки прошли.");
}
process.exit(0);
