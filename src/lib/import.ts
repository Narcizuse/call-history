// Импорт данных о компании. Правило (CLAUDE.md): импорт заполняет только пустые поля,
// заполненные не трогает. Функция чистая: не ходит в базу и не меняет входные объекты.

import type { Company } from "@/lib/companies";

/** Поле считается пустым, если его нет, оно null или состоит только из пробелов. */
export function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
}

/**
 * Объединяет существующую компанию с данными импорта.
 * - заполненное поле в `existing` остаётся как есть, даже если в `incoming` другое значение;
 * - пустое поле в `existing` заполняется из `incoming`, если там есть значение;
 * - № ИДК — ключ компании, он всегда берётся из `existing`.
 */
export function mergeCompany(existing: Company, incoming: Partial<Company>): Company {
  const merged: Company = { ...existing };

  for (const key of Object.keys(incoming) as (keyof Company)[]) {
    if (key === "idk") continue;
    const value = incoming[key];
    if (isEmpty(existing[key]) && !isEmpty(value)) {
      (merged as Record<keyof Company, unknown>)[key] = typeof value === "string" ? value.trim() : value;
    }
  }

  return merged;
}
