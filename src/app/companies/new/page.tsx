import { Suspense } from "react";
import { connection } from "next/server";

import { createCompany } from "@/app/actions";
import { CompanyForm } from "@/components/company-form";
import { FormPage } from "@/components/form-page";
import { Notice } from "@/components/notice";
import { requireViewer } from "@/lib/auth";
import { getTeamMembers } from "@/lib/queries";

export default function NewCompanyPage() {
  return (
    <FormPage title="Новая компания">
      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <NewCompanyForm />
      </Suspense>
    </FormPage>
  );
}

async function NewCompanyForm() {
  await connection();
  await requireViewer("/companies/new");
  const team = await getTeamMembers();
  if (team.error !== null) return <Notice>{team.error}</Notice>;

  return <CompanyForm action={createCompany} team={team.data} submitLabel="Добавить компанию" />;
}
