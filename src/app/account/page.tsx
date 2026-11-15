import { Suspense } from "react";

import { Notice } from "@/components/notice";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ROLE_LABEL, requireViewer } from "@/lib/auth";
import { formatPhone } from "@/lib/phone-auth";
import { missingPhoneLoginEnv } from "@/lib/phone-auth-server";
import { NOT_CONFIGURED_MESSAGE } from "@/lib/supabase";
import { PhoneLinkCard } from "@/components/phone-link-card";

const PROVIDER_LABEL: Record<string, string> = { google: "Google", email: "Почта (ссылка из письма)" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <h1 className="mb-5 text-2xl font-bold tracking-tight sm:text-3xl">Аккаунт</h1>
      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const { supabase, viewer } = await requireViewer("/account");
  if (!supabase || !viewer) return <Notice>{NOT_CONFIGURED_MESSAGE}</Notice>;

  const { user } = viewer;
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];
  const identities = user.identities ?? [];

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Пользователь</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-[15px]">
            <Item label="ID пользователя">
              <code className="break-all rounded-md bg-muted px-1.5 py-0.5 text-sm">{user.id}</code>
            </Item>
            <Item label="Почта">{user.email ?? "—"}</Item>
            <Item label="Телефон">{viewer.phone ? `${formatPhone(viewer.phone)} · подтверждён` : "не привязан"}</Item>
            <Item label="Роль">
              <Badge variant={viewer.role === "admin" ? "default" : "secondary"}>{ROLE_LABEL[viewer.role]}</Badge>
            </Item>
            <Item label="Способы входа (providers)">
              <span className="flex flex-wrap gap-1.5">
                {providers.map((p) => (
                  <Badge key={p} variant="outline">
                    {p}
                  </Badge>
                ))}
              </span>
            </Item>
          </dl>
        </CardContent>
      </Card>

      <PhoneLinkCard
        phone={viewer.phone ? formatPhone(viewer.phone) : null}
        configured={missingPhoneLoginEnv().length === 0}
      />

      <Card>
        <CardHeader>
          <CardTitle>Привязанные способы входа</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3">
            {identities.map((i) => {
              const data = (i.identity_data ?? {}) as { email?: string; email_verified?: boolean };
              return (
                <li key={i.identity_id ?? i.id} className="rounded-lg border p-3 text-sm">
                  <p className="font-semibold">{PROVIDER_LABEL[i.provider] ?? i.provider}</p>
                  <p className="text-muted-foreground">
                    {data.email ?? "—"} · почта {data.email_verified === false ? "не подтверждена" : "подтверждена"}
                  </p>
                  <p className="text-muted-foreground">
                    привязан {fmt(i.created_at)} · последний вход {fmt(i.last_sign_in_at)}
                  </p>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Один ID пользователя при нескольких способах входа — значит, это один аккаунт.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function fmt(iso?: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Almaty",
  }).format(new Date(iso));
}
