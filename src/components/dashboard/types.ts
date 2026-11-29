import type { DisplayStatus } from "@/lib/companies";

/** Компания для экрана — всё уже посчитано на сервере (по Алматы), браузер только показывает. */
export type DashboardCompany = {
  idk: string;
  name: string;
  city: string;
  status: DisplayStatus;
  responsible: string;
  lastTouch: { daysAgo: number; who: string; agreement: string } | null;
  nextStep: { action: string; dateLabel: string; daysLeft: number } | null;
  confirmedBy: string | null;
  pendingDeciders: string[];
};

export type Filter = "all" | DisplayStatus;
