import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, VAPID_PUBLIC_KEY } from "./config.js";

const $ = (id) => document.getElementById(id);
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const KINDS = { meeting: "🤝 Buluşma", shopping: "🛒 Alınacak", task: "🧹 Görev" };
let user, names = {}, people = [];

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
const check = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };

const midnight = (d) => new Date(d).setHours(0, 0, 0, 0);
function dayLabel(iso) {
  const diff = Math.round((midnight(iso) - midnight(Date.now())) / 864e5);
  return { "-1": "Dün", 0: "Bugün", 1: "Yarın" }[diff] ?? new Date(iso).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
}
// Aynı gün bir sonraki ay; kısa ayda ayın son günü.
// shortcut: 31'i Şubat'ta 28'e düşer, sonraki aylarda 28'de kalır; sorun olursa asıl günü ayrı kolonda tut.
function nextMonth(iso) {
  const d = new Date(iso), day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + 1);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.toISOString();
}
console.assert(new Date(nextMonth("2027-01-31T10:00:00")).getDate() === 28 && new Date(nextMonth("2027-12-05T10:00:00")).getFullYear() === 2028, "nextMonth");
const hhmm = (iso) => new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
const when = (iso) => dayLabel(iso) + " " + hhmm(iso);
function greeting(h = new Date().getHours()) {
  return h >= 5 && h < 11 ? "Günaydın ☀️" : h >= 11 && h < 17 ? "İyi günler 🌤" : h >= 17 && h < 22 ? "İyi akşamlar 🌆" : "İyi geceler 🌙";
}
console.assert(greeting(4) === "İyi geceler 🌙" && greeting(9) === "Günaydın ☀️" && greeting(23) === "İyi geceler 🌙", "greeting");
// Türkçe iyelik eki: Ege'nin, Deniz'in
function gen(name) {
  const v = name.toLocaleLowerCase("tr").match(/[aeıioöuü](?=[^aeıioöuü]*$)/)?.[0];
  if (!v) return name + "'in";
  return name + "'" + (/[aeıioöuü]$/i.test(name.toLocaleLowerCase("tr")) ? "n" : "") + { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[v] + "n";
}
console.assert(gen("Ege") === "Ege'nin" && gen("Deniz") === "Deniz'in" && gen("Ali") === "Ali'nin" && gen("Onur") === "Onur'un" && gen("Ayşa") === "Ayşa'nın", "gen");
const greet = () => ($("greet").textContent = greeting() + (names[user.id] ? " " + names[user.id] : ""));

// Tam ekran paneller: açıkken arka sayfa kaymaz
function sheet(id, on) {
  $(id).classList.toggle("open", on);
  document.body.classList.toggle("adding", $("addSheet").classList.contains("open"));
  document.body.classList.toggle("lock", !!document.querySelector(".sheet.open"));
}
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => sheet(b.dataset.close, false)));
$("fab").onclick = () => sheet("addSheet", true);
$("undatedBtn").onclick = () => sheet("undated", true);
$("guestTab").onclick = $("guestBar").onclick = () => sheet("guests", true);
function tab(shop) {
  $("tabPlans").classList.toggle("on", !shop); $("tabPlans").setAttribute("aria-selected", !shop);
  $("tabShop").classList.toggle("on", shop); $("tabShop").setAttribute("aria-selected", shop);
  $("timeline").hidden = shop; $("shopping").hidden = !shop;
}
$("tabPlans").onclick = () => tab(false);
$("tabShop").onclick = () => tab(true);

let food;
async function renderFood() {
  food = check(await db.from("flags").select("*").eq("key", "food").single());
  $("food").classList.toggle("on", food.value);
  $("food").setAttribute("aria-pressed", food.value);
  $("food").querySelector(".emo").textContent = food.value ? "🍲" : "🍽️";
  $("foodTxt").textContent = food.value ? "Evde yemek var" : "Evde yemek yok";
  $("foodWho").textContent = (names[food.updated_by] ?? "") + " · " + when(food.updated_at);
}
$("food").onclick = async () => {
  check(await db.from("flags").update({ value: !food.value, updated_by: user.id, updated_at: new Date().toISOString() }).eq("key", "food"));
  renderFood();
};

