// V4.3.125 Aşama 13: Gizlilik Politikası ve Kullanım Koşulları (Google Play uyumu). İçerik, sunucunun GERÇEKTE yaptıklarını yansıtır
// (bkz. accountErase.ts, userLog.ts, trust.ts, oauth.ts). İletişim adresi PRIVACY_EMAIL ortam değişkeninden gelir; yoksa uygulama içi destek yolu yazılır.
import { RETAINED } from './accountErase';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const shell = (title: string, body: string) => `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;background:#0b1530;color:#e8eefc;font:16px/1.55 system-ui,sans-serif;padding:16px}main{max-width:760px;margin:auto}h1{color:#f5c542;font-size:24px}h2{color:#f5c542;font-size:18px;margin-top:26px}a{color:#8fb8ff}li{margin:4px 0}.m{color:#9ab}nav a{margin-right:14px}</style>
<main><nav><a href="/gizlilik">Gizlilik Politikası</a><a href="/kosullar">Kullanım Koşulları</a><a href="/hesap-sil">Hesap Silme</a></nav>${body}</main></html>`;
const contact = (env: Record<string, string | undefined>) => env.PRIVACY_EMAIL ? `<a href="mailto:${esc(env.PRIVACY_EMAIL)}">${esc(env.PRIVACY_EMAIL)}</a>` : 'oyun içinde Ayarlar → Şikayetlerim (destek talebi) bölümü';
export const PRIVACY_VERSION = '2026-12-19';
export const privacyPage = (env: Record<string, string | undefined> = process.env) => shell('Gizlilik Politikası – Futbol İmparatorluğu', `<h1>Gizlilik Politikası</h1><p class="m">Futbol İmparatorluğu – Teknik Direktör · Sürüm ${PRIVACY_VERSION}</p>
<p>Bu politika, oyunun hangi verileri neden işlediğini ve haklarınızı açıklar. Oyun 13 yaşından küçük çocuklara yönelik değildir; 13 yaş altı olduğunu öğrendiğimiz hesaplar silinir.</p>
<h2>Topladığımız veriler</h2><ul>
<li><b>Hesap:</b> kullanıcı adı, şifre (yalnız tek yönlü karma/bcrypt olarak), isteğe bağlı e-posta; Google/Facebook ile girişte sağlayıcının verdiği benzersiz kimlik ve maskelenmiş e-posta.</li>
<li><b>Oyun verisi:</b> kulüp, kadro, ilerleme, Altın/Elmas bakiyeleri, bulut kaydı ve yedekler, klan/arkadaş bilgileri, pazar ve işlem kayıtları.</li>
<li><b>Kullanıcı içeriği:</b> sohbet mesajları, kulüp/klan adları, şikayet ve destek metinleri.</li>
<li><b>Teknik veri:</b> cihaz tanımlayıcısı (oyun içi), uygulama sürümü, platform, kısaltılmış IP (son iki sekizli maskelenir) ve son istekler günlüğü (kullanıcı başına en fazla ${300} kayıt), bildirim jetonu (bildirimleri açtıysanız).</li>
<li><b>Satın alma:</b> Google Play satın alma jetonu ve sipariş bilgisi (doğrulama için). Kart bilgilerinizi biz görmeyiz; ödeme Google Play tarafından işlenir.</li></ul>
<h2>Verileri nasıl kullanırız</h2><p>Oyunu sunmak, hesabınızı ve bulut kaydınızı korumak, hile/kötüye kullanım ve dolandırıcılığı önlemek, topluluğu denetlemek, satın almaları doğrulamak ve hataları gidermek için. Verilerinizi satmayız; kişiselleştirilmiş reklam profili oluşturmayız.</p>
<h2>Üçüncü taraflar</h2><ul><li>Google Play (satın alma ve uygulama dağıtımı), Google/Facebook (yalnız isteğe bağlı giriş), Firebase Cloud Messaging (bildirimler, yalnız etkinse), ödüllü reklam sağlayıcısı (reklamlar etkinse). Bu hizmetler kendi politikalarına tabidir.</li><li>Verileri yalnız yukarıdaki amaçlar için ve gereken ölçüde paylaşırız; yasal zorunluluk hâlinde yetkili makamlara verilebilir.</li></ul>
<h2>Saklama ve silme</h2><ul><li>Hesabınızı oyun içinden (Ayarlar → Güvenlik / Gizlilik → Hesabı sil) veya <a href="/hesap-sil">web sayfasından</a> silebilirsiniz. Silinince bulut kaydı ve yedekler, profil, cihaz kayıtları, arkadaşlıklar, bildirim jetonları, pazar ilanları ve klan üyeliği kalıcı olarak silinir; klan lideriyseniz liderlik devredilir.</li>
<li>Şu kayıtlar kişisel ad olmadan, anonim sayısal kimlikle saklanabilir: ${RETAINED.map(esc).join('; ')}.</li>
<li>Silme isteği kimlik doğrulamasıyla (şifre veya Google/Facebook yeniden doğrulaması) yapılır ve geri alınamaz. Cihazınızdaki yerel kayıt sizde kalır.</li></ul>
<h2>Haklarınız</h2><p>Verilerinize erişim, düzeltme, silme ve itiraz haklarınız vardır. Talepler için: ${contact(env)}.</p>
<h2>Güvenlik</h2><p>İletişim şifreli bağlantıyla yapılır; ekonomi ve kart sahipliği sunucuda doğrulanır. Hiçbir sistem tamamen risksizdir; bir ihlal fark ettiğimizde gereken bildirimleri yaparız.</p>
<h2>Değişiklikler</h2><p>Politika güncellenirse sürüm tarihi değişir; önemli değişiklikler oyun içinde duyurulur.</p>`);
export const termsPage = (env: Record<string, string | undefined> = process.env) => shell('Kullanım Koşulları – Futbol İmparatorluğu', `<h1>Kullanım Koşulları</h1><p class="m">Sürüm ${PRIVACY_VERSION}</p>
<h2>Sanal ürünler</h2><p>Altın, Elmas, paket ve kartlar yalnız oyun içinde kullanılır; <b>nakit değeri yoktur</b>, gerçek paraya çevrilemez, oyuncular arasında gerçek para karşılığı alınıp satılamaz. Google Play'den yapılan satın almalar Google'ın iade kurallarına tabidir; teslim edilmiş sanal ürünler, yasaların izin verdiği ölçüde iade edilmez.</p>
<h2>Topluluk kuralları (kullanıcı içeriği)</h2><ul><li>Nefret söylemi, taciz, tehdit, cinsel veya şiddet içeren içerik, kişisel bilgi paylaşımı, dolandırıcılık ve spam yasaktır.</li><li>Hile, hesap/ürün satışı, hesap paylaşımı, çoklu hesapla haksız avantaj ve işbirliği (collusion) yasaktır.</li></ul>
<h2>Şikayet, engelleme ve denetim</h2><ul><li>Her sohbet mesajını/oyuncuyu oyun içinden <b>şikayet edebilir</b> ve <b>engelleyebilirsiniz</b>.</li><li>Otomatik filtre ve moderatörler içeriği inceler; ihlalde uyarı, susturma veya geçici kısıtlama uygulanır. Kalıcı yasak otomatik verilmez; her yaptırım için itiraz edebilirsiniz (Ayarlar → Şikayetlerim).</li><li>Çocukların güvenliğini tehlikeye atan içerik derhâl kaldırılır ve gerekirse yetkililere bildirilir.</li></ul>
<h2>Hesap ve sorumluluk</h2><p>Hesabınızdan siz sorumlusunuz. Kuralları ihlal eden hesaplar kısıtlanabilir. Hizmet "olduğu gibi" sunulur; kesintisiz çalışma garanti edilmez; yasaların izin verdiği ölçüde sorumluluğumuz sınırlıdır. Koşullar değişebilir; devam eden kullanım yeni koşulların kabulüdür.</p>
<h2>İletişim</h2><p>${contact(env)}.</p>`);
