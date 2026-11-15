"use client";

import { useActionState } from "react";

import { requestPhoneLoginCode, verifyPhoneLoginCode, type PhoneLoginState } from "@/app/phone-actions";
import { Notice } from "@/components/notice";
import { OtpInput } from "@/components/otp-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const primary =
  "h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground shadow-soft transition-shadow hover:shadow-lift disabled:opacity-60";

// Вход по телефону: номер → код из Telegram (6 ячеек) → вход в тот же аккаунт.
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
            className="h-11 tabular-nums"
          />
          <p className="text-xs text-muted-foreground">Работает, если номер привязан на странице «Аккаунт».</p>
        </div>
        {requested.error && <Notice>{requested.error}</Notice>}
        <button type="submit" disabled={requesting} className={primary}>
          {requesting ? "Отправляю…" : "Получить код в Telegram"}
        </button>
      </form>
    );
  }

  return (
    <form action={verifyAction} className="grid gap-3" noValidate>
      <input type="hidden" name="phone" value={requested.phone} />
      <input type="hidden" name="next" value={next} />
      <p role="status" className="rounded-lg bg-accent p-3 text-sm text-accent-foreground">
        {requested.info}
      </p>
      <OtpInput label={`Код для ${requested.phone}`} invalid={Boolean(verified.error)} autoFocus />
      {verified.error && <Notice>{verified.error}</Notice>}
      <button type="submit" disabled={verifying} className={primary}>
        {verifying ? "Проверяю…" : "Войти"}
      </button>
    </form>
  );
}
