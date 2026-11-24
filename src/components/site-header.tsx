import Image from "next/image";
import Link from "next/link";
import { LogOut } from "lucide-react";

import { signOut } from "@/app/auth-actions";
import { Avatar } from "@/components/avatar";
import { PulseLogo } from "@/components/pulse-logo";
import { ROLE_LABEL, getViewer } from "@/lib/auth";
import { cn } from "@/lib/utils";

// Шапка: логотип с пульсом, аккаунт, роль, «Выйти». Невошедшим не показывается.
export async function SiteHeader() {
  const { viewer } = await getViewer();
  if (!viewer) return null;
  const label = viewer.email ?? "Аккаунт";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center gap-2 px-4">
        <Link href="/" className="-ml-2 inline-flex h-11 items-center rounded-lg px-2" aria-label="RG Energy Pulse — на главную">
          <Image src="/rg-energy-mark.png" alt="RG Energy" width={28} height={28} className="mr-2 size-7" priority />
          <PulseLogo />
        </Link>
        <div className="flex-1" />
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
