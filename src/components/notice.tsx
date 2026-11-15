import { AlertTriangle, Info } from "lucide-react";

import { cn } from "@/lib/utils";

// Сообщение на экране: ошибка (мягкий коралл) или спокойная подсказка.
export function Notice({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "calm" }) {
  const Icon = tone === "error" ? AlertTriangle : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-lg p-3.5 text-sm",
        tone === "error" ? "bg-overdue-soft font-medium text-overdue" : "bg-muted text-muted-foreground"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
