import { Suspense } from "react";
import { connection } from "next/server";

import { CompanyCard } from "@/components/company-card";
import {
  STATUS_LABEL,
  displayStatus,
  getTestCompanies,
  sortForScreen,
  todayISO,
  type DisplayStatus,
} from "@/lib/companies";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <header className="mb-5">
        <p className="text-sm font-medium text-primary">История компании перед звонком</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Тёплые компании</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Переговоры с участием руководителя и учредителя. Тестовые данные.
        </p>
      </header>

      <Suspense fallback={<p className="text-muted-foreground">Загрузка…</p>}>
        <CompanyList />
      </Suspense>
    </main>
  );
}

// «Сегодня» нужно считать при каждом открытии страницы, а не один раз при сборке —
// поэтому сначала connection() (так требует Next.js 16 с Cache Components).
async function CompanyList() {
  await connection();
  const today = todayISO();
  const companies = sortForScreen(getTestCompanies(today), today);

  const counts = companies.reduce(
    (acc, c) => {
      acc[displayStatus(c, today)] += 1;
      return acc;
    },
    { overdue: 0, hot: 0, in_work: 0 } as Record<DisplayStatus, number>
  );

  return (
    <>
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
          <li key={company.id}>
            <CompanyCard company={company} today={today} />
          </li>
        ))}
      </ul>
    </>
  );
}
