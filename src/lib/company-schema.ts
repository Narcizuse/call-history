import { z } from "zod";

// Правила для полей формы компании. Проверяются на сервере перед сохранением.

/** Пустая строка → null (для необязательных полей). */
const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v));

const required = (message: string) => z.string().trim().min(1, message);

export const companySchema = z.object({
  idk: required("Укажите № ИДК"),
  name: required("Укажите наименование"),
  district: required("Укажите район"),
  city: required("Укажите город"),
  bin: optionalText.refine((v) => v === null || /^[0-9]{12}$/.test(v), "БИН — ровно 12 цифр"),
  reception_phone: optionalText,
  email: optionalText.refine(
    (v) => v === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Похоже, в e-mail ошибка"
  ),
  website: optionalText,
  lpr_name: optionalText,
  lpr_position: optionalText,
  status: z.enum(["hot", "in_work"], { message: "Выберите статус" }),
  responsible_id: z.uuid({ message: "Выберите ответственного" }),
});

export type CompanyInput = z.infer<typeof companySchema>;

export const COMPANY_FIELDS = Object.keys(companySchema.shape) as (keyof CompanyInput)[];

/** Что сервер возвращает в форму после попытки сохранить. */
export type FormState = {
  message?: string; // общая ошибка над формой
  fieldErrors?: Partial<Record<keyof CompanyInput, string>>;
  values?: Partial<Record<keyof CompanyInput, string>>; // что ввёл пользователь — чтобы не терять при ошибке
};

/** Что сервер возвращает после попытки удалить. */
export type DeleteState = { message?: string };
