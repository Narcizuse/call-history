"use client";

import { useActionState, useEffect } from "react";
import { BellRing } from "lucide-react";

import { sendRemindersNow, type RemindersState } from "@/app/reminder-actions";
import { useToast } from "@/components/motion-provider";

// Кнопка для admin: отправить утренние напоминания сейчас (для демонстрации).
// Показывается только admin, но право всё равно проверяет сервер. Итог — тостом.
export function RemindersButton() {
  const [state, action, pending] = useActionState<RemindersState, FormData>(sendRemindersNow, {});
  const toast = useToast();
  useEffect(() => {
    if (state.message) toast(state.message, "info");
    if (state.error) toast(state.error, "info");
  }, [state, toast]);

  return (
    <form action={action}>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-11 items-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium shadow-soft transition-colors hover:bg-muted disabled:opacity-60"
      >
        <BellRing className="size-4 text-muted-foreground" aria-hidden />
        {pending ? "Отправляю…" : "Отправить напоминания сейчас"}
      </button>
    </form>
  );
}
