# V4.0.3 toast/uyarı envanteri

Tüm `notify(...)` çağrıları ortak yönlendiriciden geçer (`web-app/src/game/alerts.ts` → `routeNotify`). Uyarı niteliğindekiler onaylı pencereye, mikro geri bildirimler (kopyalandı/kaydedildi) sessiz toast olarak kalır. Metinler çoğunlukla çalışma anında (ERR sözlükleri, çeviri anahtarları) oluştuğu için sınıflandırma çalışma anında yapılır.

Toplam: 257 çağrı, 70 dosya.

| Dosya | Çağrı sayısı |
|---|---|
| screens/clanv2.tsx | 27 |
| screens/club.tsx | 18 |
| screens/saveSafety.tsx | 14 |
| screens/main.tsx | 10 |
| screens/account.tsx | 10 |
| screens/match.tsx | 10 |
| screens/more.tsx | 9 |
| screens/training.tsx | 8 |
| screens/support.tsx | 8 |
| screens/coachHub.tsx | 8 |
| screens/clanApplyUi.tsx | 7 |
| screens/clanCenter.tsx | 6 |
| screens/friends.tsx | 6 |
| screens/discipline.tsx | 5 |
| screens/health.tsx | 5 |
| screens/fdk.tsx | 5 |
| screens/calendar.tsx | 5 |
| screens/packs.tsx | 5 |
| screens/skorx.tsx | 4 |
| screens/national.tsx | 4 |
| screens/templates.tsx | 4 |
| screens/v34.tsx | 4 |
| screens/myTeams.tsx | 4 |
| screens/adFlow.tsx | 3 |
| screens/gmarket.tsx | 3 |
| game/alerts.ts | 2 |
| screens/legends.tsx | 2 |
| screens/contracts.tsx | 2 |
| screens/community.tsx | 2 |
| screens/stadiumTier.tsx | 2 |
| screens/favTeam.tsx | 2 |
| screens/lineupFix.tsx | 2 |
| screens/press.tsx | 2 |
| screens/specialists.tsx | 2 |
| screens/loans.tsx | 2 |
| screens/jobs.tsx | 2 |
| screens/autotd.tsx | 2 |
| screens/stadiumCatalog.tsx | 2 |
| screens/transferWindow.tsx | 2 |
| screens/fanClub.tsx | 2 |
| screens/bank.tsx | 2 |
| screens/officialSquad.tsx | 2 |
| screens/fitness.tsx | 2 |
| screens/seasonPass.tsx | 2 |
| screens/notifcenter.tsx | 2 |
| main.tsx | 1 |
| ui/ContractTable.tsx | 1 |
| ui/MarketPicker.tsx | 1 |
| ui/common.tsx | 1 |
| ui/TransferDeals.tsx | 1 |
| game/adminSync.ts | 1 |
| game/matchservice.ts | 1 |
| screens/goals.tsx | 1 |
| screens/oppAnalysis.tsx | 1 |
| screens/academy.tsx | 1 |
| screens/assistantRules.tsx | 1 |
| screens/celebrate.tsx | 1 |
| screens/stock.tsx | 1 |
| screens/productPanel.tsx | 1 |
| screens/cups.tsx | 1 |
| screens/squad.tsx | 1 |
| screens/wageReq.tsx | 1 |
| screens/locker.tsx | 1 |
| screens/stadiumSystems.tsx | 1 |
| screens/staffMarket.tsx | 1 |
| screens/cards.tsx | 1 |
| screens/clanContrib.tsx | 1 |
| screens/matchTimeCard.tsx | 1 |
| screens/guide.tsx | 1 |
| screens/away.tsx | 1 |
