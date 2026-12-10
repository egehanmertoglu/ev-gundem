-- Üst panelde kayan önemli maddeler
alter table items add column if not exists important boolean not null default false;
