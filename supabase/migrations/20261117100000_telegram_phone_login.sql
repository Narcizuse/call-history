-- =====================================================================
-- Задание 18, часть 2. Вход по телефону с кодом через Telegram-бота.
--  1) app_users: подтверждённый телефон и chat_id Telegram.
--     Телефон без отметки «подтверждён» записать НЕЛЬЗЯ (ограничение в базе).
--  2) telegram_link_tokens — одноразовые токены привязки (из ссылки t.me/<бот>?start=...).
--  3) phone_codes — коды: только хэш, 5 минут, одноразовые (used_at), привязаны
--     к пользователю + chat_id + номеру.
--  4) Функции для сервера. Вызывать может ТОЛЬКО сервер с секретным ключом (service_role).
--     Пользователи и аноним доступа к таблицам кодов и токенов не имеют вовсе.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Телефон в app_users
-- ---------------------------------------------------------------------
alter table public.app_users
  add column phone text,
  add column phone_verified_at timestamptz,
  add column telegram_chat_id bigint;

alter table public.app_users
  add constraint app_users_phone_key unique (phone),
  add constraint app_users_phone_format check (phone is null or phone ~ '^\+[0-9]{11,15}$'),
  -- Телефон есть только вместе с подтверждением и chat_id — неподтверждённый не привязывается
  add constraint app_users_phone_verified check (
    phone is null or (phone_verified_at is not null and telegram_chat_id is not null)
  );

