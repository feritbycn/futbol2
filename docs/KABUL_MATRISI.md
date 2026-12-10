# Kabul Matrisi — Şartname 04_EKRAN_ESLESTIRME (62 madde) × kanıt

Her satır: öncelik, özellik, tasarım PNG, kabul koşulu, uygulayan commit, **o committe eklenen/değişen otomatik testler** ve durum. "Testli" = vitest ile geçen otomatik test; **gerçek cihaz/FCM/AdMob/Billing/VPS ile denenmiş anlamına gelmez**. Dış anahtar/ortam gerektirenler ayrıca işaretlidir.

Katmanlar (ön yüz / sunucu / DB / API) için ilgili commit diff'ine bakın: `git show <commit> --stat`.

| # | Ö | Özellik | Tasarım PNG | Commit | Test dosyaları | Durum | Dış ihtiyaç / not |
|---|---|---|---|---|---|---|---|
| 1 | P0 | Kayıt ve yedekleme | 01_kayit_guvenligi.png | 1d54df5 | saveguard.test.ts | ✅ Testli | Kabul metni cihaz/dış servis içeriyor: otomatik kısım testli, gerçek ortam doğrulaması yok. |
| 2 | P0 | Sürüm ve dağıtım | 02_surum_dagitim.png | e23f446 | release-gate.test.ts | ✅ Testli | Monoton sürüm ve yayın kapısı testli; imzalı release için keystore gerekir (dış yapılandırma); Actions TEST imzalı APK üretir. |
| 3 | P0 | Sunucu güvenlik merkezi | 03_sunucu_guvenlik.png | c29a3c7 | pg-integration.test.ts, security.test.ts | ✅ Testli |  |
| 4 | P0 | Canlı maç — arka planda | 04_canli_mac.png | 327a667 | matchservice.test.ts | ✅ Testli | Canlı maç servisi testli; gerçek cihazda arka plan/uygulama kapatma davranışı denenmedi. |
| 5 | P0 | Maç kurtarma ve devam | 05_mac_kurtarma.png | 209466e | live-recovery.test.ts, matchservice.test.ts | ✅ Testli | Kurtarma/telafi testli; gerçek cihaz saati/kapanış denenmedi. |
| 6 | P1 | Kariyer takvimi | 06_kariyer_takvimi.png | 7453aee | calendar.test.ts | ✅ Testli |  |
| 7 | P1 | Klan takvimi | 07_klan_takvimi.png | 5f9cad5 | clan-calendar.test.ts | ✅ Testli |  |
| 8 | P1 | Menajer profili | 08_menajer_giris.png | b639c6b | manager-profile.test.ts | ✅ Testli |  |
| 9 | P1 | Takımlarım | 09_takimlarim.png | 993250b | teams.test.ts | ✅ Testli |  |
| 10 | P1 | Resmi klan kadrosu | 10_online_kadro.png | dc1b856 | official-squad.test.ts, war.test.ts | ✅ Testli |  |
| 11 | P1 | Otomatik teknik direktör | 11_otomatik_td.png | b69b877 | auto-td.test.ts | ✅ Testli |  |
| 12 | P1 | Klan turnuvaları | 12_klan_turnuva.png | 1d3598e | tourney-v3.test.ts | ✅ Testli |  |
| 13 | P1 | Şampiyonluk ödülleri | 13_odul_dagitim.png | b4c0db0 | clan.test.ts | ✅ Testli |  |
| 14 | P1 | Şampiyonluk çerçeveleri | 14_sampiyon_cerceve.png | 532ee7c | frames.test.ts | ✅ Testli |  |
| 15 | P1 | Klan merkezi ve kapasite | 15_klan_merkez.png | 485f3cf | clan-center.test.ts, clan.test.ts, server.test.ts | ✅ Testli |  |
| 16 | P1 | Klan görevleri | 16_klan_gorev.png | 9d96592 | clan-tasks.test.ts | ✅ Testli |  |
| 17 | P1 | Günlük klan desteği | 17_klan_reklam.png | 0836d8c | clan-ads-v3.test.ts | ✅ Testli | Kabul metni cihaz/dış servis içeriyor: otomatik kısım testli, gerçek ortam doğrulaması yok. |
| 18 | P1 | Klan finans merkezi | 18_klan_finans.png | 927c4c0 | clan-finance-v3.test.ts | ✅ Testli |  |
| 19 | P1 | Stadyum kataloğu | 19_stadyum_katalog.png | b8a1457 | stadium-models.test.ts | ✅ Testli |  |
| 20 | P1 | Stadyum geliştirme | 20_stadyum_teknik.png | 8c68c42 | stadium-systems.test.ts | ✅ Testli |  |
| 21 | P1 | Stadyum satın alma ve takas | 21_stadyum_takas.png | 5cb095f | stadium-systems.test.ts, stadium-trade.test.ts | ✅ Testli |  |
| 22 | P1 | Klan stadyumu | 22_klan_stadyum.png | 94ca397 | clan-stadium.test.ts | ✅ Testli |  |
| 23 | P1 | Bilet ve işletme merkezi | 23_bilet_isletme.png | 83b96a3 | tickets-biz.test.tsx | ✅ Testli |  |
| 24 | P1 | Taraftar merkezi | 24_taraftar.png | 9e14117 | fans-team.test.ts | ✅ Testli |  |
| 25 | P1 | Klan tesisleri | 25_klan_tesis.png | e21259e | clan-facilities.test.ts | ✅ Testli |  |
| 26 | P1 | Teknik ekip ve personel | 26_personel.png | c705881 | clan-staff.test.ts, staff-v3.test.ts | ✅ Testli |  |
| 27 | P1 | Sponsor ve yayın | 27_sponsor.png | a40aa4c | clan-sponsors.test.ts, sponsor-team-v3.test.ts | ✅ Testli |  |
| 28 | P1 | Takım kupaları | 28_takim_kupa.png | b822918 | cups-team.test.ts | ✅ Testli |  |
| 29 | P1 | Kupa müzesi | 29_kupa_muzesi.png | cf091af | cup-museum.test.ts | ✅ Testli |  |
| 30 | P1 | Yaşayan futbol dünyası | 30_haberler.png | 69b35b1 | news-world.test.ts | ✅ Testli |  |
| 31 | P1 | Basın ve yönetim kararları | 31_basin_karar.png | 64adc26 | press-v3.test.ts | ✅ Testli |  |
| 32 | P1 | Sen yokken neler oldu? | 32_sen_yokken.png | 6c93390 | away-v3.test.ts | ✅ Testli |  |
| 33 | P1 | Kalıcı transfer pazarı | 33_transfer.png | 6b6b573 | world-market.test.ts | ✅ Testli |  |
| 34 | P1 | Sözleşme merkezi | 34_sozlesme.png | 894a2d3 | contracts-v3.test.ts | ✅ Testli |  |
| 35 | P1 | Akademi ve gözlemciler | 35_akademi.png | eef0354 | academy-v3.test.ts | ✅ Testli |  |
| 36 | P1 | Soyunma odası | 36_soyunma_odasi.png | 71ed28d | locker-v3.test.ts | ✅ Testli |  |
| 37 | P1 | SkorX • ücretsiz tahmin | 37_skorx.png | faa9f50 | skorx-v3.test.ts | ✅ Testli |  |
| 38 | P1 | Arkadaşlar ve mesajlar | 38_sosyal.png | d11c224 | social-v3.test.ts | ✅ Testli |  |
| 39 | P1 | Klan üye katkıları | 39_katki_siralama.png | 57f06f0 | clan-contrib-v3.test.ts | ✅ Testli |  |
| 40 | P1 | Global sıralamalar | 40_global_siralama.png | 35fbbc8 | global-rank-v3.test.ts | ✅ Testli |  |
| 41 | P1 | Disiplin merkezi | 41_disiplin.png | 5dc54be | discipline-v3.test.ts, game.test.ts | ✅ Testli |  |
| 42 | P1 | Mağaza ve disiplin ürünleri | 42_magaza.png | be3d6f3 | shop-v3.test.ts | ✅ Testli | Sunucu doğrulama/tx testli; gerçek Google Play Billing için Play Console + anahtar gerekir (dış yapılandırma). |
| 43 | P1 | Envanterim | 43_envanter.png | 4a5535c | shop-v3.test.ts | ✅ Testli | Kabul metni cihaz/dış servis içeriyor: otomatik kısım testli, gerçek ortam doğrulaması yok. |
| 44 | P1 | Sağlık merkezi | 44_saglik.png | 0732d5a | health-v3.test.ts | ✅ Testli |  |
| 45 | P1 | Kondisyon ve motivasyon | 45_kondisyon_moral.png | a26ebe1 | fitness-v3.test.ts | ✅ Testli |  |
| 46 | P1 | Geliştirme hızlandırıcıları | 46_hizlandirma.png | d1ed537 | game.test.ts, speedup-v3.test.ts | ✅ Testli |  |
| 47 | P1 | Reklam ve avantaj yönetimi | 47_reklam_ayar.png | 2198967 | ads-v3.test.ts | ✅ Testli | Sunucu SSV akışı testli (sahte imza ile); gerçek AdMob birimi/SSV anahtarı gerekir (dış yapılandırma). |
| 48 | P1 | Bildirim merkezi | 48_bildirim.png | 38332c0 | push-v3.test.ts | ✅ Testli | Sunucu kuyruğu/jeton yaşam döngüsü testli; gerçek FCM gönderimi için Firebase anahtarı gerekir (dış yapılandırma). |
| 49 | P1 | Yönetim paneli | 49_admin_panel.png | 79608f2 | admin-rbac-v3.test.ts, server.test.ts, social-v3.test.ts | ✅ Testli |  |
| 50 | P2 | Yönetim kurulu ve sezon hedefleri | 50_yonetim_hedef.png | 5c9be2d | board-v3.test.ts | ✅ Testli |  |
| 51 | P2 | Futbolcu kariyer geçmişi | 51_futbolcu_kariyer.png | b0f9330 | career-v3.test.ts | ✅ Testli |  |
| 52 | P2 | Maç öncesi rakip analizi | 52_rakip_analiz.png | a9db617 | oppanalysis-v3.test.ts | ✅ Testli |  |
| 53 | P2 | Sezon sonu ödül töreni | 53_odul_toreni.png | fe30639 | awards-v3.test.ts | ✅ Testli |  |
| 54 | P2 | Kulüp efsaneleri | 54_kulup_efsane.png | 6f074a9 | legends-v3.test.ts | ✅ Testli |  |
| 55 | P2 | Banka ve finansal fair play | 55_banka.png | 9690154 | bank-v3.test.ts | ✅ Testli |  |
| 56 | P2 | Milli takım teknik direktörlüğü | 56_milli_takim.png | 5139558 | national-v3.test.ts | ✅ Testli |  |
| 57 | P2 | Transfer dönemi son günü | 57_transfer_son_gun.png | 83f1bc7 | transfer-window-v3.test.ts | ✅ Testli |  |
| 58 | P2 | Menajer eğitimi | 58_egitim.png | 072b74b | career-v3.test.ts, guide-v3.test.ts | ✅ Testli |  |
| 59 | P2 | Transfer takip ve karşılaştırma | 59_transfer_favori.png | 77c034b | watch-v3.test.ts | ✅ Testli |  |
| 60 | P2 | Kadro ve taktik şablonları | 60_kadro_sablon.png | b96defb | templates-v3.test.ts | ✅ Testli |  |
| 61 | P2 | Taraftar dernekleri | 61_taraftar_etkinlik.png | fb74947 | fanclub-v3.test.ts | ✅ Testli |  |
| 62 | P2 | Geri bildirim ve kariyer kayıtları | 62_geri_bildirim.png | cb20466,a3d57a8 | careers-v3.test.ts, feedback-v3.test.ts | ✅ Testli | Redaksiyon/izin/limit sunucuda testli; gerçek e-posta/harici destek kanalı yok. |

