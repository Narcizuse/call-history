"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { AlarmClock, Flame, Layers, PartyPopper, Plus, Search, SearchX, X } from "lucide-react";

import { useToast } from "@/components/motion-provider";
import { RemindersButton } from "@/components/reminders-button";
import { cn } from "@/lib/utils";
import { CompanyCard } from "./company-card";
import type { DashboardCompany, Filter } from "./types";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

// Каскад при открытии: список ждёт шапку и метрики, затем карточки по одной через 50 мс.
// Карточки, появившиеся позже (смена фильтра), выезжают сразу — без задержки.
const LIST = {
  hidden: {},
  show: { transition: { delayChildren: 0.2, staggerChildren: 0.05 } },
};
const ITEM = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.15 } },
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Все" },
  { id: "overdue", label: "Просрочено" },
  { id: "hot", label: "Горячие" },
  { id: "in_work", label: "В работе" },
];

export function Dashboard({
  companies,
  greeting,
  dateLabel,
  canDelete,
}: {
  companies: DashboardCompany[];
  greeting: string;
  dateLabel: string;
  canDelete: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const counts = useMemo(
    () => ({
      overdue: companies.filter((c) => c.status === "overdue").length,
      hot: companies.filter((c) => c.status === "hot").length,
      in_work: companies.filter((c) => c.status === "in_work").length,
    }),
    [companies]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("ru");
    return companies.filter(
      (c) =>
        (filter === "all" || c.status === filter) &&
        (!q || `${c.name} ${c.city} ${c.idk}`.toLocaleLowerCase("ru").includes(q))
    );
  }, [companies, filter, query]);

  return (
    <>
      <ToastFromUrl />

      {/* 1. Шапка: приветствие и дата */}
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_OUT }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{dateLabel}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{greeting}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Что горит и кому звонить сегодня.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDelete && <RemindersButton />}
          <Link
            href="/companies/new"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft transition-[transform,box-shadow] hover:shadow-lift active:scale-[0.98]"
          >
            <Plus className="size-4" aria-hidden />
            Добавить компанию
          </Link>
        </div>
      </motion.header>

      {/* 2. «Сегодня»: три метрики; клик — фильтр */}
      <section aria-label="Сегодня" className="mt-6">
        <div className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
          <Metric
            index={0}
            label="Просрочено"
            hint="шаг не сделан вовремя"
            value={counts.overdue}
            icon={AlarmClock}
            tone="overdue"
            active={filter === "overdue"}
            onClick={() => setFilter(filter === "overdue" ? "all" : "overdue")}
          />
          <Metric
            index={1}
            label="Горячие"
            hint="идёт к договору"
            value={counts.hot}
            icon={Flame}
            tone="hot"
            active={filter === "hot"}
            onClick={() => setFilter(filter === "hot" ? "all" : "hot")}
          />
          <Metric
            index={2}
            label="В работе"
            hint="остальные тёплые"
            value={counts.in_work}
            icon={Layers}
            tone="calm"
            active={filter === "in_work"}
            onClick={() => setFilter(filter === "in_work" ? "all" : "in_work")}
          />
        </div>
      </section>

      {/* 3. Фильтры-чипы и поиск — всё на месте, без запросов к базе */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15, ease: EASE_OUT }}
        className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div role="tablist" aria-label="Фильтр" className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {FILTERS.map((f) => {
            const n = f.id === "all" ? companies.length : counts[f.id];
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors sm:h-9",
                  active ? "text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {active && (
                  <motion.span layoutId="chip" className="absolute inset-0 rounded-full bg-primary" aria-hidden />
                )}
                <span className="relative">{f.label}</span>
                <span className={cn("relative tabular-nums", active ? "opacity-80" : "opacity-60")}>{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative block sm:w-64">
          <span className="sr-only">Поиск по названию</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск: название, город, ИДК"
            className="h-11 w-full rounded-lg border border-input bg-card pl-9 pr-9 text-base shadow-soft outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20 sm:h-9 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Очистить поиск"
              className="absolute right-1 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground sm:size-7"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </label>
      </motion.div>

      {/* 4. Список: при смене фильтра карточки плавно перестраиваются */}
      <motion.ul
        layout
        variants={LIST}
        initial="hidden"
        animate="show"
        className="mt-4 grid gap-3"
        aria-live="polite"
      >
        <AnimatePresence mode="popLayout">
          {visible.map((c) => (
            <motion.li key={c.idk} layout variants={ITEM} exit="exit" whileHover={{ y: -2 }}>
              <CompanyCard company={c} canDelete={canDelete} />
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>

      {/* 5. Пустое состояние */}
      <AnimatePresence>
        {visible.length === 0 && (
          <motion.div
            key="empty"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-2 flex flex-col items-center rounded-xl border border-dashed border-input px-6 py-12 text-center"
          >
            <EmptyState filter={filter} query={query} total={companies.length} />
            {(filter !== "all" || query) && (
              <button
                onClick={() => {
                  setFilter("all");
                  setQuery("");
                }}
                className="mt-4 inline-flex h-11 items-center rounded-lg px-4 text-sm font-medium text-primary hover:bg-accent"
              >
                Показать все компании
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function EmptyState({ filter, query, total }: { filter: Filter; query: string; total: number }) {
  const happy = !query && filter === "overdue";
  const Icon = happy ? PartyPopper : SearchX;
  const title =
    total === 0
      ? "Компаний пока нет"
      : happy
        ? "Ничего не просрочено"
        : query
          ? "Ничего не нашлось"
          : "Здесь пока пусто";
  const text =
    total === 0
      ? "Добавьте первую тёплую компанию — и здесь появится пульс переговоров."
      : happy
        ? "Все следующие шаги в срок. Можно выдохнуть."
        : query
          ? `По запросу «${query}» компаний нет. Проверьте написание.`
          : "В этом статусе компаний нет.";
  return (
    <>
      <span className={cn("flex size-14 items-center justify-center rounded-2xl", happy ? "bg-accent text-primary" : "bg-muted text-muted-foreground")}>
        <Icon className="size-7" aria-hidden />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{text}</p>
    </>
  );
}

/** Карточка-метрика: цифра «досчитывается» от 0 за 600 мс; клик — фильтр. */
function Metric({
  index,
  label,
  hint,
  value,
  icon: Icon,
  tone,
  active,
  onClick,
}: {
  index: number;
  label: string;
  hint: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: "overdue" | "hot" | "calm";
  active: boolean;
  onClick: () => void;
}) {
  const reduce = useReducedMotion();
  const [counted, setCounted] = useState(0);
  const shown = reduce ? value : counted; // «без анимации» — сразу итоговое число

  useEffect(() => {
    if (reduce) return;
    const controls = animate(0, value, {
      duration: 0.6,
      delay: 0.08 + index * 0.05,
      ease: EASE_OUT,
      onUpdate: (v) => setCounted(Math.round(v)),
    });
    return () => controls.stop();
  }, [value, reduce, index]);

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.08 + index * 0.05, ease: EASE_OUT }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        "relative min-h-[104px] w-[44%] min-w-[156px] shrink-0 snap-start overflow-hidden rounded-xl bg-card p-4 text-left shadow-soft ring-1 transition-shadow hover:shadow-lift sm:w-auto",
        active ? "ring-2 ring-primary" : "ring-border"
      )}
    >
      <span className="flex items-center justify-between text-sm font-medium text-muted-foreground">
        {label}
        <span
          className={cn(
            "flex size-8 items-center justify-center rounded-lg",
            tone === "overdue" && "bg-overdue-soft text-overdue",
            tone === "hot" && "bg-hot-soft text-hot-strong",
            tone === "calm" && "bg-muted text-muted-foreground"
          )}
        >
          <Icon className="size-4" />
        </span>
      </span>
      <span
        className={cn(
          "mt-2 block text-4xl font-semibold leading-none tracking-tight tabular-nums",
          tone === "overdue" && value > 0 ? "text-overdue" : "text-foreground"
        )}
      >
        {shown}
      </span>
      <span className="mt-1.5 block text-xs text-muted-foreground">{hint}</span>
    </motion.button>
  );
}

/** Тост после сохранения: форма возвращает на главную с ?toast=… */
function ToastFromUrl() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const kind = params.get("toast");
  useEffect(() => {
    if (!kind) return;
    toast(kind === "created" ? "Компания добавлена" : "Изменения сохранены");
    router.replace("/", { scroll: false });
  }, [kind, toast, router]);
  return null;
}
