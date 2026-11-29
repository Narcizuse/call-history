-- =====================================================================
-- Фича «Договорённость с подтверждением» (урок 4–5, неделя 6).
-- Договорённость — это касание, у которого есть решающий (учредитель или руководитель).
-- Решающий принимает решение ОДИН РАЗ: подтверждает или отклоняет. Решение окончательное.
-- Все правила «только один раз» держатся здесь, в базе, а не в кнопках на экране.
-- Описание: docs/spec-key-feature.md, docs/data-model.md.
-- =====================================================================

create type public.decision_status as enum ('pending', 'confirmed', 'rejected');  -- ждёт / подтверждена / отклонена

alter table public.touches
  add column decider_id     uuid references public.team_members (id) on delete restrict,  -- кто должен решить
  add column decision       public.decision_status,                                       -- пусто = обычное касание
  add column decided_at     timestamptz,                                                  -- когда решили
  add column recorded_by_id uuid references public.team_members (id) on delete restrict;  -- кто записал (у старых пусто)

-- Либо есть и решающий, и решение, либо нет ни того ни другого
alter table public.touches
  add constraint touches_decision_pair check ((decider_id is null) = (decision is null));

-- Время решения заполнено тогда и только тогда, когда решение принято
alter table public.touches
  add constraint touches_decided_at_matches
  check ((decided_at is not null) = coalesce(decision in ('confirmed', 'rejected'), false));

-- Решающий — не тот, кто говорил с компанией, и не тот, кто записал
alter table public.touches
  add constraint touches_decider_not_speaker
  check (decider_id is null or (decider_id <> who_id and decider_id is distinct from recorded_by_id));

create index touches_pending_idx on public.touches (decider_id) where decision = 'pending';

-- ---------------------------------------------------------------------
-- Триггер: что можно записать и что можно менять
-- ---------------------------------------------------------------------
create function public.touches_guard_agreement()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  d public.team_members;
begin
  if tg_op = 'INSERT' then
    if new.decider_id is not null then
      select * into d from public.team_members where id = new.decider_id;
      if d.role not in ('founder', 'head') then
        raise exception 'Решать может только учредитель или руководитель';
      end if;
      if d.user_id is null then
        raise exception 'У решающего нет аккаунта на сайте: он не сможет решить';
      end if;
      if new.decision is distinct from 'pending' then
        raise exception 'Новая договорённость начинается со статуса «ждёт решения»';
      end if;
    end if;
    return new;
  end if;

  -- UPDATE: договорённость, у которой есть решающий, меняется только одним способом:
  -- «ждёт решения» -> «подтверждена» или «отклонена». Всё остальное запрещено.
  if old.decision is null then
    if new.decider_id is not null or new.decision is not null then
      raise exception 'Решающего нельзя назначить после записи: запишите новую договорённость';
    end if;
    return new;
  end if;

  if old.decision <> 'pending' then
    raise exception 'Решение уже принято (%), договорённость не меняется', old.decision;
  end if;

  if (new.id, new.company_idk, new.period_id, new.touched_on, new.who_id, new.agreement,
      new.next_step, new.next_step_date, new.confirmed_by_id, new.created_at,
      new.decider_id, new.recorded_by_id)
     is distinct from
     (old.id, old.company_idk, old.period_id, old.touched_on, old.who_id, old.agreement,
      old.next_step, old.next_step_date, old.confirmed_by_id, old.created_at,
      old.decider_id, old.recorded_by_id) then
    raise exception 'Ждущую договорённость нельзя править: можно только решить';
  end if;

  if new.decision not in ('confirmed', 'rejected') then
    raise exception 'Ждущую договорённость можно только подтвердить или отклонить';
  end if;

  return new;
end;
$$;

create trigger touches_guard_agreement
  before insert or update on public.touches
  for each row execute function public.touches_guard_agreement();

-- Ждущие и решённые договорённости не удаляются
create function public.touches_guard_agreement_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.decision is not null then
    raise exception 'Договорённость с решающим удалить нельзя';
  end if;
  return old;
end;
$$;

create trigger touches_guard_agreement_delete
  before delete on public.touches
  for each row execute function public.touches_guard_agreement_delete();

-- ---------------------------------------------------------------------
-- Функции: единственный путь записи для вошедших (прямой записи в touches у них нет)
-- ---------------------------------------------------------------------

-- Записать договорённость. «Записал» берётся из аккаунта, а не из формы.
create function public.record_agreement(
  p_company_idk    text,
  p_who_id         uuid,
  p_agreement      text,
  p_next_step      text,
  p_next_step_date date,
  p_decider_id     uuid default null
)
returns public.touches
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid;
  res public.touches;
begin
  select id into me from public.team_members where user_id = (select auth.uid());
  if me is null then
    raise exception 'Записывать могут только участники команды' using errcode = '42501';
  end if;

  insert into public.touches
    (company_idk, who_id, agreement, next_step, next_step_date, decider_id, decision, recorded_by_id)
  values
    (p_company_idk, p_who_id, p_agreement, p_next_step, p_next_step_date, p_decider_id,
     case when p_decider_id is null then null else 'pending'::public.decision_status end, me)
  returning * into res;

  return res;
end;
$$;

-- Принять решение. Первое решение побеждает; повтор отклоняется ЗДЕСЬ, в базе.
-- Решает только аккаунт решающего (admin за другого не решает).
create function public.decide_agreement(p_touch_id uuid, p_decision public.decision_status)
returns public.touches
language plpgsql
security definer
set search_path = ''
as $$
declare
  me  uuid;
  cur public.touches;
  res public.touches;
begin
  if p_decision not in ('confirmed', 'rejected') then
    raise exception 'Решение — это «подтвердить» или «отклонить»' using errcode = '22023';
  end if;

  select id into me from public.team_members where user_id = (select auth.uid());

  -- Условное обновление: сработает только если договорённость ещё ждёт и решающий — это вы
  update public.touches
     set decision = p_decision, decided_at = now()
   where id = p_touch_id and decision = 'pending' and decider_id = me
  returning * into res;

  if found then
    return res;
  end if;

  -- Не сработало: объясняем, почему (состояние в базе при этом не меняется)
  select * into cur from public.touches where id = p_touch_id;
  if not found or cur.decider_id is null then
    raise exception 'Договорённость не найдена' using errcode = 'P0002';
  end if;
  if cur.decider_id is distinct from me then
    raise exception 'Вы не можете решить эту договорённость' using errcode = '42501';
  end if;
  raise exception 'Уже решено: %, %', cur.decision, cur.decided_at using errcode = '55000';
end;
$$;

revoke all on function public.touches_guard_agreement() from public, anon, authenticated;
revoke all on function public.touches_guard_agreement_delete() from public, anon, authenticated;
revoke all on function public.record_agreement(text, uuid, text, text, date, uuid) from public, anon;
revoke all on function public.decide_agreement(uuid, public.decision_status) from public, anon;
grant execute on function public.record_agreement(text, uuid, text, text, date, uuid) to authenticated;
grant execute on function public.decide_agreement(uuid, public.decision_status) to authenticated;

-- Права на таблицу не меняются: вошедшие по-прежнему только читают touches.
