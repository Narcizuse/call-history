import { cn } from "@/lib/utils";

/** Логотип «Pulse»: слово + живая точка, которая медленно «бьётся», как сердце. */
export function PulseLogo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold tracking-tight text-foreground",
        size === "lg" ? "text-2xl" : "text-base",
        className
      )}
    >
      <span className={cn("relative inline-flex", size === "lg" ? "size-3" : "size-2.5")} aria-hidden>
        <span className="absolute inset-0 rounded-full bg-primary animate-pulse-dot" />
        <span className="relative inline-flex size-full rounded-full bg-primary" />
      </span>
      Pulse
    </span>
  );
}
