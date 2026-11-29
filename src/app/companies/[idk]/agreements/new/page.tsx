import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";

import { recordAgreement } from "@/app/agreement-actions";
import { AgreementForm } from "@/components/agreement-form";
import { Notice } from "@/components/notice";
import { getMembers, getMyMember } from "@/lib/agreement-queries";
import { requireViewer } from "@/lib/auth";
import { todayISO } from "@/lib/companies";
import { getCompany } from "@/lib/queries";

export default function NewAgreementPage({ params }: PageProps<"/companies/[idk]/agreements/new">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <NewAgreement params={params} />
      </Suspense>
    </main>
  );
}

async function NewAgreement({ params }: { params: Promise<{ idk: string }> }) {
  await connection();
  const idk = safeDecode((await params).idk);
  const back = `/companies/${encodeURIComponent(idk)}`;
  const { supabase, viewer } = await requireViewer(`${back}/agreements/new`);
  if (!supabase || !viewer) return <Notice>База не подключена.</Notice>;

  const [company, me, team] = await Promise.all([getCompany(idk), getMyMember(supabase, viewer.id), getMembers(supabase)]);

  return (
    <>
      <Link href={back} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        К компании
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Записать договорённость</h1>
      {company.data && <p className="mt-1 mb-5 text-muted-foreground">{company.data.name}. Записать можно только один раз: повторно отправить то же нельзя.</p>}

      {company.error !== null ? (
        <Notice>{company.error}</Notice>
      ) : !company.data ? (
        <Notice>Компания с № ИДК «{idk}» не найдена.</Notice>
      ) : me.error !== null ? (
        <Notice>{me.error}</Notice>
      ) : team.error !== null ? (
        <Notice>{team.error}</Notice>
      ) : !me.data ? (
        <Notice>Записывать могут только участники команды: ваш аккаунт не связан с участником.</Notice>
      ) : (
        <AgreementForm action={recordAgreement} companyIdk={idk} team={team.data} me={me.data} today={todayISO()} />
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
