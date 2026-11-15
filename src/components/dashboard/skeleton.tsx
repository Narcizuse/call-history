import { cn } from "@/lib/utils";

const Bar = ({ className }: { className?: string }) => (
  <span className={cn("block rounded-md bg-muted animate-shimmer", className)} />
);

/** Скелетон главного экрана — вместо пустоты, пока грузятся данные. */
export function DashboardSkeleton() {
  return (
    <div aria-hidden className="select-none">
      <Bar className="h-4 w-32" />
      <Bar className="mt-2 h-8 w-64" />
      <Bar className="mt-2 h-4 w-48" />
      <div className="-mx-4 mt-6 flex gap-3 overflow-hidden px-4 sm:grid sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[104px] w-[44%] min-w-[156px] shrink-0 rounded-xl bg-card p-4 shadow-soft ring-1 ring-border sm:w-auto">
            <Bar className="h-4 w-20" />
            <Bar className="mt-3 h-8 w-10" />
          </div>
        ))}
      </div>
      <Bar className="mt-6 h-9 w-full sm:w-80" />
      <div className="mt-4 grid gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl bg-card p-5 shadow-soft ring-1 ring-border">
            <div className="flex justify-between">
              <Bar className="h-5 w-56" />
              <Bar className="h-6 w-20 rounded-full" />
            </div>
            <Bar className="mt-5 h-4 w-3/4" />
            <Bar className="mt-3 h-4 w-1/2" />
          </div>
        ))}
      </div>
      <span className="sr-only">Загрузка…</span>
    </div>
  );
}
