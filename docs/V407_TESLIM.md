# V4.0.7 Teslim Raporu (16 aşama)

Bu belge, `GUNCEL_TAM_ASAMALI_PROMPT` içindeki 16 aşamanın durumunu dürüstçe özetler. "Test edildi" yalnızca otomatik testte doğrulananlar içindir; gerçek Android/FCM/AdMob/Billing/Google/Facebook/Postgres ortamı bu çalışmada YOKTU, ilgili maddeler "dış yapılandırma" olarak işaretlidir.

## Kurulum ve derleme

- Sunucu (VPS): `cd /root/futbol2 && git pull && docker compose up -d --build`
- Web önizleme: depo kökünde `VITE_SERVER_URL=https://futbol.turkuazads.com npm run build:web` (dev bayrağı YOK).
- Android APK: GitHub Actions `android.yml` (APK: https://github.com/feritbycn/futbol2/releases/tag/latest-android). Yerelde: `npm run build:web && cd web-app && npx cap sync android && cd android && ./gradlew assembleDebug`.
- Testler: `npx vitest run` (kök). Tip denetimi: `cd server && npx tsc --noEmit -p .`, `cd web-app && npx tsc --noEmit -p .`, `cd shared && npx tsc --noEmit -p .`.
- Paket görsellerini yeniden üretmek: `python3 tools/gen_pack_art.py` (çıktı `web-app/public/assets/packs/*.webp`).

## Aşama durumu

| # | Konu | Durum | Not |
|---|------|-------|-----|
| 1 | Kullanıcı adı yerine takım adı | Tamam, test edildi | Giriş adı gizli (`fi########`); görünen ad = takım adı (`DisplayNames`). |
| 2 | Otomatik oyuncu ID (FI-########) | Tamam, test edildi | Benzersizlik KV birincil anahtarı + `kvPutIfAbsent`; ayrı SQL kısıtı/gerçek Postgres testi yok. Eski hesaplar ilk girişte ID alır. |
| 3 | Üst menü/profil | Tamam | Takım arması+adı+seviye, klan arması+adı. 18 temsili Süper Lig arması (ek talimat) ENTEGRE EDİLMEDİ. |
| 4 | Test kullanıcısı + maç bekleme atlama | Tamam, test edildi | Yönetimden yetki; yalnız yetkili hesap; test kariyeri global sıralamadan hariç. Klan ekonomisi/pazar izolasyonu yapılmadı. |
| 5 | Antrenmanda çevrilebilir oyuncu kartı | Tamam, test edildi | |
| 6 | Antrenman bilgileri | Tamam, test edildi | Gerçek neden/ilerleme gösterilir. |
| 7 | Taşma düzeltmeleri | Kısmen | Transfer kartı ve antrenman ekranı doğrulandı (844×390, 1024×768). TD arama boşluğu, paket/gözlemci ekranı boşluk düzeni ayrıca taranmadı. |
| 8 | Global sıralama + ilk 3 efekt | Tamam, test edildi | Podyum iptal (kullanıcı revizyonu); altın/gümüş/bronz isim efektleri. Kulüp değeri/para varlığı/kazanma oranı kategorileri, lig süzgeci, formül düzenleme, klan savaş puanı YAPILMADI. |
| 9 | TD satışı | Tamam, test edildi | %50–70 sabit teklif, kesinti, sezonluk limit, atomik, idempotent; sunucuda satış kaydı. |
| 10 | TD fiyat/denge | Tamam, test edildi | 1★…5★ aralıkları şartnameye göre; yalnız yeni değerlemelere uygulanır, eski sözleşmeler yeniden fiyatlanmadı. |
| 11 | Modern futbolcu paketleri | Tamam, test edildi | 11 paket görseli, içerik/olasılık penceresi, atlanabilir açılış animasyonu, hareket azaltma. |
| 12 | Paket bakiye hatası | Tamam, test edildi | Fiyat ve düşülen bakiye aynı birimde; yönetimden paket başına birim; eksik/sonrası gösterimi; çift ücret yok. |
| 13 | Gözlemci reklamla −%50 | Tamam (mantık+sunucu test edildi); gerçek reklam DIŞ YAPILANDIRMA | Kalan sürenin %'si, araştırma başına hak, günlük limit, sunucuda bitiş hesabı. AdMob eklentisi yoksa buton kapalı, sahte ödül yok. Kademe süresi/ücret/kapasite ayarları eklenmedi. |
| 14 | $ ekonomisi | Tamam, test edildi | Etiket TL→$, 1:1; yedekli, tekrarlanabilir geçiş + geri alma + denetim; eski kayıtlar TL kalır. Etiketsiz bazı sayılar ayrıca taranmadı. |
| 15 | Açıklayıcı yönetim logları | Tamam, test edildi | Yeni sütunlar, süzgeçler, ayrıntı penceresi, formül korumalı CSV, maskeleme. Cihazda yerel olaylar sunucuda olmadığı için kaydı yok; correlation ID üretilmiyor. |
| 16 | Genel test + teslim | Bu belge | Bkz. aşağıdaki test raporu. |

## Veri geçişi ve geri alma

- **Para birimi ($):** Yönetim → Ekonomi Yönetimi → "Para birimi geçişi". Geçiş önce tüm oyuncu bakiyelerini `eco:currency:backup:<id>` altına yedekler, toplamı doğrular ve `eco:currency` kaydını yazar (denetim: `eco.currency.migrate`). Bakiyeler DEĞİŞMEZ (1:1). Aynı geçiş ikinci kez çalıştırılırsa hiçbir şey yapmaz. Geri alma: aynı ekrandan "Etiket geçişini geri al" (yalnız etiket kaydını siler). Defterdeki iç para kimliği `TL` olarak kalır (kullanıcıya görünmez).
- **İstemci:** İlk açılışta kayda `curMig` işareti düşer; işaretten önceki defter satırları "TL" etiketli kalır.
- **Oyuncu ID:** Eski hesaplar ilk `/api/me` veya girişte ID alır; geri alma gerekmez (yeni alan).
- **TD fiyatları:** Mevcut TD'lerin maaş/sözleşmesi korunur; yeni fiyat yalnız yeni işe alım/satışta.
- **Paket para birimi:** Yönetimden değiştirilebilir; varsayılan bronz/gümüş/altın = $, premium ve özel = altın. Eski envanterdeki paketler satın alındıkları birimle kayıtlıdır.

## Bilinen sınırlar ve dış yapılandırma

- Gerçek AdMob ödüllü reklam, FCM bildirim, Play Billing, Google/Facebook girişi, gerçek PostgreSQL ve fiziksel Android cihaz bu çalışmada test EDİLEMEDİ.
- Genel sohbet oyunda yoktur.
- İsim efektlerinin animasyonu gözle doğrulanmadı (yalnız kod/test).
- Ekonomi simülasyonu tek bir bot politikasıyla yapıldı (1/7/30 tur); gerçek oyuncu davranışı farklı olabilir.
- 18 temsili Süper Lig arması (ek talimat, ayrı ZIP) entegre edilmedi; varlıklar depoya eklenmedi.
