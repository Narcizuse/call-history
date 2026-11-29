// Компании и касания: типы и расчёт статуса для экрана.
// Модель данных описана в docs/data-model.md

/** Статус, который ставит человек. «Просрочена» не хранится — она вычисляется. */
export type CompanyStatus = "hot" | "in_work";

/** Статус, который видно на экране. */
export type DisplayStatus = CompanyStatus | "overdue";

export type TeamMember = { id: string; name: string };

export type Touch = {
  touched_on: string; // ГГГГ-ММ-ДД
  created_at: string;
  agreement: string;
  next_step: string;
  next_step_date: string; // ГГГГ-ММ-ДД
  who: string;
  confirmed_by: string | null;
};

/** Компания для главного экрана: только то, что там показывается. */
export type CompanyListItem = {
  idk: string;
  name: string;
  city: string;
  status: CompanyStatus;
  responsible: string;
  touchCount: number;
  pendingDeciders: string[]; // кто должен решить ждущие договорённости (пусто — ждущих нет)
  lastTouch: Touch | null;
};

/** Все поля компании — для формы изменения. */
export type Company = {
  idk: string;
  name: string;
  district: string;
  city: string;
  bin: string | null;
  reception_phone: string | null;
  email: string | null;
  website: string | null;
  lpr_name: string | null;
  lpr_position: string | null;
  status: CompanyStatus;
  responsible_id: string;
};

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  hot: "горячая",
  in_work: "в работе",
  overdue: "просрочена",
};

// Часовой пояс команды: «сегодня» считается по нему, а не по серверу.
export const TIME_ZONE = "Asia/Almaty";

/** Сегодняшняя дата в часовом поясе команды, в виде ГГГГ-ММ-ДД. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

/** Сколько дней от `from` до `to` (отрицательное — `to` в прошлом). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Последнее касание — самое позднее по дате, при равной дате — записанное позже. */
export function latestTouch(touches: Touch[]): Touch | null {
  return (
    [...touches].sort(
      (a, b) =>
        b.touched_on.localeCompare(a.touched_on) || b.created_at.localeCompare(a.created_at)
    )[0] ?? null
  );
}

/** Просрочена = прошла дата следующего шага из последнего касания, независимо от статуса. */
export function displayStatus(company: CompanyListItem, today: string): DisplayStatus {
  if (company.lastTouch && company.lastTouch.next_step_date < today) return "overdue";
  return company.status;
}

const STATUS_ORDER: Record<DisplayStatus, number> = { overdue: 0, hot: 1, in_work: 2 };

/** Порядок на экране: просроченные → горячие → в работе; внутри — по дате следующего шага. */
export function sortForScreen(companies: CompanyListItem[], today: string): CompanyListItem[] {
  const stepDate = (c: CompanyListItem) => c.lastTouch?.next_step_date ?? "9999-12-31";
  return [...companies].sort(
    (a, b) =>
      STATUS_ORDER[displayStatus(a, today)] - STATUS_ORDER[displayStatus(b, today)] ||
      stepDate(a).localeCompare(stepDate(b)) ||
      a.name.localeCompare(b.name, "ru")
  );
}
