// Тёплые компании: типы, тестовые данные и расчёт статуса.
// Данные пока не сохраняются — это вымышленный пример для главного экрана.

/** Статус, который ставит человек. «Просрочена» не ставится руками — она вычисляется. */
export type DealStage = "hot" | "in_work";

/** Статус, который видно на экране. */
export type DisplayStatus = "hot" | "in_work" | "overdue";

export type Company = {
  id: string;
  name: string;
  stage: DealStage;
  lastTouch: {
    date: string; // ГГГГ-ММ-ДД
    who: string; // кто говорил с компанией
    summary: string; // о чём договорились
  };
  nextStep: {
    date: string; // ГГГГ-ММ-ДД
    action: string;
  };
  confirmedBy: string | null; // кто подтвердил договорённость; null — никто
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

/** Дата, сдвинутая на N дней (работаем с датами без времени). */
export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Сколько дней от `from` до `to` (отрицательное — `to` в прошлом). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Просрочена = прошла дата следующего шага, независимо от статуса. */
export function displayStatus(company: Company, today: string): DisplayStatus {
  if (company.nextStep.date < today) return "overdue";
  return company.stage;
}

/** Порядок на экране: сначала просроченные, потом горячие, потом в работе; внутри — по дате шага. */
const STATUS_ORDER: Record<DisplayStatus, number> = { overdue: 0, hot: 1, in_work: 2 };

export function sortForScreen(companies: Company[], today: string): Company[] {
  return [...companies].sort(
    (a, b) =>
      STATUS_ORDER[displayStatus(a, today)] - STATUS_ORDER[displayStatus(b, today)] ||
      a.nextStep.date.localeCompare(b.nextStep.date)
  );
}

/**
 * Тестовые вымышленные компании. Даты заданы относительно сегодняшнего дня,
 * чтобы пример не «устаревал»: отрицательное число — дни назад, положительное — вперёд.
 */
export function getTestCompanies(today: string): Company[] {
  const day = (offset: number) => addDays(today, offset);

  return [
    {
      id: "1",
      name: "ТОО «Северный элеватор»",
      stage: "hot",
      lastTouch: {
        date: day(-1),
        who: "Учредитель",
        summary: "Личная встреча с главным энергетиком, согласовали техспеку на энергоаудит",
      },
      nextStep: { date: day(3), action: "Отправить проект договора" },
      confirmedBy: "Учредитель",
    },
    {
      id: "2",
      name: "АО «Степной кирпичный завод»",
      stage: "hot",
      lastTouch: {
        date: day(-6),
        who: "Руководитель",
        summary: "Обсудили квалификационные требования к госзакупке",
      },
      nextStep: { date: day(-2), action: "Прислать пакет документов для заявки" },
      confirmedBy: "Руководитель",
    },
    {
      id: "3",
      name: "ТОО «Тепло-Сервис Восток»",
      stage: "in_work",
      lastTouch: {
        date: day(-3),
        who: "Менеджер А",
        summary: "Приёмная приняла письмо с предложением энергоаудита",
      },
      nextStep: { date: day(2), action: "Перезвонить, узнать контакт главного инженера" },
      confirmedBy: null,
    },
    {
      id: "4",
      name: "ТОО «Ак-Жол Логистик»",
      stage: "in_work",
      lastTouch: {
        date: day(-12),
        who: "Менеджер Б",
        summary: "Директор просил вернуться после утверждения бюджета",
      },
      nextStep: { date: day(-5), action: "Позвонить директору по бюджету" },
      confirmedBy: null,
    },
    {
      id: "5",
      name: "АО «Мебельная фабрика Арна»",
      stage: "hot",
      lastTouch: {
        date: day(-2),
        who: "Руководитель",
        summary: "Встреча на объекте, договорились о сроках обследования",
      },
      nextStep: { date: day(0), action: "Согласовать дату выезда на обследование" },
      confirmedBy: "Учредитель",
    },
    {
      id: "6",
      name: "ТОО «Южный молочный комбинат»",
      stage: "in_work",
      lastTouch: {
        date: day(-4),
        who: "Менеджер А",
        summary: "Главный энергетик попросил КП на энергоаудит",
      },
      nextStep: { date: day(7), action: "Узнать, получили ли КП" },
      confirmedBy: null,
    },
  ];
}
