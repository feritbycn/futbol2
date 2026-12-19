# V4.3.131 – Aşama 1 ve 2 (güvenlik) durum raporu

## Yapılanlar
**Aşama 1 – Doğrulanmamış Altın**
- `server/src/trust.ts`: doğrulanmamış artış limiti 5M/eşitleme ve 100M/gün yerine **0**. Yeni hesap yalnızca bir kez başlangıç bütçesi (250.000) ile güvenilir sayılır. Mevcut hesapların daha önce kabul edilmiş bakiyesi **korunur** (silme/geri alma yok).
- `server/src/earnCaps.ts` (yeni): istemcinin bildirdiği kazanç kategorileri sunucuda doğrulanır: tanınmış gelir kategorisi (maç, lig/ödül, kupa, bilet, kombine, sponsor, yayın, satış, görev…) **eşitleme başına** ve **sunucu gününe göre günlük** sınıra kadar “doğrulanmış kredi” olur; sınırı aşan kısım ve tanınmayan kategoriler (admin, other, uydurma) KARANTİNAYA girer (harcanamaz, silinmez) ve yönetim panelinde gerekçeli `earn_unverified` / `gold_quarantine` şüpheli kaydı oluşur. Telefon saati sınırı etkilemez (gün sunucu saatinden). Sınırlar yönetici tarafından `earn:caps` ile değiştirilebilir.
- Çevrimdışı kariyer aynen çalışır; doğrulanamayan çevrimdışı kazanç çevrimiçi pazarda/klanda harcanamaz.

**Aşama 2 – Kart sahipliği**
- `server/src/gmarket.ts`: sunucu sicilinde olmayan kartın ilk satış girişimi artık anında sahiplik vermez: sert tutarlılık denetimi (GEN↔özellikler), üretimde günde 5 / ömür boyu 60 talep, **24 saat bekleme**, GEN ≥ 88 için **yönetici onayı**, yönetim panelinde `legacy_card_claim` kaydı. Yönetici “temiz” derse kart `cleared`, “onaylı şüphe” derse `rejected` (satılamaz). Kayıtlı kartı başka hesap satamaz (`not_owner`).

## Test sonuçları
- Yeni: `tests/security-v43131.test.ts` (2), güncellenen: `gold-trust-v43125` (10), `admin-ops-v1` (16) — geçti. Tam paket (önceki koşu): 2152/2153; tek hata yukarıdaki beklenen davranış değişikliğiydi, test güncellenip yeniden geçti.

## Yapılmayanlar / sınırlar (dürüst)
- **Gerçek sunucu-otoriter finans YOK.** Oyun hâlâ istemci-kayıtlı; sunucu maç/lig sonucunu yeniden hesaplamıyor, yalnızca kategori+sınır doğruluyor. Değiştirilmiş APK, sınır içinde (günde birkaç milyon) hâlâ şişirebilir; sınır içi kısım bundan sonra engellenmez ama panelde görünür.
- Elmas bakiyesi sunucu-otoriter yapılmadı (yalnız satın alma token’ı sunucuda doğrulanıyor; mevcut durum).
- Kartların geliştirme/transfer geçmişinin tamamı sunucu siciline henüz taşınmadı; pazar sicili dışındaki (yerel) geliştirmeler doğrulanmıyor. İlk 11’de aynı oyuncunun çoklu pozisyonu engeli bu sürümde yok.
- Aşama 3–12 (ekonomi yeniden ayarı, finans defteri tamamlama, oyuncu gelişimi, transfer pazarı PostgreSQL atomikliği, Google Play Billing eklentisi, üretim/yük testleri, Android yayın) **tamamlanmadı**; 8–10 dış erişim gerektirir.