Özet: ✅ 62 · 🟡/❌ 0. Kabul metinleri: `/04_EKRAN_ESLESTIRME.csv`.

## Kritik uçtan uca akışlar (64/64 şartı) → mevcut otomatik kanıt
| Akış | Kanıt (test dosyası) | Durum |
|---|---|---|
| İki hesaplı klan maçı → ödül → kasa | `war.test.ts`, `tourney-v3.test.ts`, `events-v3.test.ts` (turnuva ödülü: her üyeye tek bildirim, çift kredi yok, defter doğrulanır) | ✅ testli |
| …→ sponsor / taraftar / stadyum zinciri | `clan-sponsors.test.ts`, `clan-stadium.test.ts`, `fans-team.test.ts` ayrı ayrı | 🟡 tek kesintisiz zincir olarak koşulmadı; halkalar ayrı testli |
| Takımsız kayıt → iki takım | `manager-profile.test.ts`, `teams.test.ts` | ✅ testli |
| Aktif maçtan çık → dön → uygulamayı kapat → tek sonuç | `matchservice.test.ts`, `live-recovery.test.ts`, `calendar.test.ts` | ✅ testli (sunucu/istemci mantığı; gerçek cihazda uygulama kapatma denenmedi) |
| Eski kayıt migration'ı | `saveguard.test.ts`, `career-v3.test.ts`, `pg-integration.test.ts` (gerçek PostgreSQL) | ✅ testli |
| Reklam/ürün limitleri ve resmi kadro izolasyonu | `disc-server.test.ts`, `ads-v3.test.ts`, `official-squad.test.ts`, `shop-v3.test.ts` | ✅ testli |
| Günlük giriş 15/20 → 200 TL tek sefer | `clan.test.ts` ("15. giriş yalnız +200, sonrası çift ödeme yok") | ✅ testli |
| Ekonomi simülasyonları (klan 20/30/50 üye, takım yeni/orta/ileri, stadyum 10–1000) | `economy-v3.test.ts` | ✅ testli (365 gün klan simülasyonu koşulmadı) |

