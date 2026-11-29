"use client";

import Link from "next/link";
import { CalendarClock, MessageSquare, MessagesSquare, Pencil, ShieldCheck } from "lucide-react";

import { Avatar } from "@/components/avatar";
import { DeleteCompanyButton } from "@/components/delete-company-button";
import { cn } from "@/lib/utils";
import { STRIPE, StatusBadge, agoText, dueText } from "./status";
import type { DashboardCompany } from "./types";

/** Карточка компании: что за компания, что горит, кто ответственный, что дальше. */
export function CompanyCard({ company, canDelete }: { company: DashboardCompany; canDelete: boolean }) {
  const { lastTouch, nextStep } = company;
  const late = nextStep !== null && nextStep.daysLeft < 0;

  return (
    <article className="group relative overflow-hidden rounded-xl bg-card shadow-soft ring-1 ring-border transition-shadow duration-300 hover:shadow-lift">
      {/* тонкая цветная полоса статуса */}
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", STRIPE[company.status])} />

      <div className="p-4 pl-5 sm:p-5 sm:pl-6">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold leading-snug text-balance">{company.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {company.city} · ИДК <span className="tabular-nums">{company.idk}</span>
            </p>
          </div>
          <StatusBadge status={company.status} />
        </header>

        {company.pendingDeciders.length > 0 && (
          <Link
            href={`/companies/${encodeURIComponent(company.idk)}`}
            className="mt-3 inline-flex min-h-8 items-center rounded-full bg-pending-soft px-3 text-xs font-semibold text-pending hover:underline"
          >
            ждёт решения: {company.pendingDeciders.join(", ")}
          </Link>
        )}

        <dl className="mt-4 grid gap-x-6 gap-y-3.5 text-sm sm:grid-cols-2">
          {/* Следующий шаг — главное, на всю ширину */}
          <div className="sm:col-span-2">
            <dt className="sr-only">Следующий шаг</dt>
            <dd className="flex items-start gap-2.5">
              <CalendarClock className={cn("mt-0.5 size-4 shrink-0", late ? "text-overdue" : "text-muted-foreground")} aria-hidden />
              {nextStep ? (
                <span className="min-w-0">
                  <span className="font-medium">{nextStep.action}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                    <span
                      className={cn(
                        "tabular-nums",
                        late ? "font-semibold text-overdue" : nextStep.daysLeft === 0 ? "font-semibold text-hot-strong" : "text-muted-foreground"
                      )}
                    >
                      {dueText(nextStep.daysLeft)}
                    </span>
                    <span className="text-muted-foreground">· до {nextStep.dateLabel}</span>
                  </span>
                </span>
              ) : (
                <span className="text-muted-foreground">Шага пока нет — касаний не было</span>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Последнее касание</dt>
            <dd className="mt-1 flex items-start gap-2.5">
              <MessageSquare className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              {lastTouch ? (
                <span className="min-w-0">
                  <span className="tabular-nums">{agoText(lastTouch.daysAgo)}</span> · {lastTouch.who}
                  <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{lastTouch.agreement}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">не было</span>
              )}
            </dd>
          </div>

          <div className="grid gap-3.5">
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Ответственный</dt>
              <dd className="mt-1 flex items-center gap-2">
                <Avatar name={company.responsible} />
                {company.responsible}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Подтвердил</dt>
              <dd className="mt-1 flex items-center gap-2">
                <ShieldCheck className={cn("size-4", company.confirmedBy ? "text-primary" : "text-muted-foreground")} aria-hidden />
                {company.confirmedBy ? (
                  <span className="font-medium text-accent-foreground">{company.confirmedBy}</span>
                ) : (
                  <span className="text-muted-foreground">никто</span>
                )}
              </dd>
            </div>
          </div>
        </dl>
      </div>

      <footer className="flex flex-wrap border-t border-border">
        <Link
          href={`/companies/${encodeURIComponent(company.idk)}`}
          className="flex h-11 flex-1 items-center justify-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <MessagesSquare className="size-4" aria-hidden />
          История
        </Link>
        <Link
          href={`/companies/${encodeURIComponent(company.idk)}/edit`}
          className="flex h-11 flex-1 items-center justify-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Pencil className="size-4" aria-hidden />
          Изменить
        </Link>
        {canDelete && <DeleteCompanyButton idk={company.idk} name={company.name} />}
      </footer>
    </article>
  );
}
