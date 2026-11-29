// Договорённость с подтверждением: типы, проверка формы и понятные тексты ошибок.
// Правила описаны в docs/spec-key-feature.md; все «только один раз» держит база (docs/data-model.md).

import { z } from "zod";

export type DecisionStatus = "pending" | "confirmed" | "rejected";

export type Member = { id: string; name: string; role: "founder" | "head" | "manager"; user_id: string | null };

/** Касание/договорённость для экранов: имена уже подставлены. */
export type AgreementTouch = {
  id: string;
  company_idk: string;
  company_name: string;
  touched_on: string;
  agreement: string;
  next_step: string;
  next_step_date: string;
  who: string;
  recorded_by: string | null; // у старых касаний неизвестно
  decider: string | null;
  decider_id: string | null;
  decision: DecisionStatus | null;
  decided_at: string | null;
  confirmed_by: string | null; // старое поле «кто подтвердил»
};

const required = (message: string) => z.string().trim().min(1, message);

export const agreementSchema = z.object({
  company_idk: required("Не указана компания"),
  who_id: z.uuid({ message: "Выберите, кто говорил" }),
  agreement: required("Опишите, о чём договорились"),
  next_step: required("Следующий шаг обязателен"),
  next_step_date: z
    .string()
    .trim()
    .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Укажите дату следующего шага"),
  // пусто = обычная договорённость без подтверждения
  decider_id: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .refine((v) => v === null || z.uuid().safeParse(v).success, "Выберите решающего из списка"),
});

export type AgreementInput = z.infer<typeof agreementSchema>;
export const AGREEMENT_FIELDS = Object.keys(agreementSchema.shape) as (keyof AgreementInput)[];

export type AgreementFormState = {
  message?: string;
  fieldErrors?: Partial<Record<keyof AgreementInput, string>>;
  values?: Partial<Record<keyof AgreementInput, string>>; // что ввёл человек: при ошибке ничего не теряется
};

export const DECISION_LABEL: Record<DecisionStatus, string> = {
  pending: "Ждёт решения",
  confirmed: "Подтверждена",
  rejected: "Отклонена",
};

/** Кто может быть решающим: учредитель или руководитель со связанным аккаунтом. */
export function possibleDeciders(team: Member[], excludeIds: (string | null | undefined)[]): Member[] {
  const excluded = new Set(excludeIds.filter(Boolean));
  return team.filter((m) => (m.role === "founder" || m.role === "head") && m.user_id !== null && !excluded.has(m.id));
}

const TZ = "Asia/Almaty";

/** «29.11 17:10» по времени Алматы. */
export function formatDecidedAt(iso: string): string {
  const parts = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: TZ,
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}.${get("month")} ${get("hour")}:${get("minute")}`;
}

export function formatDay(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

/** Строка статуса для истории и карточки. Старое касание с «подтвердил» — без даты решения. */
export function statusLine(t: Pick<AgreementTouch, "decision" | "decider" | "decided_at" | "confirmed_by">): string | null {
  if (t.decision === "pending") return `Ждёт решения: ${t.decider ?? "—"}`;
  if (t.decision === "confirmed" || t.decision === "rejected") {
    const when = t.decided_at ? formatDecidedAt(t.decided_at) : "дата неизвестна";
    return `${DECISION_LABEL[t.decision]}: ${t.decider ?? "—"}, ${when}`;
  }
  if (t.confirmed_by) return `Подтверждена: ${t.confirmed_by}, дата неизвестна`;
  return null;
}

type DbError = { code?: string; message: string };

/** Ошибка базы → понятный текст для записи договорённости. */
export function describeRecordError(error: DbError): string {
  const m = error.message;
  if (/fetch failed|network/i.test(m)) return "Нет связи с базой. Ничего не потеряно: нажмите «Сохранить» ещё раз.";
  if (error.code === "42501") return "Записывать могут только участники команды: ваш аккаунт не связан с участником.";
  if (error.code === "23503" && /company/i.test(m)) return "Такой компании нет — возможно, её уже удалили.";
  if (error.code === "23514" && /touches_decider_not_speaker/.test(m))
    return "Решающий не может быть тем, кто говорил или записывает. Выберите другого или запишите без подтверждения.";
  if (/нет активного периода/i.test(m)) return "Нет активного периода плана. Сначала включите текущий месяц.";
  if (/Решать может только|нет аккаунта/.test(m)) return m;
  return `Не удалось сохранить: ${m}`;
}

export type DecideOutcome = "ok" | "already" | "forbidden" | "notfound" | "failed";

export function decideOutcomeFromError(error: DbError): DecideOutcome {
  if (error.code === "55000") return "already";
  if (error.code === "42501") return "forbidden";
  if (error.code === "P0002") return "notfound";
  return "failed";
}

export const DECIDE_MESSAGE: Record<Exclude<DecideOutcome, "ok">, string> = {
  already: "Повторное действие отклонено. Решение уже принято, второй записи не создано. Это проверяет база данных, а не кнопка.",
  forbidden: "Вы не можете решить эту договорённость: решает только назначенный человек.",
  notfound: "Договорённость не найдена.",
  failed: "Не удалось записать решение. Ничего не изменилось: попробуйте ещё раз.",
};
