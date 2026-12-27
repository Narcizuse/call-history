SET lock_timeout = '5s';
-- Неделя 10 (Medium). Тип: АДДИТИВНАЯ — только добавляет колонку со значением по умолчанию,
-- существующие строки и код не ломаются. Откат: alter table public.companies drop column source;
-- Откуда компания попала в список: вручную с экрана ('manual') или импортом ('import').
alter table public.companies
  add column if not exists source text not null default 'manual'
  check (source in ('manual', 'import'));
