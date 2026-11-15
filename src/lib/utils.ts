import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Склеивает CSS-классы Tailwind и убирает конфликтующие (нужно компонентам shadcn/ui)
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
