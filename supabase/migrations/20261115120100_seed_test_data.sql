-- =====================================================================
-- Шаг 2. ВЫМЫШЛЕННЫЕ тестовые данные (урок 2). Настоящих данных здесь нет.
-- Даты считаются от сегодняшнего дня, чтобы пример не устаревал.
-- =====================================================================

-- Участники команды (роли вместо имён)
insert into public.team_members (name, role) values
  ('Учредитель',   'founder'),
  ('Руководитель', 'head'),
  ('Менеджер А',   'manager'),
  ('Менеджер Б',   'manager');

-- Периоды: текущий месяц (активный) и прошлый (для касаний, сделанных в прошлом месяце)
insert into public.plan_periods (month, is_active) values
  (date_trunc('month', current_date)::date, true),
  ((date_trunc('month', current_date) - interval '1 month')::date, false);

-- Компании (все названия, номера, телефоны и адреса вымышленные)
insert into public.companies
  (idk, name, district, city, bin, reception_phone, email, website, lpr_name, lpr_position, status, responsible_id)
values
  ('ТЕСТ-001', 'ТОО «Северный элеватор»', 'Тестовый район', 'Город А', '000000000001',
   '+7 700 000 00 01', 'priemnaya@example.com', 'https://example.com', 'Иванов И. И.', 'Главный энергетик',
   'hot', (select id from public.team_members where name = 'Учредитель')),
  ('ТЕСТ-002', 'АО «Степной кирпичный завод»', 'Тестовый район', 'Город Б', '000000000002',
   '+7 700 000 00 02', 'office@example.com', null, 'Петров П. П.', 'Директор',
   'hot', (select id from public.team_members where name = 'Руководитель')),
  ('ТЕСТ-003', 'ТОО «Тепло-Сервис Восток»', 'Восточный район', 'Город В', null,
   '+7 700 000 00 03', null, null, null, null,
   'in_work', (select id from public.team_members where name = 'Менеджер А')),
  ('ТЕСТ-004', 'ТОО «Ак-Жол Логистик»', 'Северный район', 'Город А', '000000000004',
   '+7 700 000 00 04', null, 'https://example.org', 'Сидоров С. С.', 'Директор',
   'in_work', (select id from public.team_members where name = 'Менеджер Б')),
  ('ТЕСТ-005', 'АО «Мебельная фабрика Арна»', 'Южный район', 'Город Г', '000000000005',
   '+7 700 000 00 05', 'info@example.net', null, 'Ахметов А. А.', 'Главный инженер',
   'hot', (select id from public.team_members where name = 'Руководитель')),
  -- Компания без касаний — на ней можно проверить, что удаление работает
  ('ТЕСТ-006', 'ТОО «Южный молочный комбинат»', 'Южный район', 'Город Д', null,
   null, null, null, null, null,
   'in_work', (select id from public.team_members where name = 'Менеджер А'));

-- Касания. Период подбирается по месяцу даты касания.
insert into public.touches
  (company_idk, period_id, touched_on, who_id, agreement, next_step, next_step_date, confirmed_by_id)
select
  t.company_idk,
  (select p.id from public.plan_periods p where p.month = date_trunc('month', t.touched_on)::date),
  t.touched_on,
  (select id from public.team_members where name = t.who),
  t.agreement,
  t.next_step,
  t.next_step_date,
  (select id from public.team_members where name = t.confirmed_by)
from (values
  ('ТЕСТ-001', current_date - 8, 'Менеджер А',   'Главный энергетик согласился на встречу',
   'Встреча с учредителем', current_date - 2, null),
  ('ТЕСТ-001', current_date - 1, 'Учредитель',   'Личная встреча с главным энергетиком, согласовали техспеку на энергоаудит',
   'Отправить проект договора', current_date + 3, 'Учредитель'),
  ('ТЕСТ-002', current_date - 6, 'Руководитель', 'Обсудили квалификационные требования к госзакупке',
   'Прислать пакет документов для заявки', current_date - 2, 'Руководитель'),
  ('ТЕСТ-003', current_date - 3, 'Менеджер А',   'Приёмная приняла письмо с предложением энергоаудита',
   'Перезвонить, узнать контакт главного инженера', current_date + 2, null),
  ('ТЕСТ-004', current_date - 12, 'Менеджер Б',  'Директор просил вернуться после утверждения бюджета',
   'Позвонить директору по бюджету', current_date - 5, null),
  ('ТЕСТ-005', current_date - 2, 'Руководитель', 'Встреча на объекте, договорились о сроках обследования',
   'Согласовать дату выезда на обследование', current_date, 'Учредитель')
) as t (company_idk, touched_on, who, agreement, next_step, next_step_date, confirmed_by);
