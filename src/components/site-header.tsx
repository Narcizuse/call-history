import Link from "next/link";
import { LogOut } from "lucide-react";

import { signOut } from "@/app/auth-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL, getViewer } from "@/lib/auth";

// Шапка: кто вошёл, роль, ссылки и «Выйти». Невошедшим не показывается.
export async function SiteHeader() {
  const { viewer } = await getViewer();
  if (!viewer) return null;

  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
        <Link href="/" className="font-semibold text-primary">
          Компании
        </Link>
        <Link href="/account" className="min-w-0 flex-1 truncate text-muted-foreground hover:text-foreground">
          <span className="sm:hidden">Аккаунт</span>
          <span className="hidden sm:inline">{viewer.email}</span>
        </Link>
        <Badge variant={viewer.role === "admin" ? "default" : "secondary"}>{ROLE_LABEL[viewer.role]}</Badge>
        <form action={signOut}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut aria-hidden />
            Выйти
          </Button>
        </form>
      </div>
    </header>
  );
}
