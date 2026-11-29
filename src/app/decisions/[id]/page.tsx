import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";

import { decideAgreement } from "@/app/agreement-actions";
import { DecisionBadge } from "@/components/decision-badge";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { getAgreement, getMyMember, getPendingFor } from "@/lib/agreement-queries";
import { DECIDE_MESSAGE, formatDay, type DecideOutcome } from "@/lib/agreements";
import { requireViewer } from "@/lib/auth";

export default function DecisionPage({ params, searchParams }: PageProps<"/decisions/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="grid gap-3" aria-busy="true"><div className="h-8 w-1/2 animate-pulse rounded-lg bg-muted" /><div className="h-40 animate-pulse rounded-xl bg-muted" /></div>}>
        <Decision params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Decision({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  const { id } = await params;
  const r = (await searchParams).r;
  const outcome = (typeof r === "string" ? r : null) as DecideOutcome | null;
  const { supabase, viewer } = await requireViewer(`/decisions/${id}`);
  if (!supabase || !viewer) return <Notice>База не подключена.</Notice>;

  const back = (
    <Link href="/decisions" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
      <ArrowLeft className="size-4" aria-hidden />
      Ждут моего решения
    </Link>
  );

  const [agreement, me] = await Promise.all([getAgreement(supabase, id), getMyMember(supabase, viewer.id)]);
  if (agreement.error !== null) return <>{back}<div className="mt-4"><Notice>{agreement.error}</Notice></div></>;
  if (!agreement.data)
    return (
      <>
        {back}
        <h1 className="mt-3 mb-4 text-2xl font-bold">Решение по договорённости</h1>
        <Notice>Договорённость не найдена.</Notice>
      </>
    );
  const t = agreement.data;
  if (me.error !== null) return <>{back}<div className="mt-4"><Notice>{me.error}</Notice></div></>;

  const iAmDecider = me.data !== null && t.decider_id === me.data.id;
  const canDecide = iAmDecider && t.decision === "pending";

  // Сколько ещё ждёт этого человека: для кнопки «Следующая договорённость»
  let nextId: string | null = null;
  if (iAmDecider && t.decision !== "pending" && me.data) {
    const rest = await getPendingFor(supabase, me.data.id);
    nextId = rest.error === null ? (rest.data[0]?.id ?? null) : null;
  }

  return (
    <>
      {back}
      <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Решение по договорённости</h1>
      <p className="mt-1 mb-5 text-muted-foreground">
        <Link href={`/companies/${encodeURIComponent(t.company_idk)}`} className="hover:underline">
          {t.company_name}
        </Link>
      </p>

      {outcome === "ok" && (
        <div role="status" className="mb-4 rounded-lg bg-accent p-3 text-sm font-medium text-accent-foreground">
          Решение записано. Изменить его нельзя.
        </div>
      )}
      {outcome && outcome !== "ok" && outcome in DECIDE_MESSAGE && (
        <div className="mb-4"><Notice>{DECIDE_MESSAGE[outcome as Exclude<DecideOutcome, "ok">]}</Notice></div>
      )}

      <dl className="grid gap-3 rounded-xl bg-card p-4 text-sm shadow-soft ring-1 ring-border sm:grid-cols-[9rem_1fr]">
        <Row label="Говорил" value={t.who} />
        <Row label="Записал" value={t.recorded_by ?? "неизвестно"} />
        <Row label="Дата" value={formatDay(t.touched_on)} />
        <Row label="Договорённость" value={t.agreement} />
        <Row label="Следующий шаг" value={`${t.next_step} (до ${formatDay(t.next_step_date)})`} />
        <Row label="Подтверждает" value={t.decider ?? "—"} />
        <dt className="text-muted-foreground">Статус</dt>
        <dd><DecisionBadge touch={t} /></dd>
      </dl>

      {t.decision === null && <div className="mt-4"><Notice tone="calm">У этой договорённости нет решающего: подтверждение не требуется.</Notice></div>}

      {canDecide && (
        <>
          <p className="mt-4 rounded-lg bg-hot-soft p-3 text-sm font-medium text-hot-strong">
            Решение одно и окончательное: подтвердить или отклонить можно только один раз.
          </p>
          <form action={decideAgreement} className="mt-4 flex flex-wrap gap-2">
            <input type="hidden" name="touch_id" value={t.id} />
            <Button type="submit" name="decision" value="confirmed" className="h-11">Подтвердить</Button>
            <Button type="submit" name="decision" value="rejected" variant="outline" className="h-11">Отклонить</Button>
          </form>
        </>
      )}

      {t.decision === "pending" && !iAmDecider && (
        <div className="mt-4"><Notice tone="calm">Решить должен: {t.decider}. У вас нет кнопок решения.</Notice></div>
      )}

      {t.decision && t.decision !== "pending" && (
        <>
          <p className="mt-4 rounded-lg bg-hot-soft p-3 text-sm font-medium text-hot-strong">Решение принято, дальше эта договорённость не меняется.</p>
          {iAmDecider && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button asChild className="h-11"><Link href="/decisions">К моим решениям</Link></Button>
              {nextId ? (
                <Button asChild variant="outline" className="h-11"><Link href={`/decisions/${nextId}`}>Следующая договорённость →</Link></Button>
              ) : (
                <span className="text-sm text-muted-foreground">Больше договорённостей, ждущих вашего решения, нет.</span>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </>
  );
}
