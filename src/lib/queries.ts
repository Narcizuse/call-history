import "server-only";

import { CONNECTION_ERROR_MESSAGE, NOT_CONFIGURED_MESSAGE, getSupabase } from "@/lib/supabase";
import { latestTouch, type Company, type CompanyListItem, type TeamMember, type Touch } from "@/lib/companies";

// Чтение данных из базы. Ошибки не «роняют» страницу, а возвращаются текстом для экрана.
type Result<T> = { data: T; error: null } | { data: null; error: string };

// Как Supabase отдаёт связанные записи: имя участника вложено объектом
type NameRef = { name: string } | null;
type TouchRow = Omit<Touch, "who" | "confirmed_by"> & {
  who: NameRef;
  confirmed_by: NameRef;
  decision: "pending" | "confirmed" | "rejected" | null;
  decider: NameRef;
};
type CompanyRow = {
  idk: string;
  name: string;
  city: string;
  status: CompanyListItem["status"];
  responsible: NameRef;
  touches: TouchRow[];
};

export async function getCompanyList(): Promise<Result<CompanyListItem[]>> {
  const supabase = await getSupabase();
  if (!supabase) return { data: null, error: NOT_CONFIGURED_MESSAGE };

  // У касаний две ссылки на участников (кто говорил, кто подтвердил) —
  // поэтому явно указываем, по какой связи брать имя.
  const { data, error } = await supabase.from("companies").select(`
      idk, name, city, status,
      responsible:team_members!companies_responsible_id_fkey ( name ),
      touches (
        touched_on, created_at, agreement, next_step, next_step_date,
        who:team_members!touches_who_id_fkey ( name ),
        confirmed_by:team_members!touches_confirmed_by_id_fkey ( name ),
        decision,
        decider:team_members!touches_decider_id_fkey ( name )
      )
    `);

  if (error) return { data: null, error: describeReadError(error.message) };

  const rows = data as unknown as CompanyRow[];
  return {
    data: rows.map((row) => ({
      idk: row.idk,
      name: row.name,
      city: row.city,
      status: row.status,
      responsible: row.responsible?.name ?? "—",
      touchCount: row.touches.length,
      // «ждёт решения: <кто>» — по ждущим договорённостям компании (порядок списка это не меняет)
      pendingDeciders: [...new Set(row.touches.filter((t) => t.decision === "pending").map((t) => t.decider?.name ?? "—"))],
      lastTouch: latestTouch(
        row.touches.map((t) => ({
          ...t,
          who: t.who?.name ?? "—",
          confirmed_by: t.confirmed_by?.name ?? null,
        }))
      ),
    })),
    error: null,
  };
}

export async function getCompany(idk: string): Promise<Result<Company | null>> {
  const supabase = await getSupabase();
  if (!supabase) return { data: null, error: NOT_CONFIGURED_MESSAGE };

  const { data, error } = await supabase
    .from("companies")
    .select(
      "idk, name, district, city, bin, reception_phone, email, website, lpr_name, lpr_position, status, responsible_id"
    )
    .eq("idk", idk)
    .maybeSingle();

  if (error) return { data: null, error: describeReadError(error.message) };
  return { data: data as Company | null, error: null };
}

export async function getTeamMembers(): Promise<Result<TeamMember[]>> {
  const supabase = await getSupabase();
  if (!supabase) return { data: null, error: NOT_CONFIGURED_MESSAGE };

  const { data, error } = await supabase.from("team_members").select("id, name").order("name");
  if (error) return { data: null, error: describeReadError(error.message) };
  return { data: data as TeamMember[], error: null };
}

function describeReadError(message: string) {
  if (/fetch failed|network|ENOTFOUND|ECONNREFUSED/i.test(message)) return CONNECTION_ERROR_MESSAGE;
  if (/permission denied|JWT/i.test(message)) return "Нет доступа к данным. Войдите заново.";
  if (/does not exist|schema cache/i.test(message))
    return "В базе нет нужных таблиц. Выполните SQL из папки supabase/migrations в SQL Editor Supabase.";
  return `Не удалось загрузить данные: ${message}`;
}
