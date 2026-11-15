-- =====================================================================
-- Урок 3. Вход и роли.
--  1) Таблица app_users: роль каждого пользователя (user / admin).
--  2) Строка в app_users создаётся сама при первом входе.
--  3) Временный анонимный доступ урока 2 (temp_lesson2_*) закрывается.
--  4) Доступ к данным — только вошедшим; удалять компании может только admin.
-- Admin назначается вручную через SQL (см. docs/data-model.md, раздел «Доступ»).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Роли и таблица пользователей приложения
-- ---------------------------------------------------------------------
create type public.app_role as enum ('user', 'admin');

create table public.app_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text,
  role       public.app_role not null default 'user',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. При регистрации (первом входе) — строка в app_users с ролью user.
--    Google и почта с одним подтверждённым адресом — это ОДИН пользователь
--    в auth.users (Supabase связывает их сам), поэтому и строка одна.
-- ---------------------------------------------------------------------
create function public.sync_app_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_users (user_id, email)
  values (new.id, new.email)
  on conflict (user_id) do update set email = excluded.email;  -- роль НЕ трогаем
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.sync_app_user();

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_app_user();

-- Пользователи, которые уже успели войти до этой миграции
insert into public.app_users (user_id, email)
select id, email from auth.users
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------
-- 3. Проверка «текущий пользователь — admin?» для правил RLS.
--    security definer — чтобы функция могла прочитать app_users,
--    не упираясь в RLS самой app_users.
-- ---------------------------------------------------------------------
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_users
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.sync_app_user() from public, anon, authenticated;

-- app_users: каждый видит только свою строку и не может её менять
-- (повысить себе роль через API нельзя — admin назначается только через SQL)
alter table public.app_users enable row level security;
revoke all on public.app_users from anon, authenticated;
grant select on public.app_users to authenticated;
create policy "app_users_read_own" on public.app_users
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 4. Закрываем временный анонимный доступ урока 2
-- ---------------------------------------------------------------------
drop policy "temp_lesson2_anon_read" on public.team_members;
drop policy "temp_lesson2_anon_read" on public.plan_periods;
drop policy "temp_lesson2_anon_read" on public.touches;
drop policy "temp_lesson2_anon_read" on public.companies;
drop policy "temp_lesson2_anon_insert" on public.companies;
drop policy "temp_lesson2_anon_update" on public.companies;
drop policy "temp_lesson2_anon_delete" on public.companies;

-- Анонимам — ничего. Вошедшим — только нужное.
revoke all on public.team_members, public.plan_periods, public.companies, public.touches from anon;
revoke all on public.team_members, public.plan_periods, public.companies, public.touches from authenticated;

grant select on public.team_members, public.plan_periods, public.touches to authenticated;
grant select, insert, update, delete on public.companies to authenticated;

create policy "signed_in_read" on public.team_members for select to authenticated using (true);
create policy "signed_in_read" on public.plan_periods for select to authenticated using (true);
create policy "signed_in_read" on public.touches      for select to authenticated using (true);

create policy "signed_in_read"   on public.companies for select to authenticated using (true);
create policy "signed_in_insert" on public.companies for insert to authenticated with check (true);
create policy "signed_in_update" on public.companies for update to authenticated using (true) with check (true);
-- Удалять — только admin. Для остальных строки «невидимы» для удаления: ничего не удалится.
create policy "admin_delete" on public.companies for delete to authenticated using (public.is_admin());
