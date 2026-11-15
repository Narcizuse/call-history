import { AlertTriangle, CalendarClock, MessageSquare, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  STATUS_LABEL,
  daysBetween,
  displayStatus,
  type Company,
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
        <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-0.5 text-[15px] leading-snug">{children}</dd>
      </div>
    </div>
  );
}

export function CompanyCard({ company, today }: { company: Company; today: string }) {
  const status = displayStatus(company, today);
  const isOverdue = status === "overdue";

  return (
    <Card
      className={cn(
        "gap-4",
        // Просроченные — с рамкой цвета текста, чтобы бросались в глаза
        isOverdue && "border-foreground"
      )}
    >
      <CardHeader>
        <CardTitle className="text-lg">{company.name}</CardTitle>
        <CardAction>
          <Badge variant={BADGE_VARIANT[status]}>
            {isOverdue && <AlertTriangle aria-hidden />}
            {STATUS_LABEL[status]}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        <dl className="grid gap-3.5">
          <Row icon={MessageSquare} label="Последнее касание">
            <span className="font-medium">{formatDate(company.lastTouch.date)}</span>
            {" · "}
            {company.lastTouch.who}
            <span className="block text-muted-foreground">{company.lastTouch.summary}</span>
          </Row>

          <Row icon={CalendarClock} label="Следующий шаг">
            {company.nextStep.action}
            <span className={cn("block", isOverdue ? "font-semibold" : "text-muted-foreground")}>
              {formatDate(company.nextStep.date)} — {relativeDue(today, company.nextStep.date)}
            </span>
          </Row>

          <Row icon={ShieldCheck} label="Подтверждено">
            {company.confirmedBy ? (
              <span className="font-medium text-primary">{company.confirmedBy}</span>
            ) : (
              <span className="text-muted-foreground">никем</span>
            )}
          </Row>
        </dl>
      </CardContent>
    </Card>
  );
}
