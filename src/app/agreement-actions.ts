"use server";

// Серверные действия фичи «договорённость с подтверждением».
// Здесь: кто вошёл (getViewer) и проверка полей (zod). Остальные правила — в базе:
// записывает функция record_agreement, решает decide_agreement (см. docs/data-model.md).
// Прямой записи в таблицу touches у пользователей нет.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  AGREEMENT_FIELDS,
  agreementSchema,
  decideOutcomeFromError,
  describeRecordError,
  type AgreementFormState,
  type AgreementInput,
} from "@/lib/agreements";
import { getViewer } from "@/lib/auth";
import { NOT_CONFIGURED_MESSAGE } from "@/lib/supabase";

const SIGNED_OUT_MESSAGE = "Вы не вошли или сессия закончилась. Войдите заново.";

export async function recordAgreement(_prev: AgreementFormState, formData: FormData): Promise<AgreementFormState> {
  const values: Partial<Record<keyof AgreementInput, string>> = {};
  for (const f of AGREEMENT_FIELDS) {
    const v = formData.get(f);
    values[f] = typeof v === "string" ? v : "";
  }

  const { supabase, viewer } = await getViewer();
  if (!supabase) return { message: NOT_CONFIGURED_MESSAGE, values };
  if (!viewer) return { message: SIGNED_OUT_MESSAGE, values };

  const parsed = agreementSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: AgreementFormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof AgreementInput;
      fieldErrors[field] ??= issue.message;
    }
    return { message: "Проверьте отмеченные поля.", fieldErrors, values };
  }
  const input = parsed.data;

  const { error } = await supabase.rpc("record_agreement", {
    p_company_idk: input.company_idk,
    p_who_id: input.who_id,
    p_agreement: input.agreement,
    p_next_step: input.next_step,
    p_next_step_date: input.next_step_date,
    p_decider_id: input.decider_id,
  });
  if (error) return { message: describeRecordError(error), values };

  revalidatePath("/");
  revalidatePath(`/companies/${input.company_idk}`);
  revalidatePath("/decisions");
  redirect(`/companies/${encodeURIComponent(input.company_idk)}?saved=1`);
}

const decideSchema = z.object({
  touch_id: z.uuid(),
  decision: z.enum(["confirmed", "rejected"]),
});

/** Принять решение. Результат — в адресе страницы (?r=...), чтобы он пережил перезагрузку. */
export async function decideAgreement(formData: FormData): Promise<void> {
  const parsed = decideSchema.safeParse({
    touch_id: formData.get("touch_id"),
    decision: formData.get("decision"),
  });
  if (!parsed.success) redirect("/decisions");
  const { touch_id, decision } = parsed.data;

  const { supabase, viewer } = await getViewer();
  if (!supabase || !viewer) redirect(`/login?next=${encodeURIComponent(`/decisions/${touch_id}`)}`);

  const { error } = await supabase.rpc("decide_agreement", { p_touch_id: touch_id, p_decision: decision });
  const outcome = error ? decideOutcomeFromError(error) : "ok";

  revalidatePath("/");
  revalidatePath("/decisions");
  redirect(`/decisions/${touch_id}?r=${outcome}`);
}
