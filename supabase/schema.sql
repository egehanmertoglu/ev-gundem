create table members (user_id uuid primary key references auth.users on delete cascade, name text not null);
create table items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('meeting','shopping','task')),
  title text not null, due_at timestamptz, link text, file_path text,
  done boolean not null default false, reminded boolean not null default false,
  created_by uuid not null default auth.uid(), created_at timestamptz not null default now()
);
create table subscriptions (endpoint text primary key, user_id uuid not null references members on delete cascade, data jsonb not null);

create function is_member() returns boolean language sql security definer set search_path = public
as $$ select exists (select 1 from members where user_id = auth.uid()) $$;

alter table members enable row level security;
alter table items enable row level security;
alter table subscriptions enable row level security;
create policy "uyeler okur" on members for select using (is_member());
create policy "uyeler gundem" on items for all using (is_member()) with check (is_member());
create policy "kendi aboneligi" on subscriptions for all using (is_member() and user_id = auth.uid()) with check (is_member() and user_id = auth.uid());

insert into storage.buckets (id, name, public) values ('files','files',false);
create policy "uyeler dosya" on storage.objects for all using (bucket_id = 'files' and is_member()) with check (bucket_id = 'files' and is_member());

alter publication supabase_realtime add table items;

-- Data API izinleri (otomatik izin kapalıyken gerekli)
grant select on public.members to authenticated;
grant select, insert, update, delete on public.items, public.subscriptions to authenticated;
grant all on public.members, public.items, public.subscriptions to service_role;
