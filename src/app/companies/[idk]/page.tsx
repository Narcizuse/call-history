import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, Plus } from "lucide-react";

import { DecisionBadge } from "@/components/decision-badge";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { getCompanyHistory, getMyMember } from "@/lib/agreement-queries";
import { formatDay } from "@/lib/agreements";
import { requireViewer } from "@/lib/auth";
import { getCompany } from "@/lib/queries";

export default function CompanyPage({ params, searchParams }: PageProps<"/companies/[idk]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        Все компании
      </Link>
      <Suspense fallback={<div className="mt-6 grid gap-3" aria-busy="true"><div className="h-8 w-2/3 animate-pulse rounded-lg bg-muted" /><div className="h-24 animate-pulse rounded-xl bg-muted" /><div className="h-24 animate-pulse rounded-xl bg-muted" /></div>}>
        <CompanyHistory params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CompanyHistory({
  params,
  searchParams,
}: {
  params: Promise<{ idk: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const idk = safeDecode((await params).idk);
  const saved = (await searchParams).saved === "1";
  const { supabase, viewer } = await requireViewer(`/companies/${encodeURIComponent(idk)}`);
  if (!supabase || !viewer) return <Notice>База не подключена.</Notice>;

  const [company, history, me] = await Promise.all([
    getCompany(idk),
    getCompanyHistory(supabase, idk),
    getMyMember(supabase, viewer.id),
  ]);
  if (company.error !== null) return <Notice>{company.error}</Notice>;
  if (!company.data)
    return (
      <div className="mt-6">
        <Notice>Компания с № ИДК «{idk}» не найдена.</Notice>
      </div>
    );
  if (history.error !== null) return <Notice>{history.error}</Notice>;

  const c = company.data;
  const canRecord = me.error === null && me.data !== null;

  return (
    <>
      {saved && (
        <div role="status" className="mt-4 rounded-lg bg-accent p-3 text-sm font-medium text-accent-foreground">
          Договорённость записана.
        </div>
      )}
      <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{c.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {c.city} · ИДК <span className="tabular-nums">{c.idk}</span>
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {canRecord ? (
          <Button asChild className="h-11">
            <Link href={`/companies/${encodeURIComponent(c.idk)}/agreements/new`}>
              <Plus className="size-4" aria-hidden />
              Записать договорённость
            </Link>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">Записывать могут только участники команды: ваш аккаунт не связан с участником.</p>
        )}
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">История договорённостей</h2>
      {history.data.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Касаний пока нет.</div>
      ) : (
        <ol className="grid gap-3">
          {history.data.map((t) => (
            <li key={t.id} className="rounded-xl bg-card p-4 shadow-soft ring-1 ring-border">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold tabular-nums">{formatDay(t.touched_on)}</p>
                <DecisionBadge touch={t} />
              </div>
              <p className="mt-2 font-medium">{t.agreement}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Следующий шаг: {t.next_step} (до {formatDay(t.next_step_date)})
              </p>
              <dl className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                <div>
                  <dt className="inline">Говорил: </dt>
                  <dd className="inline text-foreground">{t.who}</dd>
                </div>
                <div>
                  <dt className="inline">Записал: </dt>
                  <dd className="inline text-foreground">{t.recorded_by ?? "неизвестно"}</dd>
                </div>
              </dl>
              {t.decision && (
                <Link href={`/decisions/${t.id}`} className="mt-3 inline-flex h-9 items-center text-sm font-medium text-primary hover:underline">
                  Открыть решение
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
