-- Saatsiz (tüm gün) maddeler + misafirler
alter table items add column if not exists all_day boolean not null default false;

create table if not exists guests (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references members on delete cascade,
  name text not null, arrives_at timestamptz not null, leaves_at timestamptz,
  created_at timestamptz not null default now()
);
alter table guests enable row level security;
create policy "uyeler misafir" on guests for all using (is_member()) with check (is_member());
grant select, insert, update, delete on public.guests to authenticated;
grant all on public.guests to service_role;
alter publication supabase_realtime add table guests;
