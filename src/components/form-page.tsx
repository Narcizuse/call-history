import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// Обёртка страниц с формой: ссылка «назад» и заголовок.
export function FormPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-10">
      <Link href="/" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        Все компании
      </Link>
      <h1 className="mt-3 mb-5 text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {children}
    </main>
  );
}
