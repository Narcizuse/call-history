"use client";

import { useActionState, useEffect, useRef } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";

import { deleteCompany } from "@/app/actions";
import { useToast } from "@/components/motion-provider";

// Кнопка удаления (только у admin — решает сервер). Подтверждение, отказ — под карточкой,
// успех — тост снизу.
export function DeleteCompanyButton({ idk, name }: { idk: string; name: string }) {
  const [state, formAction, pending] = useActionState(deleteCompany, {});
  const toast = useToast();
  const submitted = useRef(false);

  useEffect(() => {
    if (!submitted.current || pending) return;
    submitted.current = false;
    if (!state.message) toast(`${name} удалена`);
  }, [state, pending, name, toast]);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Удалить ${name}? Это нельзя отменить.`)) e.preventDefault();
        else submitted.current = true;
      }}
      className="contents"
    >
      <input type="hidden" name="idk" value={idk} />
      <input type="hidden" name="name" value={name} />
      <button
        type="submit"
        disabled={pending}
        className="flex h-11 flex-1 items-center justify-center gap-2 border-l border-border text-sm font-medium text-muted-foreground transition-colors hover:bg-overdue-soft hover:text-overdue disabled:opacity-50"
      >
        <Trash2 className="size-4" aria-hidden />
        {pending ? "Удаляю…" : "Удалить"}
      </button>
      {state.message && (
        <p role="alert" className="flex w-full basis-full gap-2 border-t border-border bg-overdue-soft px-5 py-3 text-sm font-medium text-overdue">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message}
        </p>
      )}
    </form>
  );
}
