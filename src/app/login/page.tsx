import Image from "next/image";
import { Suspense } from "react";

import { LoginForm } from "@/components/login-form";
import { Notice } from "@/components/notice";
import { PulseLogo } from "@/components/pulse-logo";
import { isLoginTipsEnabled } from "@/lib/flags";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <div className="mb-6 flex flex-col items-center text-center">
        <Image src="/rg-energy-logo.png" alt="RG Energy" width={160} height={160} className="mb-3 h-auto w-40" priority />
        <PulseLogo size="lg" />
        <p className="mt-2 text-sm text-muted-foreground">История компании перед звонком</p>
      </div>
      <section className="rounded-2xl bg-card p-5 shadow-lift ring-1 ring-border sm:p-6">
        <h1 className="text-xl font-semibold tracking-tight">Вход</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Google, почта и подтверждённый телефон ведут в один и тот же аккаунт.
        </p>
        <div className="mt-5">
          <Suspense fallback={<div className="h-40 animate-shimmer rounded-lg bg-muted" />}>
            <LoginContent searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
      {isLoginTipsEnabled() && (
        <p
          data-flag="login-tips"
          className="mt-4 rounded-xl bg-muted px-4 py-3 text-center text-sm text-muted-foreground"
        >
          Новое (фича-флаг): входите тем способом, которым входили в прошлый раз, — аккаунт будет тот же.
        </p>
      )}
      <p className="mt-6 text-center text-xs text-muted-foreground">Версия от 27.12.2026 · выпуск недели 10</p>
    </main>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const error = typeof params.error === "string" ? params.error : null;
  const nextRaw = typeof params.next === "string" ? params.next : "/";
  const next = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  return (
    <div className="grid gap-4">
      {error && <Notice>{error}</Notice>}
      <LoginForm next={next} />
    </div>
  );
}
