-- Тестовый пользователь для сквозных и нагрузочного тестов (неделя 8).
-- Шаг 0 (руками, 1 минута): Supabase → Authentication → Users → Add user → Create new user:
--   Email: rahimzhanov.art+e2e@gmail.com   Password: (придумайте, в чат не пишите)
--   галочка «Auto Confirm User» — включить.
-- Шаг 1. Выполнить здесь, в SQL Editor:

insert into public.team_members (name, role)
values ('Тестировщик (e2e)', 'manager')
on conflict (name) do nothing;

update public.team_members
   set user_id = (select user_id from public.app_users where email = 'rahimzhanov.art+e2e@gmail.com')
 where name = 'Тестировщик (e2e)';

-- Шаг 2. Проверить: linked = true
select name, role, user_id is not null as linked from public.team_members where name = 'Тестировщик (e2e)';
