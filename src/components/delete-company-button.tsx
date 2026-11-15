"use client";

import { useActionState } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";

import { deleteCompany } from "@/app/actions";
import { Button } from "@/components/ui/button";

// Кнопка удаления. Сначала спрашивает подтверждение, отказ сервера показывает прямо под карточкой.
export function DeleteCompanyButton({ idk, name }: { idk: string; name: string }) {
  const [state, formAction, pending] = useActionState(deleteCompany, {});

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Удалить ${name}? Это нельзя отменить.`)) e.preventDefault();
      }}
      className="contents"
    >
      <input type="hidden" name="idk" value={idk} />
      <input type="hidden" name="name" value={name} />
      <Button type="submit" variant="ghost" size="sm" disabled={pending}>
        <Trash2 aria-hidden />
        {pending ? "Удаляю…" : "Удалить"}
      </Button>
      {state.message && (
        <p role="alert" className="flex w-full basis-full gap-2 rounded-lg border-2 border-foreground p-3 text-sm font-medium">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message}
        </p>
      )}
    </form>
  );
}
