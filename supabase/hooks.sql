-- Bildirim tetikleyicileri. Önce bir kez: select vault.create_secret('<HOOK_SECRET>', 'hook_secret');
create extension if not exists pg_net;
create extension if not exists pg_cron;

create or replace function notify_call(body jsonb) returns void language sql security definer set search_path = public
as $$
  select net.http_post(
    'https://cgpxveozlecnpmfyqbsi.supabase.co/functions/v1/notify', body,
    headers := jsonb_build_object('content-type', 'application/json',
      'x-hook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hook_secret')));
$$;
revoke all on function notify_call(jsonb) from public, anon, authenticated;

-- Database Webhook ile aynı gövde: {type, table, record}
create or replace function items_notify() returns trigger language plpgsql security definer set search_path = public
as $$ begin
  perform notify_call(jsonb_build_object('type', TG_OP, 'table', TG_TABLE_NAME, 'record', to_jsonb(new)));
  return new;
end $$;
create or replace trigger items_notify after insert on items for each row execute function items_notify();

select cron.schedule('notify-reminder', '*/5 * * * *', $$ select notify_call('{}'::jsonb) $$);