## Dış yapılandırma / cihaz gerektirenler (test edildi DENMEZ)
Gerçek Android cihazda APK kurulum/güncelleme · FCM gönderimi · AdMob ödüllü reklam · Google Play Billing · gerçek VPS + HTTPS · imzalı release (keystore). Sunucu mantığı sahte/test girdisiyle testlidir; gerçek servisle denenmemiştir.

## Bilinen eksikler (dürüst liste)
- 14 dilde yalnız ~90 anahtar çevrili; yeni metinler tr/en'dedir, diğer diller İngilizceye düşer. Arapça RTL yönü vardır.
- Olay defteri (`server/src/events.ts`) şimdilik yalnız turnuva-ödül yoluna bağlı; maç/sponsor/maaş/bilet vb. mevcut anahtarlı defterlerle çift gelirden korunur, tek tek olaya taşınmadı.
- Klan gerçek zamanı ile serbest kariyer sanal günü yalnızca `mode` alanıyla ayrılır.
- Otomatik erişilebilirlik denetimi (44 dp/kontrast) yapılmadı; ekran görüntüleri 390 px ve 768 px genişlikte alındı, sayfa hatası yok (`docs/screenshots/v3`). Emülatör/gerçek cihaz görüntüsü yok.
- Playwright kabul betikleri depoda değildir; görüntüler tek seferlik bir betikle alındı.
