import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";

import { signOut } from "@/app/auth-actions";
import { Avatar } from "@/components/avatar";
import { PulseLogo } from "@/components/pulse-logo";
import { countPendingFor, getMyMember } from "@/lib/agreement-queries";
import { ROLE_LABEL, getViewer } from "@/lib/auth";
import { cn } from "@/lib/utils";

// Шапка: логотип с пульсом, аккаунт, роль, «Выйти». Невошедшим не показывается.
export async function SiteHeader() {
  const { supabase, viewer } = await getViewer();
  if (!viewer) return null;
  // Сколько договорённостей ждёт решения этого человека (если его аккаунт связан с участником)
  const me = supabase ? await getMyMember(supabase, viewer.id) : null;
  const waiting = supabase && me?.data ? await countPendingFor(supabase, me.data.id) : 0;
  const label = viewer.email ?? "Аккаунт";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-2 px-4">
        <Link href="/" className="-ml-2 inline-flex h-11 items-center rounded-lg px-2" aria-label="RG Energy Pulse — на главную">
          <Image src="/rg-energy-mark.png" alt="RG Energy" width={28} height={28} className="mr-2 size-7" priority />
          <PulseLogo />
        </Link>
        <div className="flex-1" />
        {me?.data && (
          <Link
            href="/decisions"
            className="inline-flex h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <span className="hidden sm:inline">Ждут моего решения</span>
            <span className="sm:hidden">Решения</span>
            {waiting > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                {waiting}
              </span>
            )}
          </Link>
        )}
        <Link
          href="/account"
          className="inline-flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Avatar name={label} />
          <span className="hidden max-w-48 truncate sm:inline">{label}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              viewer.role === "admin" ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"
            )}
          >
            {ROLE_LABEL[viewer.role]}
          </span>
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">Выйти</span>
            <span className="sr-only sm:hidden">Выйти</span>
          </button>
        </form>
      </div>
    </header>
  );
}
