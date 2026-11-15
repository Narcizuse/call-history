"use client";

import { useActionState, useState, useTransition } from "react";
import { CheckCircle2, Send } from "lucide-react";

import { confirmPhoneLink, createPhoneLinkUrl, type LinkConfirmState } from "@/app/phone-actions";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Карточка «Телефон» на странице «Аккаунт»: привязка через Telegram-бота.
export function PhoneLinkCard({ phone, configured }: { phone: string | null; configured: boolean }) {
  const [link, setLink] = useState<{ url?: string; error?: string }>({});
  const [pending, startTransition] = useTransition();
  const [confirm, confirmAction, confirming] = useActionState<LinkConfirmState, FormData>(confirmPhoneLink, {});

  const start = () =>
    startTransition(async () => {
      setLink(await createPhoneLinkUrl());
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Телефон</CardTitle>
        <CardDescription>Привязанный номер позволяет входить по коду из Telegram.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {phone && !link.url && (
          <p className="flex items-center gap-2 text-[15px]">
            <CheckCircle2 className="size-5 text-primary" aria-hidden />
            <span className="font-semibold">{phone}</span>
            <span className="text-muted-foreground">· подтверждён</span>
          </p>
        )}
        {confirm.done && <Notice tone="calm">Телефон привязан. Теперь можно входить по номеру.</Notice>}

        {!configured ? (
          <Notice tone="calm">Вход по телефону пока не настроен на сервере.</Notice>
        ) : !link.url ? (
          <>
            {link.error && <Notice>{link.error}</Notice>}
            <Button type="button" variant={phone ? "outline" : "default"} onClick={start} disabled={pending}>
              <Send aria-hidden />
              {pending ? "Готовлю ссылку…" : phone ? "Привязать другой номер" : "Привязать телефон"}
            </Button>
          </>
        ) : (
          <>
            <ol className="grid list-decimal gap-1 pl-5 text-sm">
              <li>Откройте бота по кнопке ниже и нажмите «Запустить» (Start).</li>
              <li>Нажмите «Поделиться контактом» — бот пришлёт 6-значный код.</li>
              <li>Введите код здесь. До ввода кода номер <b>не</b> привязан.</li>
            </ol>
            <Button asChild>
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                <Send aria-hidden />
                Открыть бота в Telegram
              </a>
            </Button>
            <form action={confirmAction} className="grid gap-2" noValidate>
              <Label htmlFor="link-code">Код из Telegram</Label>
              <Input
                id="link-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                aria-invalid={confirm.error ? true : undefined}
              />
              {confirm.error && <Notice>{confirm.error}</Notice>}
              <Button type="submit" variant="outline" disabled={confirming}>
                {confirming ? "Проверяю…" : "Подтвердить номер"}
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}
