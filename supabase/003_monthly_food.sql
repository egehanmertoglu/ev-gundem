-- Aylık tekrar + "evde yemek var mı" bayrağı
alter table items add column if not exists monthly boolean not null default false;

create table if not exists flags (
  key text primary key, value boolean not null default false,
  updated_by uuid default auth.uid(), updated_at timestamptz not null default now()
);
alter table flags enable row level security;
create policy "uyeler bayrak" on flags for all using (is_member()) with check (is_member());
grant select, update on public.flags to authenticated;
grant all on public.flags to service_role;
insert into flags (key) values ('food') on conflict do nothing;
alter publication supabase_realtime add table flags;

-- Değer değişince notify'a {type, table, record} gönder (hooks.sql'deki genel tetikleyici)
create or replace trigger flags_notify after update on flags for each row
  when (old.value is distinct from new.value) execute function items_notify();
