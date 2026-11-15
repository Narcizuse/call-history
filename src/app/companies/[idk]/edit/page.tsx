import { Suspense } from "react";

import { updateCompany } from "@/app/actions";
import { CompanyForm } from "@/components/company-form";
import { FormPage } from "@/components/form-page";
import { Notice } from "@/components/notice";
import { requireViewer } from "@/lib/auth";
import { getCompany, getTeamMembers } from "@/lib/queries";

export default function EditCompanyPage({ params }: PageProps<"/companies/[idk]/edit">) {
  return (
    <FormPage title="Изменить компанию">
      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <EditCompanyForm params={params} />
      </Suspense>
    </FormPage>
  );
}

async function EditCompanyForm({ params }: { params: Promise<{ idk: string }> }) {
  const { idk: raw } = await params;
  const idk = safeDecode(raw);
  await requireViewer(`/companies/${encodeURIComponent(idk)}/edit`);

  const [company, team] = await Promise.all([getCompany(idk), getTeamMembers()]);
  if (company.error !== null) return <Notice>{company.error}</Notice>;
  if (team.error !== null) return <Notice>{team.error}</Notice>;
  if (!company.data) return <Notice>Компания с № ИДК «{idk}» не найдена — возможно, её уже удалили.</Notice>;

  return (
    <CompanyForm action={updateCompany} company={company.data} team={team.data} submitLabel="Сохранить" />
  );
}

// № ИДК может содержать кириллицу — в адресе она закодирована
function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
