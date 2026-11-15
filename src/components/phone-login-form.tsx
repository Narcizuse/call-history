"use client";

import { useActionState } from "react";

import {
  requestPhoneLoginCode,
  verifyPhoneLoginCode,
  type PhoneLoginState,
} from "@/app/phone-actions";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// Вход по телефону: номер → код из Telegram → вход в тот же аккаунт.
export function PhoneLoginForm({ next }: { next: string }) {
  const [requested, requestAction, requesting] = useActionState<PhoneLoginState, FormData>(requestPhoneLoginCode, {
    step: "phone",
  });
  const [verified, verifyAction, verifying] = useActionState<PhoneLoginState, FormData>(verifyPhoneLoginCode, {
    step: "code",
  });

  if (requested.step === "phone") {
    return (
      <form action={requestAction} className="grid gap-3" noValidate>
        <div className="grid gap-1.5">
          <Label htmlFor="phone">Телефон</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+7 700 123 45 67"
            defaultValue={requested.phone}
            aria-invalid={requested.error ? true : undefined}
          />
          <p className="text-xs text-muted-foreground">Работает, если номер привязан на странице «Аккаунт».</p>
        </div>
        {requested.error && <Notice>{requested.error}</Notice>}
        <Button type="submit" variant="outline" size="lg" disabled={requesting}>
          {requesting ? "Отправляю…" : "Получить код в Telegram"}
        </Button>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="grid gap-3" noValidate>
      <input type="hidden" name="phone" value={requested.phone} />
      <input type="hidden" name="next" value={next} />
      <div role="status" className="rounded-xl border bg-accent p-3 text-sm text-accent-foreground">
        {requested.info}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="phone-code">Код для {requested.phone}</Label>
        <Input
          id="phone-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="123456"
          aria-invalid={verified.error ? true : undefined}
        />
      </div>
      {verified.error && <Notice>{verified.error}</Notice>}
      <Button type="submit" size="lg" disabled={verifying}>
        {verifying ? "Проверяю…" : "Войти"}
      </Button>
    </form>
  );
}
