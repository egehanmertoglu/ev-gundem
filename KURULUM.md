# Kurulum (sırayla)
1. supabase.com'da hesap aç, yeni proje oluştur.
2. SQL Editor'e supabase/schema.sql içeriğini yapıştır, Run.
3. Authentication > Users > Add user: iki kişi için e-posta ve şifre (Auto confirm açık). Yeni kayıtları (Allow new users to sign up) kapat.
4. SQL Editor'de, kullanıcı ID'leriyle:
   insert into members values ('ID-1','Birinci kişi'), ('ID-2','Ev arkadaşı');
5. Bilgisayarda: npx web-push generate-vapid-keys
6. public/config.js: Project URL, anon (publishable) key, VAPID public key.
7. Edge Functions: "notify" adlı fonksiyon oluştur, index.ts'i yapıştır, "Verify JWT" kapat.
   Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:e-postan), HOOK_SECRET (uzun rastgele metin).
8. Database > Webhooks: items tablosu, Insert, hedef notify fonksiyonu, header x-hook-secret = HOOK_SECRET.
9. Hatırlatma: Integrations > Cron: her 5 dakikada bir notify fonksiyonuna POST, aynı header, gövde {}.
10. public klasörünü Vercel'e yükle (klasör içinde: npx vercel --prod).
11. iPhone: Safari'de adresi aç > Paylaş > Ana Ekrana Ekle > uygulamayı aç > giriş yap > Bildirimleri aç.

Gizli anahtarları (VAPID private, HOOK_SECRET, service role) kimseyle paylaşma.
