"use client";

import Link from "next/link";
import { useActionState } from "react";
import { withSaveErrorMessage } from "@/lib/safe-action";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Company, TeamMember } from "@/lib/companies";
import type { CompanyInput, FormState } from "@/lib/company-schema";
import { cn } from "@/lib/utils";

type Field = keyof CompanyInput;

export function CompanyForm({
  action,
  company,
  team,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  company?: Company; // есть — значит изменяем, нет — добавляем
  team: TeamMember[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(withSaveErrorMessage(action), {});
  const isEdit = Boolean(company);

  // После ошибки показываем то, что ввёл пользователь, иначе — данные компании
  const value = (field: Field) => state.values?.[field] ?? company?.[field] ?? "";
  const error = (field: Field) => state.fieldErrors?.[field];

  const text = (field: Field, label: string, opts: { required?: boolean; hint?: string; wide?: boolean } & React.ComponentProps<"input"> = {}) => {
    const { required, hint, wide, ...inputProps } = opts;
    const err = error(field);
    return (
      <div className={cn("grid gap-1.5", wide && "sm:col-span-2")}>
        <Label htmlFor={field}>
          {label}
          {required && <span className="text-muted-foreground">*</span>}
        </Label>
        <Input
          id={field}
          name={field}
          defaultValue={value(field)}
          aria-invalid={err ? true : undefined}
          aria-describedby={err ? `${field}-error` : undefined}
          {...inputProps}
        />
        {err ? <FieldError id={`${field}-error`}>{err}</FieldError> : hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    );
  };

  return (
    // key: после ошибки форма перерисовывается с введёнными значениями
    <form key={JSON.stringify(state.values ?? {})} action={formAction} className="grid gap-6" noValidate>
      {state.message && (
        <div role="alert" className="flex gap-2 rounded-lg border-2 border-foreground p-3 text-sm font-medium">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message}
        </div>
      )}

      <Section title="Из ГЭР">
        {isEdit ? (
          <div className="grid gap-1.5">
            <Label htmlFor="idk">№ ИДК</Label>
            <Input id="idk" value={company!.idk} disabled />
            <input type="hidden" name="idk" value={company!.idk} />
            <p className="text-xs text-muted-foreground">№ ИДК — ключ компании, его не меняют.</p>
          </div>
        ) : (
          text("idk", "№ ИДК", { required: true })
        )}
        {text("name", "Наименование", { required: true, wide: true })}
        {text("district", "Район", { required: true })}
        {text("city", "Город", { required: true })}
      </Section>

      <Section title="Реквизиты и контакты">
        {text("bin", "БИН", { inputMode: "numeric", maxLength: 12, hint: "12 цифр" })}
        {text("reception_phone", "Телефон приёмной", { type: "tel" })}
        {text("email", "E-mail", { type: "email", inputMode: "email" })}
        {text("website", "Сайт", { inputMode: "url" })}
      </Section>

      <Section title="ЛПР">
        {text("lpr_name", "ФИО")}
        {text("lpr_position", "Должность")}
      </Section>

      <Section title="Работа с компанией">
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">
            Статус<span className="text-muted-foreground">*</span>
          </legend>
          <div className="flex gap-2">
            {(
              [
                ["hot", "Горячая"],
                ["in_work", "В работе"],
              ] as const
            ).map(([v, label]) => (
              <label
                key={v}
                className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border text-sm font-medium has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground"
              >
                <input type="radio" name="status" value={v} defaultChecked={value("status") === v || (!value("status") && v === "in_work")} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
          {error("status") && <FieldError>{error("status")}</FieldError>}
        </fieldset>

        <div className="grid gap-1.5">
          <Label htmlFor="responsible_id">
            Ответственный<span className="text-muted-foreground">*</span>
          </Label>
          <select
            id="responsible_id"
            name="responsible_id"
            defaultValue={value("responsible_id")}
            aria-invalid={error("responsible_id") ? true : undefined}
            className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-foreground md:text-sm"
          >
            <option value="">— выберите —</option>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {error("responsible_id") && <FieldError>{error("responsible_id")}</FieldError>}
        </div>
      </Section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href="/">Отмена</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Сохраняю…" : submitLabel}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">* — обязательные поля</p>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
      <legend className="px-1 text-sm font-semibold text-primary">{title}</legend>
      {children}
    </fieldset>
  );
}

function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-1 text-sm font-medium">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
