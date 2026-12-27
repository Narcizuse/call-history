import { Suspense } from "react";
import { CheckCircle2, Circle, Mail, Send } from "lucide-react";

import { Avatar } from "@/components/avatar";
import { Notice } from "@/components/notice";
import { PhoneLinkCard } from "@/components/phone-link-card";
import { ROLE_LABEL, requireViewer } from "@/lib/auth";
import { formatPhone } from "@/lib/phone-auth";
import { missingPhoneLoginEnv } from "@/lib/phone-auth-server";
import { NOT_CONFIGURED_MESSAGE } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { formatBackupDate, getLastBackup } from "@/lib/backup-status";

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="h-64 animate-shimmer rounded-2xl bg-muted" />}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const { supabase, viewer } = await requireViewer("/account");
  if (!supabase || !viewer) return <Notice>{NOT_CONFIGURED_MESSAGE}</Notice>;

  const { user } = viewer;
  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const displayName = meta.full_name ?? meta.name ?? user.email ?? "Пользователь";
  const identities = user.identities ?? [];
  const identity = (p: string) => identities.find((i) => i.provider === p);
  const verified = (p: string) =>
    (identity(p)?.identity_data as { email_verified?: boolean } | undefined)?.email_verified !== false;
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];

  const methods = [
    {
      key: "google",
      icon: <GoogleIcon />,
      title: "Google",
      detail: identity("google") ? ((identity("google")!.identity_data as { email?: string })?.email ?? "") : "не привязан",
      ok: Boolean(identity("google")) && verified("google"),
    },
    {
      key: "email",
      icon: <Mail className="size-5" aria-hidden />,
      title: "Почта",
      detail: identity("email") ? (user.email ?? "") : "не привязана",
      ok: Boolean(identity("email")) && verified("email"),
    },
    {
      key: "telegram",
      icon: <Send className="size-5" aria-hidden />,
      title: "Telegram (по номеру)",
      detail: viewer.phone ? formatPhone(viewer.phone) : "номер не привязан",
      ok: Boolean(viewer.phone),
    },
  ];

  return (
    <div className="grid gap-4">
      {/* Профиль */}
      <section className="flex items-center gap-4 rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border">
        <Avatar name={displayName} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{displayName}</h1>
          <p className="truncate text-sm text-muted-foreground">{user.email ?? "—"}</p>
          <span
            className={cn(
              "mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
              viewer.role === "admin" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
            )}
          >
            {ROLE_LABEL[viewer.role]}
          </span>
        </div>
      </section>

      {/* Резервная копия (неделя 10) */}
      <Suspense fallback={null}>
        <BackupCard />
      </Suspense>

      {/* Способы входа */}
      <section className="overflow-hidden rounded-2xl bg-card shadow-soft ring-1 ring-border">
        <h2 className="px-5 pt-5 text-sm font-semibold">Способы входа</h2>
        <p className="px-5 pt-1 text-xs text-muted-foreground">Все ведут в этот же аккаунт.</p>
        <ul className="mt-3 divide-y divide-border">
          {methods.map((m) => (
            <li key={m.key} className="flex min-h-14 items-center gap-3 px-5 py-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  m.ok ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
                )}
              >
                {m.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{m.title}</span>
                <span className="block truncate text-xs text-muted-foreground tabular-nums">{m.detail}</span>
              </span>
              {m.ok ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-foreground">
                  <CheckCircle2 className="size-4" aria-hidden />
                  подтверждён
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Circle className="size-4" aria-hidden />
                  нет
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <span className="font-medium">ID пользователя:</span>{" "}
          <code className="break-all font-mono text-[11px]">{user.id}</code>
          <span className="block pt-1">
            providers: <span className="font-mono">{providers.join(", ") || "—"}</span>
          </span>
        </div>
      </section>

      <PhoneLinkCard
        phone={viewer.phone ? formatPhone(viewer.phone) : null}
        configured={missingPhoneLoginEnv().length === 0}
      />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="currentColor">
      <path d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.68 3.7 14.55 2.75 12 2.75 6.9 2.75 2.75 6.9 2.75 12S6.9 21.25 12 21.25c5.34 0 8.88-3.75 8.88-9.04 0-.6-.07-1.06-.15-1.51z" />
    </svg>
  );
}

async function BackupCard() {
  const s = await getLastBackup();
  return (
    <section className="rounded-2xl bg-card p-5 shadow-soft ring-1 ring-border" data-testid="backup-status">
      <h2 className="text-sm font-semibold">Последняя успешная резервная копия</h2>
      {s.ok ? (
        <p className="mt-1 text-sm">
          <a href={s.url} className="underline underline-offset-2" target="_blank" rel="noreferrer">
            {formatBackupDate(s.at)}
          </a>{" "}
          <span className="text-muted-foreground">(Алматы) · база и код, зашифровано</span>
        </p>
      ) : (
        <p className="mt-1 text-sm text-destructive">Нет данных: {s.reason}</p>
      )}
    </section>
  );
}
