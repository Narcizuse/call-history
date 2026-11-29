-- Связать два аккаунта сайта с участниками команды (нужно для фичи «договорённость с подтверждением»).
-- Выполняется один раз в Supabase → SQL Editor, ПОСЛЕ миграции 20261129100000_agreement_decisions.sql.
--
-- Нужны два разных аккаунта (один аккаунт = один участник):
--   Менеджер А   — записывает договорённость;
--   Руководитель — решает (подтверждает или отклоняет).
-- Второй аккаунт можно сделать из той же почты: rahimzhanov.art+head@gmail.com
-- (письма с таким адресом приходят в тот же ящик, а для сайта это другой пользователь).
-- Этот аккаунт должен хотя бы раз войти на сайт (ссылкой на почту), иначе его нет в app_users.

-- Шаг 1. Посмотреть, какие аккаунты уже есть:
select email, role from public.app_users order by created_at;

-- Шаг 2. Связать (поменяйте почты, если у вас другие):
update public.team_members
   set user_id = (select user_id from public.app_users where email = 'rahimzhanov.art@gmail.com')
 where name = 'Менеджер А';

update public.team_members
   set user_id = (select user_id from public.app_users where email = 'rahimzhanov.art+head@gmail.com')
 where name = 'Руководитель';

-- Шаг 3. Проверить: у обоих должен быть заполнен user_id
select name, role, user_id is not null as linked from public.team_members order by name;