-- ---------------------------------------------------------------------
-- 2. Токены привязки (храним только хэш токена)
-- ---------------------------------------------------------------------
create table public.telegram_link_tokens (
  token_hash text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  chat_id    bigint,                       -- заполняется, когда человек открыл бота по ссылке
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index telegram_link_tokens_chat_idx on public.telegram_link_tokens (chat_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Коды подтверждения (храним только хэш кода)
-- ---------------------------------------------------------------------
create type public.phone_code_purpose as enum ('link', 'login');  -- привязка / вход

create table public.phone_codes (
  id         uuid primary key default gen_random_uuid(),
  purpose    public.phone_code_purpose not null,
  user_id    uuid not null references auth.users (id) on delete cascade,
  chat_id    bigint not null,
  phone      text not null check (phone ~ '^\+[0-9]{11,15}$'),
  code_hash  text not null,
  attempts   int not null default 0,       -- неверные попытки ввода
  expires_at timestamptz not null,
  used_at    timestamptz,                  -- код одноразовый
  created_at timestamptz not null default now()
);
create index phone_codes_user_idx on public.phone_codes (user_id, purpose, created_at desc);

-- Доступ к токенам и кодам — только у сервера (service_role)
alter table public.telegram_link_tokens enable row level security;
alter table public.phone_codes          enable row level security;
revoke all on public.telegram_link_tokens, public.phone_codes from anon, authenticated;
grant all on public.telegram_link_tokens, public.phone_codes to service_role;

-- ---------------------------------------------------------------------
-- 4. Функции для сервера
-- ---------------------------------------------------------------------

-- Новый токен привязки для вошедшего пользователя
create function public.phone_link_token_create(p_user_id uuid, p_token_hash text, p_ttl_seconds int)
returns void
language sql
set search_path = ''
as $$
  insert into public.telegram_link_tokens (token_hash, user_id, expires_at)
  values (p_token_hash, p_user_id, now() + make_interval(secs => p_ttl_seconds));
$$;

-- Человек открыл бота по ссылке: токен закрепляется за его chat_id (только за одним)
create function public.phone_link_token_bind(p_token_hash text, p_chat_id bigint)
returns uuid
language sql
set search_path = ''
as $$
  update public.telegram_link_tokens
     set chat_id = p_chat_id
   where token_hash = p_token_hash
     and used_at is null
     and expires_at > now()
     and (chat_id is null or chat_id = p_chat_id)
  returning user_id;
$$;

-- Человек поделился контактом: берём (и гасим) последний живой токен этого чата
create function public.phone_link_token_take(p_chat_id bigint)
returns uuid
language sql
set search_path = ''
as $$
  update public.telegram_link_tokens
     set used_at = now()
   where token_hash = (
           select token_hash from public.telegram_link_tokens
            where chat_id = p_chat_id and used_at is null and expires_at > now()
            order by created_at desc
            limit 1
            for update
         )
  returning user_id;
$$;

-- Новый код. Прежние незакрытые коды того же назначения у пользователя гасятся.
create function public.phone_code_create(
  p_purpose public.phone_code_purpose, p_user_id uuid, p_chat_id bigint,
  p_phone text, p_code_hash text, p_ttl_seconds int
)
returns uuid
language sql
set search_path = ''
as $$
  update public.phone_codes set used_at = now()
   where purpose = p_purpose and user_id = p_user_id and used_at is null;

  insert into public.phone_codes (purpose, user_id, chat_id, phone, code_hash, expires_at)
  values (p_purpose, p_user_id, p_chat_id, p_phone, p_code_hash, now() + make_interval(secs => p_ttl_seconds))
  returning id;
$$;

-- Последний код пользователя (какой бы он ни был — проверку делает сервер)
create function public.phone_code_latest(p_purpose public.phone_code_purpose, p_user_id uuid)
returns setof public.phone_codes
language sql
stable
set search_path = ''
as $$
  select * from public.phone_codes
   where purpose = p_purpose and user_id = p_user_id
   order by created_at desc
   limit 1;
$$;

-- Неверная попытка ввода
create function public.phone_code_register_failure(p_code_id uuid)
returns int
language sql
set search_path = ''
as $$
  update public.phone_codes set attempts = attempts + 1 where id = p_code_id returning attempts;
$$;

-- Подтверждение привязки ОДНИМ действием: погасить код и записать телефон.
-- Ответ: ok | code_invalid | phone_taken | no_user
create function public.phone_link_confirm(p_code_id uuid, p_user_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  c public.phone_codes;
begin
  update public.phone_codes
     set used_at = now()
   where id = p_code_id and user_id = p_user_id and purpose = 'link'
     and used_at is null and expires_at > now() and attempts < 5
  returning * into c;
  if not found then
    return 'code_invalid';
  end if;

  if exists (select 1 from public.app_users where phone = c.phone and user_id <> p_user_id) then
    return 'phone_taken';
  end if;

  update public.app_users
     set phone = c.phone, phone_verified_at = now(), telegram_chat_id = c.chat_id
   where user_id = p_user_id;
  if not found then
    return 'no_user';
  end if;

  return 'ok';
end;
$$;

-- Вход: погасить код входа (true — получилось, false — уже использован/истёк/чужой)
create function public.phone_login_consume(p_code_id uuid, p_user_id uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.phone_codes
     set used_at = now()
   where id = p_code_id and user_id = p_user_id and purpose = 'login'
     and used_at is null and expires_at > now() and attempts < 5;
  return found;
end;
$$;

-- Кто владеет ПОДТВЕРЖДЁННЫМ номером
create function public.phone_login_lookup(p_phone text)
returns table (user_id uuid, chat_id bigint)
language sql
stable
set search_path = ''
as $$
  select user_id, telegram_chat_id
    from public.app_users
   where phone = p_phone and phone_verified_at is not null and telegram_chat_id is not null;
$$;

-- Функции — только для сервера
revoke all on function
  public.phone_link_token_create(uuid, text, int),
  public.phone_link_token_bind(text, bigint),
  public.phone_link_token_take(bigint),
  public.phone_code_create(public.phone_code_purpose, uuid, bigint, text, text, int),
  public.phone_code_latest(public.phone_code_purpose, uuid),
  public.phone_code_register_failure(uuid),
  public.phone_link_confirm(uuid, uuid),
  public.phone_login_consume(uuid, uuid),
  public.phone_login_lookup(text)
from public, anon, authenticated;

grant execute on function
  public.phone_link_token_create(uuid, text, int),
  public.phone_link_token_bind(text, bigint),
  public.phone_link_token_take(bigint),
  public.phone_code_create(public.phone_code_purpose, uuid, bigint, text, text, int),
  public.phone_code_latest(public.phone_code_purpose, uuid),
  public.phone_code_register_failure(uuid),
  public.phone_link_confirm(uuid, uuid),
  public.phone_login_consume(uuid, uuid),
  public.phone_login_lookup(text)
to service_role;
