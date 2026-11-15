"use client";

import { useActionState, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Mail, MailCheck, Send } from "lucide-react";

import { sendMagicLink, signInWithGoogle, type MagicLinkState } from "@/app/auth-actions";
import { Notice } from "@/components/notice";
import { PhoneLoginForm } from "@/components/phone-login-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Path = "email" | "phone" | null;

const pathButton =
  "flex h-12 w-full items-center gap-3 rounded-lg border border-input bg-card px-4 text-[15px] font-medium shadow-soft transition-[box-shadow,background-color] hover:bg-muted hover:shadow-lift";

/** Три пути входа: Google, ссылка на почту, код в Telegram. */
export function LoginForm({ next }: { next: string }) {
  const [path, setPath] = useState<Path>(null);
  const [state, magicAction, pending] = useActionState<MagicLinkState, FormData>(sendMagicLink, {});
  const toggle = (p: Exclude<Path, null>) => setPath((cur) => (cur === p ? null : p));

  return (
    <div className="grid gap-2.5">
      {/* 1. Google */}
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <button type="submit" className={cn(pathButton, "bg-foreground text-background hover:bg-foreground/90 border-transparent")}>
          <GoogleIcon />
          <span className="flex-1 text-left">Войти через Google</span>
        </button>
      </form>

      {/* 2. Почта */}
      <button type="button" className={pathButton} aria-expanded={path === "email"} onClick={() => toggle("email")}>
        <Mail className="size-5 text-muted-foreground" aria-hidden />
        <span className="flex-1 text-left">Ссылка на почту</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", path === "email" && "rotate-180")} aria-hidden />
      </button>
      <Reveal open={path === "email"}>
        {state.sentTo ? (
          <div role="status" className="flex gap-3 rounded-lg bg-accent p-4 text-sm text-accent-foreground">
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
                className="h-11"
              />
            </div>
            {state.error && <Notice>{state.error}</Notice>}
            <button
              type="submit"
              disabled={pending}
              className="h-11 rounded-lg bg-primary text-sm font-medium text-primary-foreground shadow-soft transition-shadow hover:shadow-lift disabled:opacity-60"
            >
              {pending ? "Отправляю…" : "Получить ссылку"}
            </button>
          </form>
        )}
      </Reveal>

      {/* 3. Телефон */}
      <button type="button" className={pathButton} aria-expanded={path === "phone"} onClick={() => toggle("phone")}>
        <Send className="size-5 text-muted-foreground" aria-hidden />
        <span className="flex-1 text-left">Код в Telegram по номеру</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", path === "phone" && "rotate-180")} aria-hidden />
      </button>
      <Reveal open={path === "phone"}>
        <PhoneLoginForm next={next} />
      </Reveal>
    </div>
  );
}

/** Плавно раскрывающийся блок (пружина по высоте). */
function Reveal({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden"
        >
          <div className="px-1 pb-3 pt-2">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function GoogleIcon() {
  // Знак Google одним цветом — на экране только цвета из наших токенов
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="currentColor">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51z" />
    </svg>
  );
}
