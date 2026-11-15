import { cn } from "@/lib/utils";

/** «Менеджер Б» → «МБ», «anna.test@example.com» → «AN». */
export function initials(name: string) {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Круглый аватар с инициалами — цвет из бренда, без картинок. */
export function Avatar({ name, size = "sm", className }: { name: string; size?: "sm" | "lg"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-accent font-semibold text-accent-foreground ring-1 ring-border",
        size === "lg" ? "size-14 text-lg" : "size-6 text-[10px]",
        className
      )}
    >
      {initials(name)}
    </span>
  );
}
