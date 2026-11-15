import { AlertTriangle, Info } from "lucide-react";

import { cn } from "@/lib/utils";

// Сообщение на экране: ошибка (тёмная рамка) или спокойная подсказка.
export function Notice({ children, tone = "error" }: { children: React.ReactNode; tone?: "error" | "calm" }) {
  const Icon = tone === "error" ? AlertTriangle : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2 rounded-xl p-4 text-sm",
        tone === "error" ? "border-2 border-foreground font-medium" : "border bg-muted"
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