async function renderGuests() {
  // Gidişi geçmiş (gidiş yoksa gelişten 1 gün sonra) misafirler gizli
  const gs = check(await db.from("guests").select("*").order("arrives_at"))
    .filter((g) => Date.parse(g.leaves_at ?? g.arrives_at) + (g.leaves_at ? 0 : 864e5) > Date.now());
  const line = (g) => `${names[g.host] ? gen(names[g.host]) : ""} misafiri · ${when(g.arrives_at)}${g.leaves_at ? " → " + when(g.leaves_at) : ""}`;
  $("guestList").replaceChildren(...(gs.length ? gs.map((g) => {
    const c = el("article", "", "card glass");
    const body = el("div", "", "body");
    body.append(el("b", "👋 " + g.name), el("div", line(g), "meta"));
    const x = el("button", "🗑", "del"); x.setAttribute("aria-label", "Sil");
    x.onclick = async () => { if (confirm("Silinsin mi?")) { check(await db.from("guests").delete().eq("id", g.id)); renderGuests(); } };
    c.append(body, x);
    return c;
  }) : [el("p", "Yakında misafir yok.", "empty")]));
  const soon = gs.filter((g) => Date.parse(g.arrives_at) < Date.now() + 7 * 864e5);
  $("guestBar").hidden = !soon.length;
  $("guestBar").replaceChildren(...soon.flatMap((g, k) => [k ? el("br") : "", el("b", "👋 " + g.name), " · " + line(g)]));
}
$("addGuest").onsubmit = async (e) => {
  e.preventDefault();
  if ($("glea").value && $("glea").value < $("garr").value) return alert("Gidiş, gelişten önce olamaz.");
  const btn = e.submitter; btn.disabled = true;
  try {
    check(await db.from("guests").insert({
      name: $("gname").value, host: e.target.host.value, arrives_at: new Date($("garr").value).toISOString(),
      leaves_at: $("glea").value ? new Date($("glea").value).toISOString() : null,
    }));
    e.target.reset(); e.target.host.value = user.id; renderGuests();
  } finally { btn.disabled = false; }
};

async function render() {
  const items = check(await db.from("items").select("*").order("due_at", { nullsFirst: false }).order("created_at"));
  let n = 0;
  const card = (i, strip) => { const c = makeCard(i, strip); c.style.setProperty("--i", n++); return c; };

  const imp = items.filter((i) => i.important && !i.done);
  $("importantWrap").hidden = !imp.length;
  $("important").replaceChildren(...imp.map((i) => card(i, true)));

  // Planlar: alınacaklar hariç tarihli maddeler; dünden eski tamamlananlar gizli
  const tl = [];
  let day;
  for (const i of items.filter((i) => i.kind !== "shopping" && i.due_at && !(i.done && midnight(i.due_at) < midnight(Date.now()) - 864e5))) {
    const d = dayLabel(i.due_at);
    if (d !== day) tl.push(el("h3", (day = d), "day"));
    tl.push(card(i));
  }
  $("timeline").replaceChildren(...(tl.length ? tl : [el("p", "Takvim boş. Sağ alttaki + ile ekle.", "empty")]));

  const shop = items.filter((i) => i.kind === "shopping").sort((a, b) => a.done - b.done);
  $("shopping").replaceChildren(...(shop.length ? shop.map((i) => card(i)) : [el("p", "Alınacak bir şey yok. 🛒", "empty")]));
  const openShop = shop.filter((i) => !i.done).length;
  $("shopCount").textContent = openShop ? `(${openShop})` : "";

  const und = items.filter((i) => i.kind !== "shopping" && !i.due_at).sort((a, b) => a.done - b.done);
  $("undatedList").replaceChildren(...(und.length ? und.map((i) => card(i)) : [el("p", "Zamansız iş yok.", "empty")]));
  $("undatedCount").textContent = und.filter((i) => !i.done).length;
  setTimeout(() => document.body.classList.remove("first"), 1200);
}

function makeCard(i, strip) {
  const c = el("article", "", "card" + (strip ? "" : " glass") + (i.done ? " done" : "") + (i.important && !strip ? " star" : ""));
  const t = el("button", i.done ? "✓" : "", "tick");
  t.setAttribute("aria-label", i.done ? "Geri al" : "Tamamlandı");
  // Aylık madde tamamlanınca kapanmaz, bir sonraki aya kayar
  const next = i.monthly && !i.done && i.due_at ? { due_at: nextMonth(i.due_at), reminded: false } : { done: !i.done };
  t.onclick = async () => { check(await db.from("items").update(next).eq("id", i.id)); render(); };

  const body = el("div", "", "body");
  const meta = el("div", "", "meta");
  // Planlarda gün başlıkta yazıyor; saat yalnız saatli maddede
  const showDay = strip || i.kind === "shopping";
  const tm = i.due_at && [showDay ? dayLabel(i.due_at) : "", i.all_day ? "" : hhmm(i.due_at)].filter(Boolean).join(" ");
  if (tm) meta.append(el("span", tm, "chip time"));
  if (i.monthly) meta.append(el("span", "🔁 Her ay", "chip"));
  if (i.kind !== "shopping") meta.append(el("span", KINDS[i.kind], "chip"));
  if (names[i.created_by]) meta.append(el("span", names[i.created_by], "chip p" + people.indexOf(i.created_by)));
  if (i.link && /^https?:\/\//i.test(i.link)) {
    const a = el("a", "🔗 Link", "chip"); a.href = i.link; a.target = "_blank"; a.rel = "noopener"; meta.append(a);
  }
  if (i.file_path) {
    const f = el("button", "📎 Dosya", "chip");
    f.onclick = async () => { location.href = check(await db.storage.from("files").createSignedUrl(i.file_path, 300)).signedUrl; };
    meta.append(f);
  }
  body.append(el("b", i.title), meta);

  const x = el("button", "🗑", "del");
  x.setAttribute("aria-label", "Sil");
  x.onclick = async () => {
    if (!confirm("Silinsin mi?")) return;
    if (i.file_path) check(await db.storage.from("files").remove([i.file_path]));
    check(await db.from("items").delete().eq("id", i.id)); render();
  };
  c.append(t, body, x);
  return c;
}

