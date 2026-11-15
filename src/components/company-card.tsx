import Link from "next/link";
import { AlertTriangle, CalendarClock, MessageSquare, Pencil, ShieldCheck, UserRound } from "lucide-react";

import { DeleteCompanyButton } from "@/components/delete-company-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  STATUS_LABEL,
  daysBetween,
  displayStatus,
  type CompanyListItem,
  type DisplayStatus,
} from "@/lib/companies";
import { cn } from "@/lib/utils";

// Вид бейджа для каждого статуса — только варианты из токенов темы.
const BADGE_VARIANT: Record<DisplayStatus, "default" | "secondary" | "inverse"> = {
  hot: "default", // заливка фирменным цветом
  in_work: "secondary", // светлая подложка фирменного цвета
  overdue: "inverse", // тёмная заливка цветом текста — заметнее всего
};

function formatDate(isoDate: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** «сегодня», «завтра», «через 3 дня», «просрочено на 2 дня». */
function relativeDue(today: string, date: string) {
  const diff = daysBetween(today, date);
  if (diff === 0) return "сегодня";
  if (diff === 1) return "завтра";
  if (diff > 1) return `через ${diff} ${plural(diff, "день", "дня", "дней")}`;
  const late = -diff;
  return `просрочено на ${late} ${plural(late, "день", "дня", "дней")}`;
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 text-[15px] leading-snug">{children}</dd>
      </div>
    </div>
  );
}

export function CompanyCard({
  company,
  today,
  canDelete,
}: {
  company: CompanyListItem;
  today: string;
  canDelete: boolean; // решает сервер по роли; у user кнопки нет
}) {
  const status = displayStatus(company, today);
  const isOverdue = status === "overdue";
  const touch = company.lastTouch;

  return (
    <Card className={cn("gap-4", isOverdue && "border-foreground")}>
      <CardHeader>
        <CardTitle className="text-lg">{company.name}</CardTitle>
        <CardDescription>
          {company.city} · ИДК {company.idk}
        </CardDescription>
        <CardAction>
          <Badge variant={BADGE_VARIANT[status]}>
            {isOverdue && <AlertTriangle aria-hidden />}
            {STATUS_LABEL[status]}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        <dl className="grid gap-3.5">
          <Row icon={UserRound} label="Ответственный">
            {company.responsible}
          </Row>

          {touch ? (
            <>
              <Row icon={MessageSquare} label="Последнее касание">
                <span className="font-medium">{formatDate(touch.touched_on)}</span>
                {" · "}
                {touch.who}
                <span className="block text-muted-foreground">{touch.agreement}</span>
              </Row>

              <Row icon={CalendarClock} label="Следующий шаг">
                {touch.next_step}
                <span className={cn("block", isOverdue ? "font-semibold" : "text-muted-foreground")}>
                  {formatDate(touch.next_step_date)} — {relativeDue(today, touch.next_step_date)}
                </span>
              </Row>

              <Row icon={ShieldCheck} label="Подтверждено">
                {touch.confirmed_by ? (
                  <span className="font-medium text-primary">{touch.confirmed_by}</span>
                ) : (
                  <span className="text-muted-foreground">никем</span>
                )}
              </Row>
            </>
          ) : (
            <Row icon={MessageSquare} label="Последнее касание">
              <span className="text-muted-foreground">Касаний пока нет</span>
            </Row>
          )}
        </dl>
      </CardContent>

      <CardFooter className="flex-wrap gap-2 border-t pt-4">
        <Button variant="outline" size="sm" asChild>
          <Link href={`/companies/${encodeURIComponent(company.idk)}/edit`}>
            <Pencil aria-hidden />
            Изменить
          </Link>
        </Button>
        {canDelete && <DeleteCompanyButton idk={company.idk} name={company.name} />}
      </CardFooter>
    </Card>
  );
}
