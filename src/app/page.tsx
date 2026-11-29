import { Suspense } from "react";
import { connection } from "next/server";

import { Dashboard } from "@/components/dashboard/dashboard";
import { DashboardSkeleton } from "@/components/dashboard/skeleton";
import type { DashboardCompany } from "@/components/dashboard/types";
import { Notice } from "@/components/notice";
import { TIME_ZONE, daysBetween, displayStatus, sortForScreen, todayISO } from "@/lib/companies";
import { requireViewer } from "@/lib/auth";
import { getCompanyList } from "@/lib/queries";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <Suspense fallback={<DashboardSkeleton />}>
        <CompanyList />
      </Suspense>
    </main>
  );
}

/** «Доброе утро / день / вечер / ночи» — по часам Алматы. */
function greetingFor(now: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: TIME_ZONE }).format(now));
  if (hour >= 5 && hour < 12) return "Доброе утро";
  if (hour >= 12 && hour < 18) return "Добрый день";
  if (hour >= 18 && hour < 23) return "Добрый вечер";
  return "Доброй ночи";
}

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`)
  );

// Данные и «сегодня» берутся при каждом открытии страницы, а не один раз при сборке —
// поэтому сначала connection() (так требует Next.js 16 с Cache Components).
async function CompanyList() {
  await connection();
  const { viewer } = await requireViewer("/"); // не вошёл — на /login
  const canDelete = viewer?.role === "admin"; // кнопка «Удалить» и рассылка — только у admin
  const { data, error } = await getCompanyList();
  if (error !== null) return <Notice>{error}</Notice>;

  const now = new Date();
  const today = todayISO(now);

  // Имя для приветствия: из профиля Google, если есть; иначе без имени
  const meta = (viewer?.user.user_metadata ?? {}) as { full_name?: string; name?: string };
  const firstName = (meta.full_name ?? meta.name ?? "").trim().split(/\s+/)[0];
  const greeting = firstName ? `${greetingFor(now)}, ${firstName}` : greetingFor(now);
  const weekdayDate = new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TIME_ZONE,
  }).format(now);

  const companies: DashboardCompany[] = sortForScreen(data, today).map((c) => ({
    idk: c.idk,
    name: c.name,
    city: c.city,
    status: displayStatus(c, today),
    responsible: c.responsible,
    lastTouch: c.lastTouch
      ? { daysAgo: daysBetween(c.lastTouch.touched_on, today), who: c.lastTouch.who, agreement: c.lastTouch.agreement }
      : null,
    nextStep: c.lastTouch
      ? {
          action: c.lastTouch.next_step,
          dateLabel: dateLabel(c.lastTouch.next_step_date),
          daysLeft: daysBetween(today, c.lastTouch.next_step_date),
        }
      : null,
    confirmedBy: c.lastTouch?.confirmed_by ?? null,
    pendingDeciders: c.pendingDeciders,
  }));

  return <Dashboard companies={companies} greeting={greeting} dateLabel={weekdayDate} canDelete={canDelete} />;
}