$("add").onsubmit = async (e) => {
  e.preventDefault();
  const date = $("date").value, time = $("time").value;
  if (time && !date) return alert("Saat için bir tarih de seç.");
  if ($("monthly").checked && !date) return alert("Her ay tekrarlanacak madde için tarih seç.");
  const btn = e.submitter; btn.disabled = true;
  try {
    let file_path = null;
    const f = $("file").files[0];
    if (f) {
      const ext = f.name.includes(".") ? "." + f.name.split(".").pop().replace(/[^a-z0-9]/gi, "") : "";
      file_path = crypto.randomUUID() + ext;
      check(await db.storage.from("files").upload(file_path, f));
    }
    check(await db.from("items").insert({
      kind: e.target.kind.value, title: $("title").value, link: $("link").value || null, file_path,
      important: $("star").checked, monthly: $("monthly").checked, all_day: !!date && !time,
      // Saatsiz madde 09:00'a kaydedilir: hatırlatma o sabah 08:30'da gelir
      due_at: date ? new Date(`${date}T${time || "09:00"}`).toISOString() : null,
    }));
    e.target.reset(); sheet("addSheet", false); render();
  } finally { btn.disabled = false; }
};

$("push").onclick = async () => {
  if (!("PushManager" in window)) return alert("Önce Safari'den Ana Ekrana Ekle, sonra uygulamayı oradan aç.");
  if (await Notification.requestPermission() !== "granted") return;
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  check(await db.from("subscriptions").upsert({ endpoint: sub.endpoint, user_id: user.id, data: sub.toJSON() }));
  $("push").classList.add("on");
  alert("Bildirimler açık.");
};

$("login").onsubmit = async (e) => {
  e.preventDefault();
  check(await db.auth.signInWithPassword({ email: $("email").value, password: $("pass").value }));
  location.reload();
};

const { data: { session } } = await db.auth.getSession();
user = session?.user;
$("login").hidden = !!user;
$("app").hidden = $("fab").hidden = $("guestTab").hidden = !user;
if (user) {
  $("today").textContent = new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
  // Arka plan fotoğrafı özel depoda; sadece giriş yapan görür
  db.storage.from("files").createSignedUrl("app/bg.jpg", 86400).then(({ data }) => {
    if (!data) return;
    const img = new Image();
    img.onload = () => { $("bg").style.backgroundImage = `url("${data.signedUrl}")`; $("bg").classList.add("ready"); };
    img.src = data.signedUrl;
  });
  const members = check(await db.from("members").select("user_id,name"));
  names = Object.fromEntries(members.map((m) => [m.user_id, m.name]));
  people = members.map((m) => m.user_id);
  greet();
  $("hosts").replaceChildren(...members.map((m) => {
    const l = el("label"), r = el("input");
    r.type = "radio"; r.name = "host"; r.value = m.user_id; r.checked = m.user_id === user.id;
    l.append(r, el("span", gen(m.name)));
    return l;
  }));
  navigator.serviceWorker?.ready.then((r) => r.pushManager?.getSubscription()).then((s) => s && $("push").classList.add("on"));
  render(); renderFood(); renderGuests();
  db.channel("ev").on("postgres_changes", { event: "*", schema: "public", table: "items" }, render)
    .on("postgres_changes", { event: "*", schema: "public", table: "flags" }, renderFood)
    .on("postgres_changes", { event: "*", schema: "public", table: "guests" }, renderGuests).subscribe();
  document.addEventListener("visibilitychange", () => document.hidden || (greet(), render(), renderFood(), renderGuests()));
}
