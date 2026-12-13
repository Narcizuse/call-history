import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Срабатывает перед каждой страницей:
// 1) продлевает сессию Supabase (обновлённые cookie уходят в браузер);
// 2) не вошёл — отправляет на /login; вошёл и открыл /login — на главную.
// Это удобство, а не защита: права всё равно проверяются в каждом действии и в RLS.

// /api/telegram и /api/cron/ — для бота и Vercel Cron; каждый защищён своим секретом.
// /api/health — адрес здоровья: открыт без входа, отдаёт только «живо / не живо».
const PUBLIC_PATHS = ["/login", "/auth/", "/api/telegram", "/api/cron/"];
const PUBLIC_EXACT = ["/api/health"]; // только этот адрес, не /api/health-что-угодно

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return NextResponse.next({ request }); // страница сама покажет «База не подключена»

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_EXACT.includes(path) || PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));

  const redirectTo = (target: string) => {
    const r = NextResponse.redirect(new URL(target, request.url));
    for (const c of response.cookies.getAll()) r.cookies.set(c); // не теряем продлённую сессию
    return r;
  };

  if (!signedIn && !isPublic) return redirectTo(`/login?next=${encodeURIComponent(path)}`);
  if (signedIn && path === "/login") return redirectTo("/");
  return response;
}

export const config = {
  // Не трогаем статику, картинки и иконку
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
