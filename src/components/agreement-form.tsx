"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withSaveErrorMessage } from "@/lib/safe-action";
import { possibleDeciders, type AgreementFormState, type AgreementInput, type Member } from "@/lib/agreements";

type Field = keyof AgreementInput;

/** Форма «Записать договорённость». «Записал» ставит сервер из аккаунта — в форме его нет. */
export function AgreementForm({
  action,
  companyIdk,
  team,
  me,
  today,
}: {
  action: (prev: AgreementFormState, formData: FormData) => Promise<AgreementFormState>;
  companyIdk: string;
  team: Member[];
  me: Member; // участник, с которым связан аккаунт
  today: string;
}) {
  const [state, formAction, pending] = useActionState(withSaveErrorMessage(action), {});
  const [whoId, setWhoId] = useState(state.values?.who_id || me.id);
  const value = (f: Field) => state.values?.[f] ?? "";
  const error = (f: Field) => state.fieldErrors?.[f];

  // Решающий — не тот, кто говорил, и не тот, кто записывает
  const deciders = possibleDeciders(team, [whoId, me.id]);
  const selectClass =
    "h-11 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-foreground md:text-sm";

  return (
    <form key={JSON.stringify(state.values ?? {})} action={formAction} className="grid gap-5" noValidate>
      <input type="hidden" name="company_idk" value={companyIdk} />

      {state.message && (
        <div role="alert" className="flex gap-2 rounded-lg border-2 border-foreground p-3 text-sm font-medium">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message}
        </div>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="who_id">Говорил</Label>
        <select
          id="who_id"
          name="who_id"
          value={whoId}
          onChange={(e) => setWhoId(e.target.value)}
          aria-invalid={error("who_id") ? true : undefined}
          className={selectClass}
        >
          {team.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
              {m.id === me.id ? " (это вы)" : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">Записал: {me.name}. Это ставится само, по вашему аккаунту.</p>
        {error("who_id") && <FieldError>{error("who_id")}</FieldError>}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="agreement">О чём договорились</Label>
        <textarea
          id="agreement"
          name="agreement"
          rows={4}
          defaultValue={value("agreement")}
          aria-invalid={error("agreement") ? true : undefined}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-2 aria-invalid:border-foreground md:text-sm"
        />
        {error("agreement") && <FieldError>{error("agreement")}</FieldError>}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="next_step">Следующий шаг</Label>
        <Input id="next_step" name="next_step" defaultValue={value("next_step")} aria-invalid={error("next_step") ? true : undefined} />
        {error("next_step") && <FieldError>{error("next_step")}</FieldError>}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="next_step_date">Дата следующего шага</Label>
        <Input
          id="next_step_date"
          name="next_step_date"
          type="date"
          min={today}
          defaultValue={value("next_step_date")}
          aria-invalid={error("next_step_date") ? true : undefined}
        />
        {error("next_step_date") && <FieldError>{error("next_step_date")}</FieldError>}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="decider_id">Кто подтверждает</Label>
        <select
          id="decider_id"
          name="decider_id"
          defaultValue={value("decider_id")}
          aria-invalid={error("decider_id") ? true : undefined}
          className={selectClass}
        >
          <option value="">Подтверждение не требуется</option>
          {deciders.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        {deciders.length === 0 ? (
          <p className="text-xs text-muted-foreground">Решать некому, запишите как обычную договорённость.</p>
        ) : (
          <p className="text-xs text-muted-foreground">Назначить можно только учредителя или руководителя, у которого есть аккаунт на сайте.</p>
        )}
        {error("decider_id") && <FieldError>{error("decider_id")}</FieldError>}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href={`/companies/${encodeURIComponent(companyIdk)}`}>Отмена</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Сохраняем…" : "Сохранить"}
        </Button>
      </div>
    </form>
  );
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1 text-sm font-medium">
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}
