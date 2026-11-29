import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { AgreementTouch, Member } from "@/lib/agreements";
import { CONNECTION_ERROR_MESSAGE } from "@/lib/supabase";

// Чтение договорённостей. Ошибки возвращаются текстом для экрана, страница не падает.
type Result<T> = { data: T; error: null } | { data: null; error: string };

type NameRef = { name: string } | null;
type Row = {
  id: string;
  company_idk: string;
  touched_on: string;
  agreement: string;
  next_step: string;
  next_step_date: string;
  decider_id: string | null;
  decision: AgreementTouch["decision"];
  decided_at: string | null;
  company: NameRef;
  who: NameRef;
  recorded_by: NameRef;
  decider: NameRef;
  confirmed_by: NameRef;
};

const SELECT = `
  id, company_idk, touched_on, agreement, next_step, next_step_date, decider_id, decision, decided_at,
  company:companies ( name ),
  who:team_members!touches_who_id_fkey ( name ),
  recorded_by:team_members!touches_recorded_by_id_fkey ( name ),
  decider:team_members!touches_decider_id_fkey ( name ),
  confirmed_by:team_members!touches_confirmed_by_id_fkey ( name )
`;

function toTouch(r: Row): AgreementTouch {
  return {
    id: r.id,
    company_idk: r.company_idk,
    company_name: r.company?.name ?? r.company_idk,
    touched_on: r.touched_on,
    agreement: r.agreement,
    next_step: r.next_step,
    next_step_date: r.next_step_date,
    who: r.who?.name ?? "—",
    recorded_by: r.recorded_by?.name ?? null,
    decider: r.decider?.name ?? null,
    decider_id: r.decider_id,
    decision: r.decision,
    decided_at: r.decided_at,
    confirmed_by: r.confirmed_by?.name ?? null,
  };
}

function describe(message: string) {
  if (/fetch failed|network|ENOTFOUND|ECONNREFUSED/i.test(message)) return CONNECTION_ERROR_MESSAGE;
  if (/permission denied|JWT/i.test(message)) return "Нет доступа к данным. Войдите заново.";
  if (/does not exist|schema cache|column/i.test(message))
    return "В базе нет новых полей. Выполните миграцию 20261129100000_agreement_decisions.sql в SQL Editor Supabase.";
  return `Не удалось загрузить данные: ${message}`;
}

/** Участник команды, с которым связан аккаунт вошедшего (или null). */
export async function getMyMember(supabase: SupabaseClient, userId: string): Promise<Result<Member | null>> {
  const { data, error } = await supabase
    .from("team_members")
    .select("id, name, role, user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { data: null, error: describe(error.message) };
  return { data: (data as Member | null) ?? null, error: null };
}

export async function getMembers(supabase: SupabaseClient): Promise<Result<Member[]>> {
  const { data, error } = await supabase.from("team_members").select("id, name, role, user_id").order("name");
  if (error) return { data: null, error: describe(error.message) };
  return { data: data as Member[], error: null };
}

/** История договорённостей компании: новые сверху. */
export async function getCompanyHistory(supabase: SupabaseClient, idk: string): Promise<Result<AgreementTouch[]>> {
  const { data, error } = await supabase
    .from("touches")
    .select(SELECT)
    .eq("company_idk", idk)
    .order("touched_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) return { data: null, error: describe(error.message) };
  return { data: (data as unknown as Row[]).map(toTouch), error: null };
}

/** Договорённости, которые ждут решения именно этого участника. */
export async function getPendingFor(supabase: SupabaseClient, memberId: string): Promise<Result<AgreementTouch[]>> {
  const { data, error } = await supabase
    .from("touches")
    .select(SELECT)
    .eq("decision", "pending")
    .eq("decider_id", memberId)
    .order("created_at", { ascending: true });
  if (error) return { data: null, error: describe(error.message) };
  return { data: (data as unknown as Row[]).map(toTouch), error: null };
}

export async function getAgreement(supabase: SupabaseClient, id: string): Promise<Result<AgreementTouch | null>> {
  const { data, error } = await supabase.from("touches").select(SELECT).eq("id", id).maybeSingle();
  if (error) return { data: null, error: describe(error.message) };
  return { data: data ? toTouch(data as unknown as Row) : null, error: null };
}

/** Сколько договорённостей ждёт решения этого участника (для меню). Ошибка → 0, шапка не должна падать. */
export async function countPendingFor(supabase: SupabaseClient, memberId: string): Promise<number> {
  const { count, error } = await supabase
    .from("touches")
    .select("id", { count: "exact", head: true })
    .eq("decision", "pending")
    .eq("decider_id", memberId);
  return error ? 0 : (count ?? 0);
}
