"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Send } from "lucide-react";

import { confirmPhoneLink, createPhoneLinkUrl, type LinkConfirmState } from "@/app/phone-actions";
import { useToast } from "@/components/motion-provider";
import { Notice } from "@/components/notice";
import { OtpInput } from "@/components/otp-input";

const primary =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft transition-shadow hover:shadow-lift disabled:opacity-60";
const secondary =
  "inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium shadow-soft transition-colors hover:bg-muted disabled:opacity-60";

// Карточка «Телефон»: привязка через Telegram-бота, код — в 6 ячеек.
export function PhoneLinkCard({ phone, configured }: { phone: string | null; configured: boolean }) {
  const [link, setLink] = useState<{ url?: string; error?: string }>({});
  const [pending, startTransition] = useTransition();
  const [confirm, confirmAction, confirming] = useActionState<LinkConfirmState, FormData>(confirmPhoneLink, {});
  const toast = useToast();

  useEffect(() => {
    if (confirm.done) toast("Телефон привязан");
  }, [confirm, toast]);

  const start = () =>
    startTransition(async () => {
      setLink(await createPhoneLinkUrl());
    });

  return (
    <section className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border">
      <h2 className="text-sm font-semibold">Вход по номеру через Telegram</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {phone ? `Привязан ${phone}. Можно привязать другой.` : "Привяжите номер — и входите по коду из Telegram."}
      </p>

      <div className="mt-4 grid gap-3">
        {!configured ? (
          <Notice tone="calm">Вход по телефону пока не настроен на сервере.</Notice>
        ) : confirm.done ? null : !link.url ? (
          <>
            {link.error && <Notice>{link.error}</Notice>}
            <button type="button" onClick={start} disabled={pending} className={phone ? secondary : primary}>
              <Send className="size-4" aria-hidden />
              {pending ? "Готовлю ссылку…" : phone ? "Привязать другой номер" : "Привязать телефон"}
            </button>
          </>
        ) : (
          <>
            <ol className="grid list-decimal gap-1 pl-5 text-sm">
              <li>Откройте бота и нажмите «Запустить».</li>
              <li>Нажмите «Поделиться контактом» — придёт 6-значный код.</li>
              <li>Введите код ниже. До этого номер <b>не</b> привязан.</li>
            </ol>
            <a href={link.url} target="_blank" rel="noopener noreferrer" className={secondary}>
              <Send className="size-4" aria-hidden />
              Открыть бота в Telegram
            </a>
            <form action={confirmAction} className="grid gap-3" noValidate>
              <OtpInput invalid={Boolean(confirm.error)} />
              {confirm.error && <Notice>{confirm.error}</Notice>}
              <button type="submit" disabled={confirming} className={primary}>
                {confirming ? "Проверяю…" : "Подтвердить номер"}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
