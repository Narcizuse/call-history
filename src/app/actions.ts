"use server";

// Серверные действия: добавить, изменить и удалить компанию.
// Всё, что приходит из формы, проверяется здесь, на сервере, — браузеру не доверяем.
// В КАЖДОМ действии сначала проверяем, кто вошёл и какая у него роль (getViewer).
// Вторая линия защиты — правила RLS в базе.

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  COMPANY_FIELDS,
  companySchema,
  type CompanyInput,
  type DeleteState,
  type FormState,
} from "@/lib/company-schema";
import { getViewer } from "@/lib/auth";
import { CONNECTION_ERROR_MESSAGE, NOT_CONFIGURED_MESSAGE } from "@/lib/supabase";

const SIGNED_OUT_MESSAGE = "Вы не вошли или сессия закончилась. Войдите заново.";
const ADMIN_ONLY_MESSAGE = "Удалять компании может только администратор.";

type DbError = { code?: string; message: string; details?: string | null };

function readForm(formData: FormData) {
  const values: Partial<Record<keyof CompanyInput, string>> = {};
  for (const field of COMPANY_FIELDS) {
    const v = formData.get(field);
    values[field] = typeof v === "string" ? v : "";
  }
  return values;
}

function validate(values: Partial<Record<keyof CompanyInput, string>>) {
  const parsed = companySchema.safeParse(values);
  if (parsed.success) return { input: parsed.data, state: null };

  const fieldErrors: FormState["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof CompanyInput;
    fieldErrors[field] ??= issue.message;
  }
  return {
    input: null,
    state: { message: "Проверьте отмеченные поля.", fieldErrors, values } satisfies FormState,
  };
}

/** Переводит ошибку базы в понятный текст и, если можно, привязывает её к полю. */
function describeSaveError(error: DbError, values: FormState["values"]): FormState {
  const text = `${error.message} ${error.details ?? ""}`;

  if (error.code === "23505" && text.includes("companies_pkey"))
    return { fieldErrors: { idk: "Компания с таким № ИДК уже есть" }, message: "Не сохранено.", values };
  if (error.code === "23505" && text.includes("companies_bin_key"))
    return { fieldErrors: { bin: "Этот БИН уже указан у другой компании" }, message: "Не сохранено.", values };
  if (error.code === "23514" && text.includes("bin"))
    return { fieldErrors: { bin: "БИН — ровно 12 цифр" }, message: "Не сохранено.", values };
  if (error.code === "23503" && text.includes("responsible"))
    return { fieldErrors: { responsible_id: "Такого участника нет" }, message: "Не сохранено.", values };
  if (/fetch failed|network/i.test(text)) return { message: CONNECTION_ERROR_MESSAGE, values };

  return { message: `Не удалось сохранить: ${error.message}`, values };
}

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = readForm(formData);

  const { supabase, viewer } = await getViewer(); // кто вошёл — проверка на сервере
  if (!supabase) return { message: NOT_CONFIGURED_MESSAGE, values };
  if (!viewer) return { message: SIGNED_OUT_MESSAGE, values };

  const { input, state } = validate(values);
  if (!input) return state;

  const { error } = await supabase.from("companies").insert(input);
  if (error) return describeSaveError(error, values);

  revalidatePath("/");
  redirect("/?toast=created"); // главная покажет тост «Компания добавлена»
}

export async function updateCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = readForm(formData);

  const { supabase, viewer } = await getViewer(); // кто вошёл — проверка на сервере
  if (!supabase) return { message: NOT_CONFIGURED_MESSAGE, values };
  if (!viewer) return { message: SIGNED_OUT_MESSAGE, values };

  const { input, state } = validate(values);
  if (!input) return state;

  // № ИДК — ключ компании, его не меняем: по нему находим запись
  const { idk, ...changes } = input;
  const { data, error } = await supabase
    .from("companies")
    .update(changes)
    .eq("idk", idk)
    .select("idk");

  if (error) return describeSaveError(error, values);
  if (!data || data.length === 0)
    return { message: "Компания не найдена — возможно, её уже удалили.", values };

  revalidatePath("/");
  redirect("/?toast=updated"); // главная покажет тост «Изменения сохранены»
}

export async function deleteCompany(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  const idk = String(formData.get("idk") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim() || "компанию";
  if (!idk) return { message: "Не указана компания." };

  const { supabase, viewer } = await getViewer(); // кто вошёл и какая роль — проверка на сервере
  if (!supabase) return { message: NOT_CONFIGURED_MESSAGE };
  if (!viewer) return { message: SIGNED_OUT_MESSAGE };
  if (viewer.role !== "admin") return { message: ADMIN_ONLY_MESSAGE };

  const refusal = (count?: number | null) => ({
    message:
      `Нельзя удалить ${name}: ` +
      (count ? `у компании ${count} ${plural(count, "касание", "касания", "касаний")}. ` : "у компании есть касания. ") +
      "История договорённостей должна сохраниться.",
  });

  // 1. Сначала спокойно проверяем, есть ли касания, — чтобы назвать их число
  const { count, error: countError } = await supabase
    .from("touches")
    .select("id", { count: "exact", head: true })
    .eq("company_idk", idk);
  if (countError) return { message: `Не удалось проверить касания: ${countError.message}` };
  if (count && count > 0) return refusal(count);

  // 2. Удаляем. Если касание появилось за это мгновение — база сама откажет (restrict).
  //    Если роль успели отобрать — RLS не даст удалить ни одной строки.
  const { data, error } = await supabase.from("companies").delete().eq("idk", idk).select("idk");
  if (error) {
    if (error.code === "23001" || error.code === "23503") return refusal();
    if (/fetch failed|network/i.test(error.message)) return { message: CONNECTION_ERROR_MESSAGE };
    return { message: `Не удалось удалить: ${error.message}` };
  }
  if (!data || data.length === 0)
    return { message: "Компания не удалена: нет прав на удаление или её уже удалили." };

  refresh();
  return {};
}

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
