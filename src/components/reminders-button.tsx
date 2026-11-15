"use client";

import { useActionState } from "react";
import { BellRing } from "lucide-react";

import { sendRemindersNow, type RemindersState } from "@/app/reminder-actions";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";

// Кнопка для admin: отправить утренние напоминания прямо сейчас (для демонстрации).
// Показывается только admin, но право всё равно проверяет сервер.
export function RemindersButton() {
  const [state, action, pending] = useActionState<RemindersState, FormData>(sendRemindersNow, {});
  return (
    <form action={action} className="grid gap-2">
      <Button type="submit" variant="outline" disabled={pending}>
        <BellRing aria-hidden />
        {pending ? "Отправляю…" : "Отправить напоминания сейчас"}
      </Button>
      {state.message && <Notice tone="calm">{state.message}</Notice>}
      {state.error && <Notice>{state.error}</Notice>}
    </form>
  );
}
