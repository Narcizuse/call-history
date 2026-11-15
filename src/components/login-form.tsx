"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";

import { sendMagicLink, signInWithGoogle, type MagicLinkState } from "@/app/auth-actions";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneLoginForm } from "@/components/phone-login-form";

export function LoginForm({ next }: { next: string }) {
  const [state, magicAction, pending] = useActionState<MagicLinkState, FormData>(sendMagicLink, {});

  return (
    <div className="grid gap-6">
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <Button type="submit" size="lg" className="w-full">
          <GoogleIcon />
          Войти через Google
        </Button>
      </form>

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        или по почте
        <span className="h-px flex-1 bg-border" />
      </div>

      {state.sentTo ? (
        <div role="status" className="flex gap-3 rounded-xl border bg-accent p-4 text-sm text-accent-foreground">
          <MailCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Письмо отправлено на {state.sentTo}</p>
            <p className="mt-1">
              Откройте его и нажмите ссылку — <b>в этом же браузере</b>. Письма нет — проверьте «Спам».
            </p>
          </div>
        </div>
      ) : (
        <form action={magicAction} className="grid gap-3" noValidate>
          <input type="hidden" name="next" value={next} />
          <div className="grid gap-1.5">
            <Label htmlFor="email">Почта</Label>
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="name@example.com"
              defaultValue={state.email}
              aria-invalid={state.error ? true : undefined}
            />
          </div>
          {state.error && <Notice>{state.error}</Notice>}
          <Button type="submit" variant="outline" size="lg" disabled={pending}>
            {pending ? "Отправляю…" : "Получить ссылку для входа"}
          </Button>
        </form>
      )}

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        или по телефону
        <span className="h-px flex-1 bg-border" />
      </div>

      <PhoneLoginForm next={next} />
    </div>
  );
}

function GoogleIcon() {
  // Логотип Google рисуем цветом текста кнопки — на экране только наши токены
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="currentColor">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51z" />
    </svg>
  );
}
