import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";

const env = (k: string) => Deno.env.get(k)!;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
webpush.setVapidDetails(env("VAPID_SUBJECT"), env("VAPID_PUBLIC_KEY"), env("VAPID_PRIVATE_KEY"));

async function send(title: string, body: string, except?: string) {
  const { data } = await db.from("subscriptions").select("*");
  for (const s of data ?? []) {
    if (s.user_id === except) continue;
    try { await webpush.sendNotification(s.data, JSON.stringify({ title, body })); }
    catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("subscriptions").delete().eq("endpoint", s.endpoint);
      else console.error(e);
    }
  }
}

Deno.serve(async (req) => {
  if (!Deno.env.get("HOOK_SECRET") || req.headers.get("x-hook-secret") !== env("HOOK_SECRET")) return new Response("yetkisiz", { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body.table === "flags") {
    await send("Ev Gündemi", body.record.value ? "🍲 Evde yemek var" : "🍽️ Evde yemek kalmadı", body.record.updated_by);
  } else if (body.type === "INSERT") {
    await send("Gündeme yeni madde", body.record.title, body.record.created_by);
  } else {
    // Zamanlanmış çağrı: 30 dakika içinde başlayacak maddeleri hatırlat
    const now = Date.now();
    const { data } = await db.from("items").update({ reminded: true })
      .eq("done", false).eq("reminded", false)
      .gte("due_at", new Date(now).toISOString())
      .lte("due_at", new Date(now + 30 * 60000).toISOString()).select();
    for (const i of data ?? []) await send("Yaklaşıyor", i.title);
  }
  return new Response("ok");
});
