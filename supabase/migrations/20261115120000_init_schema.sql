-- =====================================================================
-- Шаг 1. Структура базы: участники команды, периоды плана, компании, касания.
-- Описание модели простыми словами — docs/data-model.md
-- =====================================================================

-- Роли участников и статусы компаний — фиксированные списки значений
create type public.team_role as enum ('founder', 'head', 'manager');   -- учредитель / руководитель / менеджер
create type public.company_status as enum ('hot', 'in_work');          -- горячая / в работе ("просрочена" вычисляется)

-- ---------------------------------------------------------------------
-- Участники команды
-- ---------------------------------------------------------------------
create table public.team_members (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (btrim(name) <> ''),
  role       public.team_role not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Периоды плана (месяцы). Активен только один.
-- ---------------------------------------------------------------------
create table public.plan_periods (
  id         uuid primary key default gen_random_uuid(),
  month      date not null unique check (extract(day from month) = 1),  -- всегда 1-е число месяца
  is_active  boolean not null default false,
  created_at timestamptz not null default now()
);

-- Не больше одного активного периода: уникальный индекс только по строкам с is_active = true
create unique index plan_periods_one_active on public.plan_periods (is_active) where is_active;

-- ---------------------------------------------------------------------
-- Компании
-- ---------------------------------------------------------------------
create table public.companies (
  idk             text primary key check (btrim(idk) <> ''),            -- № ИДК из ГЭР
  name            text not null check (btrim(name) <> ''),
  district        text not null check (btrim(district) <> ''),
  city            text not null check (btrim(city) <> ''),
  bin             text unique check (bin ~ '^[0-9]{12}$'),              -- БИН: ровно 12 цифр, необязателен
  reception_phone text,
  email           text,
  website         text,
  lpr_name        text,
  lpr_position    text,
  status          public.company_status not null default 'in_work',
  responsible_id  uuid not null references public.team_members (id) on delete restrict,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Касания и договорённости
-- ---------------------------------------------------------------------
create table public.touches (
  id              uuid primary key default gen_random_uuid(),
  -- Компанию с касаниями удалить нельзя (restrict); № ИДК у неё тоже нельзя поменять
  company_idk     text not null references public.companies (idk) on delete restrict on update restrict,
  period_id       uuid not null references public.plan_periods (id) on delete restrict,
  touched_on      date not null default current_date,
  who_id          uuid not null references public.team_members (id) on delete restrict,
  agreement       text not null check (btrim(agreement) <> ''),
  next_step       text not null check (btrim(next_step) <> ''),
  next_step_date  date not null,
  confirmed_by_id uuid references public.team_members (id) on delete restrict,
  created_at      timestamptz not null default now()
);

create index touches_company_idx on public.touches (company_idk, touched_on desc);
create index touches_period_idx on public.touches (period_id);
create index companies_responsible_idx on public.companies (responsible_id);

-- Новое касание само попадает в активный период
create function public.touches_set_active_period()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.period_id is null then
    select id into new.period_id from public.plan_periods where is_active;
    if new.period_id is null then
      raise exception 'Нет активного периода плана. Сначала включите текущий месяц.';
    end if;
  end if;
  return new;
end;
$$;

create trigger touches_set_active_period
  before insert on public.touches
  for each row execute function public.touches_set_active_period();

-- =====================================================================
-- ДОСТУП. ВРЕМЕННО (урок 2): анонимный доступ только для проверки CRUD
-- на вымышленных тестовых данных. В уроке 3 эти политики удаляются:
-- только вошедшие пользователи, роль проверяется на сервере.
-- =====================================================================
alter table public.team_members enable row level security;
alter table public.plan_periods enable row level security;
alter table public.companies    enable row level security;
alter table public.touches      enable row level security;

grant select on public.team_members, public.plan_periods, public.touches to anon;
grant select, insert, update, delete on public.companies to anon;

create policy "temp_lesson2_anon_read" on public.team_members for select to anon using (true);
create policy "temp_lesson2_anon_read" on public.plan_periods for select to anon using (true);
create policy "temp_lesson2_anon_read" on public.touches      for select to anon using (true);

create policy "temp_lesson2_anon_read"   on public.companies for select to anon using (true);
create policy "temp_lesson2_anon_insert" on public.companies for insert to anon with check (true);
create policy "temp_lesson2_anon_update" on public.companies for update to anon using (true) with check (true);
create policy "temp_lesson2_anon_delete" on public.companies for delete to anon using (true);
