import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Plus } from "lucide-react";

import { CompanyCard } from "@/components/company-card";
import { Notice } from "@/components/notice";
import { RemindersButton } from "@/components/reminders-button";
import { Button } from "@/components/ui/button";
import { STATUS_LABEL, displayStatus, sortForScreen, todayISO, type DisplayStatus } from "@/lib/companies";
import { requireViewer } from "@/lib/auth";
import { getCompanyList } from "@/lib/queries";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">История компании перед звонком</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Тёплые компании</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Переговоры с участием руководителя и учредителя.
          </p>
        </div>
        <Button asChild>
          <Link href="/companies/new">
            <Plus aria-hidden />
            Добавить компанию
          </Link>
        </Button>
      </header>

      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <CompanyList />
      </Suspense>
    </main>
  );
}

// Данные и «сегодня» берутся при каждом открытии страницы, а не один раз при сборке —
// поэтому сначала connection() (так требует Next.js 16 с Cache Components).
async function CompanyList() {
  await connection();
  const { viewer } = await requireViewer("/"); // не вошёл — на /login
  const canDelete = viewer?.role === "admin"; // кнопка «Удалить» — только у admin
  const { data, error } = await getCompanyList();
  if (error !== null) return <Notice>{error}</Notice>;

  if (data.length === 0)
    return <Notice tone="calm">Компаний пока нет. Нажмите «Добавить компанию».</Notice>;

  const today = todayISO();
  const companies = sortForScreen(data, today);
  const counts = companies.reduce(
    (acc, c) => {
      acc[displayStatus(c, today)] += 1;
      return acc;
    },
    { overdue: 0, hot: 0, in_work: 0 } as Record<DisplayStatus, number>
  );

  return (
    <>
      {canDelete && ( // admin — решает сервер (requireViewer выше); у user кнопки нет
        <div className="mb-4">
          <RemindersButton />
        </div>
      )}
      <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {(["overdue", "hot", "in_work"] as const).map((s) => (
          <span key={s}>
            <span className="text-muted-foreground">{STATUS_LABEL[s]}:</span>{" "}
            <span className="font-semibold">{counts[s]}</span>
          </span>
        ))}
      </p>

      <ul className="grid gap-3">
        {companies.map((company) => (
          <li key={company.idk}>
            <CompanyCard company={company} today={today} canDelete={canDelete} />
          </li>
        ))}
      </ul>
    </>
  );
}
