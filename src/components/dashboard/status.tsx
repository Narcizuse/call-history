import { cn } from "@/lib/utils";
import type { DisplayStatus } from "@/lib/companies";

export const STATUS_TEXT: Record<DisplayStatus, string> = {
  overdue: "Просрочена",
  hot: "Горячая",
  in_work: "В работе",
};

/** Цвет полосы слева у карточки */
export const STRIPE: Record<DisplayStatus, string> = {
  overdue: "bg-overdue",
  hot: "bg-hot",
  in_work: "bg-calm/50",
};

/** Бейдж статуса. «Просрочена» мягко «дышит». */
export function StatusBadge({ status }: { status: DisplayStatus }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold",
        status === "overdue" && "bg-overdue-soft text-overdue animate-breathe",
        status === "hot" && "bg-hot-soft text-hot-strong",
        status === "in_work" && "bg-muted text-muted-foreground"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          status === "overdue" && "bg-overdue",
          status === "hot" && "bg-hot-strong",
          status === "in_work" && "bg-calm"
        )}
      />
      {STATUS_TEXT[status]}
    </span>
  );
}

export function plural(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const dayWord = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

/** 0 → «сегодня», 1 → «вчера», 3 → «3 дня назад» */
export function agoText(days: number) {
  if (days <= 0) return "сегодня";
  if (days === 1) return "вчера";
  return `${dayWord(days)} назад`;
}

/** до шага: «сегодня», «завтра», «через 2 дня», «просрочено на 5 дней» */
export function dueText(daysLeft: number) {
  if (daysLeft === 0) return "сегодня";
  if (daysLeft === 1) return "завтра";
  if (daysLeft > 1) return `через ${dayWord(daysLeft)}`;
  return `просрочено на ${dayWord(-daysLeft)}`;
}
