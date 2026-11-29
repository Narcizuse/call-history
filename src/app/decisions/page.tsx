import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, ChevronRight } from "lucide-react";

import { DecisionBadge } from "@/components/decision-badge";
import { Notice } from "@/components/notice";
import { getMyMember, getPendingFor } from "@/lib/agreement-queries";
import { formatDay } from "@/lib/agreements";
import { requireViewer } from "@/lib/auth";

export default function DecisionsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        Все компании
      </Link>
      <h1 className="mt-3 mb-5 text-2xl font-bold tracking-tight sm:text-3xl">Ждут моего решения</h1>
      <Suspense fallback={<div className="grid gap-3" aria-busy="true"><div className="h-20 animate-pulse rounded-xl bg-muted" /><div className="h-20 animate-pulse rounded-xl bg-muted" /></div>}>
        <PendingList />
      </Suspense>
    </main>
  );
}

async function PendingList() {
  await connection();
  const { supabase, viewer } = await requireViewer("/decisions");
  if (!supabase || !viewer) return <Notice>База не подключена.</Notice>;

  const me = await getMyMember(supabase, viewer.id);
  if (me.error !== null) return <Notice>{me.error}</Notice>;
  if (!me.data) return <Notice tone="calm">Ваш аккаунт не связан с участником команды, поэтому решений для вас нет.</Notice>;

  const list = await getPendingFor(supabase, me.data.id);
  if (list.error !== null) return <Notice>{list.error}</Notice>;
  if (list.data.length === 0) return <Notice tone="calm">Нет договорённостей, ждущих вашего решения.</Notice>;

  return (
    <ul className="grid gap-3">
      {list.data.map((t) => (
        <li key={t.id}>
          <Link
            href={`/decisions/${t.id}`}
            className="flex min-h-11 items-center gap-3 rounded-xl bg-card p-4 shadow-soft ring-1 ring-border transition-shadow hover:shadow-lift"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t.company_name}</span>
              <span className="mt-0.5 block truncate text-sm text-muted-foreground">{t.agreement}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                Говорил: {t.who} · записал: {t.recorded_by ?? "неизвестно"} · {formatDay(t.touched_on)}
              </span>
            </span>
            <DecisionBadge touch={t} />
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
