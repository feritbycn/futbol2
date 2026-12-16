# Karşılıklı AI sohbet senaryosu üreticisi → server/src/chatConvData.ts
# Her konu için elle yazılmış "bilgi kartları" (soru x2, cevap x2, üçüncü karakter ipucu) farklı kalıplarla 2-6 mesajlık senaryolara dönüştürülür.
import json, re, hashlib, sys
F = {}
def T(name, *facts): F[name] = facts
T('klan_sistemi',
 ('klana nasıl katılıyoruz','klan olayı nasıl işliyo yeni başladım','klan bölümünden keşfete girip bi klan seçersin','menüden klan sekmesine gir, keşfet kısmında klanlar listeleniyor','klan seçerken üye kapasitesine ve şartlarına da bak'),
 ('klanda ne işe yarıyo','klana girmenin faydası var mı','birlikte görev yapıp savaşlara katılıyorsun','klan görevleri ve savaşlar var, haftalık puana katkı yapıyor','aktif bi klan olursa daha çok şey yapabiliyosun'),
 ('kendi klanımı kurabilir miyim','klan kurmak için ne lazım','klan sekmesinden kurabiliyosun','kurulum ekranı var oradan ad ve tag seçiyosun','tag kısa ve akılda kalıcı olsun bence'),
 ('klandan nasıl ayrılırım','yanlış klana girdim çıkabilir miyim','klan ekranında ayrıl seçeneği var','klan sayfasından ayrılabiliyosun, sonra başka klana başvurursun','çıkmadan önce bekleyen savaş var mı bi bak'),
 ('klan lideri kim oluyo','klanda yetkiler nasıl dağılıyo','kuran kişi lider oluyo','lider yardımcılara yetki verebiliyor','yardımcıların yetkisi değişebiliyor klan ekranında görürsün'),
 ('klan sıralaması neye göre','klanlar sıralamada nasıl yükseliyo','haftalık klan puanına göre sıralanıyor','savaş ve görevlerden gelen puan toplanıyor','her hafta başı sıralama yenileniyor'),
 ('klan içinde sohbet var mı','klan sohbeti nerde','klan ekranında sohbet bölümü var','klan sayfasından klan sohbetine girebilirsin','klan sohbetinde de kurallar aynı, saygılı yaz'))
T('klan_basvurulari',
 ('klana başvuru yapmam mı lazım','başvurmadan girilir mi','evet klanın şartlarına da bak','çoğu klan başvuruyla alıyo, şartları sağlaman lazım','minimum menajer seviyesi şartı olabiliyor'),
 ('başvurum ne zaman kabul edilir','başvuru yaptım cevap gelmedi','lider ya da yardımcılar bakınca cevap verir','klan yetkilileri başvuruları inceliyo biraz bekle','aynı anda çok başvuru yapma bence'),
 ('başvuruyu geri çekebilir miyim','yanlış klana başvurdum','başvurularım kısmından iptal edebilirsin','klan ekranında bekleyen başvurunu görüp iptal edersin','sonra doğru klana başvurursun'),
 ('menajer seviyem düşük klan almıyo','klan neden beni reddetti','seviye şartı vardır ona bak','minimum menajer seviyesi şartı koyuyolar','biraz seviye kasınca başvur tekrar'),
 ('hangi klan iyi','klan önerisi var mı','aktif ve kapasitesi boş olan bi klan seç','başarı oranı ve son 7 gün aktifliğine bak','kalabalık ama aktif klanlar daha eğlenceli'),
 ('klan dolu yazıyo','dolu klana başvurulmuyo mu','kapasite doluysa başvuru kapalı oluyo','yer açılana kadar başka klan bak','sonra tekrar bakarsan yer açılmış olabilir'),
 ('klana kabul edilince ne olacak','kabul edilince bildirim gelir mi','bildirim gelir klan ekranından görürsün','kabul edilince klan üyesi oluyosun hemen','girince klan kurallarını oku'))
T('klan_savaslari',
 ('klan savaşı ne zaman başlıyor','savaş saatini nerden görürüm','savaş ekranında zamanı yazıyo','klan lideri başlatınca başlıyo, ekrandan takip et','süre bir saat falan unutma'),
 ('savaşa en az kaç kişi lazım','5 kişi bulamıyoruz savaş olur mu','minimum 5 oyuncu lazım','5e 5 ya da 10a 10 şeklinde kadro kurulabiliyor','eksikse klan sohbetinden çağırın'),
 ('maçı ben mi başlatıyorum','savaş maçı otomatik mi oynanıyo','maçı kendin başlatman lazım','savaş ekranından maç başlat butonu var','süre bitmeden oyna son 5 dakikada otomatik tamamlanıyo'),
 ('rakip nasıl seçiliyo','eşleşme neye göre','güce göre eşleştiriyo','benzer güçteki klanlarla eşleşiyosun','kadro gücünü yükseltmek eşleşmeyi etkiler'),
 ('savaş bitince ödül var mı','savaşta ne kazanıyoz','klan puanı ve ödül veriyo','sonuca göre klan puanı geliyo, hak edenler ödülünü alıyo','katılmayanlar ödül alamıyo tabii'),
 ('aynı anda iki savaşa girebilir miyim','iki farklı savaş ekibi olur mu','aynı oyuncu iki savaşta olmaz','birden fazla ekip kurulabiliyo ama oyuncu tekrarlanmıyo','ekibi kurarken kimin başka savaşta olduğuna bak'),
 ('savaşa hatırlatma gelir mi','savaşı kaçırmak istemiyorum','son 10 dakikada bildirim geliyo','bildirimlerini açık tut hatırlatıyo','yine de saatini ekrandan kontrol et'))
T('klan_bagislari',
 ('klan bağışı nasıl yapılıyo','bağış nerden yapılır','klan ekranında bağış bölümü var','klan sayfasından bağış yapabiliyosun','bağış klan kasasını dolduruyo'),
 ('bağışın klana faydası ne','kasaya para atınca ne oluyo','kasa klanın gelişimine gidiyo','klan kasası klan geliştirmelerinde kullanılıyo','kasa boş kalırsa gelişme durur'),
 ('bağış yapmak zorunlu mu','herkes bağış yapıyo mu','zorunlu değil ama klana destek olur','mecbur değil istersen yaparsın','aktif üyeleri görünce herkes isteyerek yapıyo'),
 ('bağışta limit var mı','günde kaç kere bağış yapılır','limitleri bağış ekranında yazıyo','ekranda günlük sınır varsa görünüyor','bağış öncesi miktarı bi kontrol et'),
 ('kasada altın azaldı ne yapalım','kasayı nasıl doldururuz','üyeler bağış yapsın','herkes biraz bağış yapınca toparlıyo','lider harcamaları da takip etsin'),
 ('bağış yapanlar görünüyo mu','kim ne kadar bağışladı bakabilir miyim','klan ekranında katkılar görünüyo','üyelerin katkısı listede yazıyo','haftalık katkı da orda'))
T('klan_basarilari',
 ('klan başarıları neler','klan başarımı nasıl açılıyo','klan ekranında başarılar sekmesi var','klan olarak hedefleri tamamlayınca açılıyo','savaş kazanmak da başarılara sayılıyo'),
 ('klan kupası nasıl kazanılıyo','kupa sayısı neye göre artıyo','klan başarılarıyla artıyo','önemli hedefleri tamamlayınca kupa geliyo','kupa sayısı klan incelemede de görünüyo'),
 ('klan seviyesi nasıl artıyo','klan seviye atlamak için ne yapmalı','klan puanı toplayınca seviye artıyo','görev savaş ve katkılar seviyeyi yükseltiyo','seviye artınca yeni imkanlar açılıyo'),
 ('klan başarı oranı nedir','başarı oranı neyi gösteriyo','savaşların kaçını kazandığını gösteriyo','galibiyet oranını yüzde olarak veriyo','klan seçerken buna bakmak mantıklı'),
 ('son 7 gün aktiflik ne demek','aktiflik oranı neye göre','üyelerin son haftada ne kadar aktif olduğunu gösteriyo','klanın son bir haftadaki hareketliliği','aktif klan başvuruda iyi bi işaret'),
 ('haftalık klan puanı ne işe yarıyo','klan puanı sıfırlanıyo mu','haftalık sıralamayı belirliyo','puanlar haftalık tutuluyo','her hafta yeniden toplanıyo'))
T('ai_oyuncu_alimi',
 ('klanıma yapay zeka oyuncusu alabilir miyim','yapay zeka takımı klana alınıyo mu','lider ya da yetkili yardımcı alabiliyo','klan üyeler bölümünde oyuncu al seçeneği var','normal üyeler alamıyo sadece yetkililer'),
 ('yapay zeka oyuncusu ücretli mi','alınca altın gidiyo mu','haftalık ücret var klan kasasından ödeniyo','ücreti klan kasasından düşüyo kişisel altına dokunmuyo','kasada altın bulundurmak lazım yoksa üyelik biter'),
 ('yapay zeka oyuncusu savaşı kazandırır mı','alınca savaş garanti mi','garanti yok kaybedebilir de','otomatik katılıyo ama sonucu maça bağlı','gücü yüksek olanları seçmek şansı artırır'),
 ('kaç tane yapay zeka alabilirim','sınır var mı','kapasitenin belli oranına kadar alınabiliyo','klan kapasitesine göre sınırlı','gerçek üyelere de yer kalsın diye sınır koymuşlar'),
 ('yapay zeka oyuncusunu çıkarabilir miyim','istemezsem klandan atabilir miyim','lider çıkarabiliyo','yetkililer kadrodan çıkarabiliyo','çıkarınca kayıtlar silinmiyo'),
 ('yapay zeka oyuncusu sohbette yazıyo mu','bunlar gerçek oyuncu mu','otomatik karakterler yönetiyo sistem','yapay zeka oyuncusu olduğu belli oluyo','gerçek oyuncu gibi sayılmıyo'))
T('altin_kazanma',
 ('altın kazanmak için hangi görevleri yapıyosunuz','altın nasıl kasılır','günlük görevlerden başlayabilirsin','görevleri bitirip ödüllerini almayı unutma','maç ödüllerine de bak'),
 ('maçtan altın geliyo mu','maç oynayınca ne kazanıyoz','maç sonu ödülü veriyo','sonuca göre ödül geliyo','galibiyet daha çok kazandırıyo'),
 ('altın biriktirmeli miyim harcamalı mıyım','altınları nereye harcıyım','önce kadro eksiklerine harca','antrenman ve kart gelişimine ayırabilirsin','hepsini tek yere yatırma'),
 ('haftalık ödülden altın geliyo mu','haftalık ödüller ne veriyo','haftalık ödül ekranında yazıyo','haftalık hedefleri tamamlayınca alıyosun','sıralamadan da ödül gelebiliyo'),
 ('reklam izleyince altın var mı','bedava altın var mı','ödüllü etkinlikler olabiliyo','görevler ve etkinlikler bedava ödül veriyo','ana sayfadaki etkinlikleri takip et'),
 ('altın kasmak çok uzun sürüyo','altın hızlı nasıl kazanılır','her gün giriş yapıp görevleri bitir','istikrarlı oynayınca birikiyo','klan görevleri de katkı yapıyo'))
T('elmas_kazanma',
 ('elmas nasıl kazanılıyo','elmas nerden çıkıyo','bazı görev ve ödüllerde veriliyo','görevlere ve etkinliklere bak','haftalık ödüllerde de çıkabiliyo'),
 ('elmasla ne alınıyo','elmas neye yarıyo','özel paketlerde ve bazı hızlandırmalarda kullanılıyo','markette elmasla alınabilen şeyler var','boşa harcama önce ne aldığına bak'),
 ('elmas satın almak şart mı','elmassız oynanır mı','şart değil oynanabiliyo','ödüllerle de elmas toplanıyo','acele etme sabırla topla'),
 ('hata bildirince elmas veriyo mu','öneri yapınca ödül var mı','işe yarar bildirimlere ödül verilebiliyo','yönetim değerlendirip ödül tanımlayabiliyo','spam yapma sadece gerçek hata yaz'),
 ('elmasları nereye harcayım','elmas harcama önerisi','önce gerçekten ihtiyacın olana','acil ihtiyaç yoksa biriktir','kart paketi gibi şeylerde dikkatli ol'))
T('gorevler',
 ('günlük görevler nerde','görevler hangi menüde','görevler ekranında günlük görevler yazıyo','menüden görevler sekmesine gir','ödülünü almayı unutma'),
 ('görevler ne zaman yenileniyo','görevler her gün mü sıfırlanıyo','günlük görevler her gün yenileniyo','gece yarısı civarı yenileniyo','haftalık olanlar haftada bi'),
 ('haftalık görev nasıl tamamlanıyo','haftalık görevler zor mu','gün içine yayarak bitirebilirsin','haftalık hedefler günlük oyunla birikiyo','son güne bırakma'),
 ('görev ödülünü alamadım','ödül almak için bi şey mi yapmam lazım','görev tamamlanınca ödül al butonu çıkıyo','ekranda ödülü al diye basman lazım','otomatik eklenmiyo bi bak'),
 ('klan görevi ne','klan görevleri nasıl','klan ekranında klan görevleri var','herkes katkı yapınca tamamlanıyo','tamamlanınca klana puan getiriyo'),
 ('hangi görevi önce yapmalı','görev önceliği nasıl olmalı','ödülü yüksek olanlar önce','kolay olanları hemen bitir','süreli olanları kaçırma'))
T('haftalik_oduller',
 ('haftalık ödül ne zaman verilir','haftalık ödüller ne zaman','haftalık sıralama bitince veriliyo','hafta sonunda ödüller dağıtılıyo','ödülü almayı unutma'),
 ('haftalık ödülü nasıl alıyorum','ödül ekranı nerde','ödüller bölümünde alınabilir','bildirim gelince oradan al','birikince kaybolmaz ama zamanında al'),
 ('haftalık sıralamada ödül var mı','kaçıncı olunca ödül veriyo','sıralamaya göre ödül veriliyo','üst sıralar daha iyi ödül alıyo','haftalık puanı yüksek tut'),
 ('klan haftalık ödülü nasıl','klana ödül geliyo mu','klan sıralamasına göre ödül var','hak kazanan üyeler ödül alıyo','katkısı olmayan alamayabilir'),
 ('haftalık puan nasıl artıyo','puan kasmak için ne yapayım','maç görev ve savaşlardan puan geliyo','günlük aktif olmak puan getiriyo','klan savaşları da puana katkı yapıyo'))
T('transfer_pazari',
 ('transfer pazarında oyuncu nasıl alınıyo','pazardan nasıl alırım','transfer sekmesinden aratıp teklif veriyosun','pazarda ilan açık oyunculara bakıp alıyosun','almadan önce gücüne bak'),
 ('oyuncu satmak için ne yapmalı','kartımı nasıl satarım','kartın detayından satışa koyabiliyosun','pazara ilan verip fiyat belirliyosun','fiyatı makul tut daha çabuk satılır'),
 ('pahalı oyuncu alınır mı','ucuz oyuncu mu pahalı mı almalı','bütçene göre karar ver','önce ihtiyacın olan mevkiye bak','pahalı olan hep iyi değil istatistiğe bak'),
 ('transfer fiyatları neye göre','fiyat neden değişiyo','güç ve nadirliğe göre değişiyo','arz talep de etkiliyo','sabırlı olunca iyi fiyat yakalarsın'),
 ('transfer yaptım oyuncu gelmedi','alınan oyuncu nerde','kadro ekranında görünür','kartlarına bak orda olmalı','işlemler kısmında da kayıt var'))
T('oyuncu_kartlari',
 ('kart nadirliği ne demek','kartların renkleri ne','nadir kartlar daha güçlü olma eğilimde','kart nadirliği değerini etkiliyo','sadece renge değil istatistiğe de bak'),
 ('kart nasıl açılıyo','kart paketi nerde','marketten paketler açılıyo','paket sekmesinde var','paket içeriği şansa bağlı'),
 ('aynı kart iki tane çıktı','kopya kartı ne yapayım','kopyaları gelişimde kullanabilirsin','kopyayı satabilir ya da geliştirmeye katabilirsin','önce işine yarayıp yaramadığına bak'),
 ('hangi mevkiye kart almalıyım','kadroda en zayıf mevki hangisi','önce en zayıf mevkiyi güçlendir','kadro ekranında zayıf hat görünüyo','orta saha dengesi önemli'),
 ('sakat oyuncu ne olacak','sakatlık ne kadar sürer','dinlendirince geçiyo','sakat oyuncuyu oynatma yedeğe geç','kadro derinliği bu yüzden önemli'))
T('kart_gelistirme',
 ('kart nasıl geliştirilir','kartı güçlendirmek için ne lazım','kart geliştirme ekranından yapılıyo','geliştirme için altın ve malzeme gerekiyo','önce ana kadro kartlarını geliştir'),
 ('geliştirme başarısız olur mu','geliştirince risk var mı','kurallar ekranda yazıyo','geliştirmeden önce açıklamayı oku','bütçeni zorlamadan yap'),
 ('hangi kartı geliştirmeliyim','önce kime yatırım yapayım','ilk 11in çekirdeğine','sık oynattığın oyunculara','yedek kartlara boşuna harcama'),
 ('geliştirme süresi var mı','geliştirme bekletiyo mu','işlemler kısmında takip edebilirsin','bazı işlemler süre alıyo','bittiğinde bildirim gelir'),
 ('geliştirilmiş kart satılır mı','geliştirince değeri artıyo mu','geliştirme genelde değeri etkiliyo','satmadan önce pazar fiyatına bak','satacaksan zamanlamaya dikkat'))
T('antrenman',
 ('antrenman nasıl yapılıyo','antrenman ne işe yarıyo','antrenman ekranından oyuncu seçip yapıyosun','oyuncuların gelişimine katkı yapıyo','düzenli yapmak lazım'),
 ('antrenman ne kadar sürüyo','antrenman bitince ne oluyo','süresi ekranda yazıyo','bitince sonucu bildirimden görürsün','işlemler kısmında da takip edilir'),
 ('kimi antrenmana sokayım','antrenmanda öncelik kimde','genç ve potansiyeli yüksek oyunculara','ana kadroyu da ihmal etme','sakat olanı sokma'),
 ('antrenman altın harcatıyo mu','bedava antrenman var mı','bazı antrenmanlar ücretli olabiliyo','ekranda maliyeti yazıyo','bütçeye göre planla'),
 ('antrenman takım gücünü artırır mı','antrenmanla güç artıyo mu','oyuncular gelişince takım gücü yükseliyo','kademeli bi artış olur','sabırlı ol hemen fark etmez'))
T('formasyonlar',
 ('433 mü 442 mi daha iyi','hangi formasyon iyi','kadrona göre değişir','kanatların güçlüyse 433 dene','orta sahan güçlüyse 442 de olur'),
 ('3-5-2 oynayan var mı','üçlü savunma işe yarıyo mu','orta saha kalabalık olunca iyi','stoperler iyiyse dene','kanat bekleri yorulabiliyo dikkat'),
 ('formasyon nerden değişiyo','dizilişi nasıl değiştiririm','takım ekranından dizilişi seçebiliyosun','kadro sekmesinde formasyon seçeneği var','değişince oyuncuları yeniden yerleştir'),
 ('savunmada hangi dizilim','golü çok yiyorum ne yapayım','daha dengeli bi diziliş dene','orta sahaya bi oyuncu ekle','savunma hattını fazla ileri itme'),
 ('hücum için hangi diziliş','gol atamıyorum ne yapayım','kanat ve forvet sayısını artır','433 hücumda iyi','forvetlerin gücüne de bak'))
T('taktikler',
 ('hangi taktiği kullanıyosunuz','taktik önerisi var mı','baskılı oyun denedim iyiydi','rakibe göre değişiyo','güçlü takımlara karşı kontra deneyebilirsin'),
 ('kontra atak ne zaman iyi','kontra taktiği nasıl','rakip önde oynuyosa iyi','hızlı forvetlerin varsa verimli','savunma hattını düzenli tut'),
 ('topa sahip olma taktiği işe yarıyo mu','pas oyunu nasıl','orta saha iyiyse güzel','pas becerisi yüksek oyuncular gerek','sabırlı oynamak lazım'),
 ('taktik maçta değişir mi','maç sırasında taktik değiştirebilir miyim','canlı maçta değişiklik yapılabiliyo','duruma göre ayarlayabiliyosun','gerideysen hücuma kaydır'),
 ('baskı taktiği yoruyo mu','pres çok enerji harcıyo mu','oyuncular yorulabiliyo','kondisyonu iyi kadroda daha iyi','yedekleri hazır tut'))
T('takim_gucu',
 ('takım gücü nasıl hesaplanıyo','takım gücü neye bağlı','kadrodaki oyuncuların gücüne bağlı','ilk 11in kalitesi önemli','yedekler de dolaylı etkiliyo'),
 ('takım gücünü nasıl artırırım','gücüm düşük ne yapayım','kart gelişimi ve antrenman yap','zayıf mevkileri güçlendir','dizilişi de gözden geçir'),
 ('güç yüksekse hep kazanılır mı','güçlü takım yenilir mi','garanti yok sürpriz olabiliyo','taktik ve diziliş de önemli','tek başına güce güvenme'),
 ('rakip gücünü görebilir miyim','maç öncesi rakip gücü görünüyo mu','maç öncesi ekranda var','rakibi kıyaslayıp karar verebilirsin','güçlü rakipte savunmayı sağlama al'),
 ('klan gücü ne','klan gücü nasıl','üyelerin güçlerinden oluşuyo','savaş kadrosunun gücü önemli','güçlü kadro kuran avantajlı'))
T('stadyum',
 ('stadyum nasıl geliştirilir','stadyum geliştirme nerde','kulüp merkezinde stadyum bölümü var','oradan geliştirmeleri görebilirsin','gelişim için altın gerekiyo'),
 ('stadyum neye yarıyo','stadyumu geliştirmeye değer mi','gelir ve avantaj sağlıyo','uzun vadede kazandırıyo','önce acil ihtiyaçları hallet'),
 ('stadyum kapasitesi ne işe yarıyo','kapasite artınca ne oluyo','maç gelirini etkiliyo','seyirci sayısı geliri artırıyo','kademeli geliştir'),
 ('stadyum geliştirme ne kadar sürüyo','inşaat süresi var mı','bazı geliştirmeler süre alıyo','işlemlerden takip edebilirsin','bitince bildirim gelir'),
 ('klan stadyumu var mı','klan stadyumu nedir','klan ekranında stadyum bölümü var','klanın ortak geliştirdiği yapı','kasadan harcama gerektirebiliyo'))
T('altyapi',
 ('altyapı oyuncuları nasıl','altyapıdan oyuncu çıkıyo mu','altyapı bölümünde genç oyuncular çıkıyo','potansiyeli yüksek olanları takip et','geliştirince değerli oluyo'),
 ('altyapıdan çıkan oyuncu iyi mi','altyapı oyuncusu kadroya girer mi','yetenekliyse girer','önce antrenmanla geliştir','sabır ister'),
 ('altyapıyı nasıl geliştiririm','altyapı seviyesi artar mı','kulüp merkezinden geliştirebiliyosun','yatırım yapınca daha iyi gençler çıkıyo','uzun vadeli düşün'),
 ('genç oyuncuyu satayım mı','genç yetenek tutulur mu','potansiyeli yüksekse tut','geliştirip daha pahalıya satabilirsin','kadro ihtiyacına da bak'),
 ('altyapı bedava mı','altyapı maliyeti var mı','bazı işlemler ücretli','ekranda maliyetleri görürsün','bütçeye göre ilerle'))
T('turnuvalar',
 ('turnuvaya nasıl katılıyoruz','turnuva ne zaman','turnuva ekranından katılabiliyosun','katılım şartlarına bak','takvim ekranında yazıyo'),
 ('turnuva ödülü ne','turnuvadan ne kazanılıyo','ödülleri turnuva ekranında yazıyo','sıralamaya göre ödül veriliyo','katılım şartı varsa onu sağla'),
 ('turnuvada kadro nasıl','turnuvaya hazırlık nasıl','kadro gücünü kontrol et','dizilişi rakibe göre ayarla','sakat oyuncu olmasın'),
 ('turnuva maçını kaçırırsam','turnuvaya girmezsem ne olur','süre varsa zamanında oyna','bazı maçlar otomatik oynanabiliyo','takvimi takip et'),
 ('turnuva zor mu','turnuvaya hazır mıyım','seviyene uygun turnuvalara gir','önce ligde kendini göster','acele etme'))
T('lig_maclari',
 ('lig maçı nasıl oynanıyo','lig nerde','maçlar ekranından lig maçına girebilirsin','takvimdeki maçı başlat','kadroyu kontrol etmeyi unutma'),
 ('ligde üst sıralara nasıl çıkarım','küme düşer miyiz','maç kazanıp puan toplamak lazım','kadroyu güçlendir ve istikrarlı oyna','kayıp serilerinde dizilişi değiştir'),
 ('lig sezonu ne zaman bitiyo','sezon sonu ne oluyo','sezon sonunda ödüller veriliyo','sıralamaya göre ödül var','yukarı çıkınca daha zor lige gidiyosun'),
 ('maçta oyuncu değişikliği var mı','maç içi değişiklik','maç ekranında değişiklik yapabiliyosun','yorulanları çıkarabilirsin','sakat olanı hemen değiştir'),
 ('maçı izlemek şart mı','maçı atlayabilir miyim','izlemeden de sonuçlanabiliyo','özet görebilirsin','önemli maçı izlemeye değer'))
T('menajer_seviyeleri',
 ('menajer seviyesi nasıl artıyo','seviye atlamak için ne yapmalı','xp topluyosun','maç görev ve etkinliklerden xp geliyo','xp çubuğu üst profilde görünüyo'),
 ('seviye atlayınca ne oluyo','seviye neye yarıyo','yeni özellikler açılabiliyo','ödüller ve limitler değişiyo','seviye klan şartlarında da önemli'),
 ('xp nerden geliyo','xp kasmak için ne yapayım','maç oynayıp görev bitir','günlük giriş de katkı yapıyo','klan etkinlikleri de var'),
 ('menajer seviyesi nerde görünüyo','seviyemi nerden bakarım','profilde ve üst alanda görünüyo','profil ekranında detay var','logonun altındaki rozet seviyeni gösteriyo'),
 ('seviye düşer mi','seviye kaybı var mı','seviye düşmüyo','ilerleme kalıcı','istikrarlı oyna yeter'))
T('hata_oneri',
 ('hata nasıl bildirilir','bi hata buldum nereye yazayım','hata ve öneri ekranından bildirebilirsin','formu doldurup gönder','ekran görüntüsü varsa işe yarar'),
 ('öneri yazmak istiyorum','öneri nasıl iletiyorum','aynı ekrandan öneri de yazabiliyosun','önerini açık ve kısa anlat','aynı öneri varsa oyla destekle'),
 ('bildirime cevap gelir mi','bildirdiğim hata ne oldu','durumunu ekrandan takip edebilirsin','yönetim inceleyince durum değişiyo','bildirim de gelir'),
 ('hata bildirimine ödül var mı','işe yarayan bildirime ne veriyolar','bazı bildirimlere ödül tanımlanabiliyo','ödül varsa ekranda al butonu çıkıyo','spam bildirimler ödül almaz'),
 ('bağlantı paylaşabilir miyim','link atabilir miyim','sohbette ve bildirimde link yasak','video bağlantısı alanı ayrı var','kurallara uy'))
T('yeni_baslayan',
 ('yeni başladım ne yapmalıyım','oyuna yeni girdim neyle başlayayım','önce günlük görevlere bak','kadronu kontrol edip maç oyna','sonra klan bul'),
 ('ilk altınımı nereye harcayım','başlangıçta ne almalı','zayıf mevkiye oyuncu al','antrenmanı ihmal etme','hepsini harcama biraz tut'),
 ('oyun nasıl oynanıyo','temel mantık ne','kadro kurup maç oynuyosun','maç görev ve klanla ilerliyosun','menüleri tek tek gez'),
 ('yardım alabileceğim yer var mı','takıldım kime sorayım','sohbetten sorabilirsin','hata ve öneri ekranı da var','klan arkadaşları yardım eder'),
 ('günde ne kadar oynamak lazım','çok vaktim yok','günlük görevler az vakitle biter','haftalık hedefler dengeli ilerler','istikrar önemli'))
T('gunluk_futbol',
 ('dün akşam maç izleyen var mı','bu hafta sonu maç var mı','ben izledim güzel maçtı','maç programına bakmak lazım','keyifli maçlar oluyo'),
 ('en sevdiğiniz oyuncu kim','hangi oyuncuyu seviyosunuz','ben hücumcuları severim','herkesin favorisi farklı','oyunda favori kartını kadroya koy'),
 ('günün maçını kim kazanır','derbi nasıl geçer','çekişmeli olur','sürprize açık','izleyip görelim'),
 ('futbol oynayan var mı','halı saha yapıyo musunuz','bazen oynuyoruz','hafta sonu denk gelirse','sağlık için güzel'),
 ('hangi takımı tutuyosunuz','takım tutuyor musunuz','herkes bi takım tutuyo','oyunda kendi kulübümüz yeter','takım muhabbeti hep tatlı'))
T('siralamalar',
 ('bireysel sıralama neye göre','sıralamada nasıl yükselirim','haftalık puana göre','maç ve görevlerden puan toplayarak','istikrarlı oyna'),
 ('klan sıralamasında üstte kim','klanlar nasıl sıralanıyo','haftalık klan puanına göre','klan sıralaması ekranında görürsün','kendi klanını takip et'),
 ('sıralama ne zaman yenileniyo','haftalık sıralama ne zaman bitiyo','hafta sonu yenileniyo','her hafta başlıyo yeniden','ödüller hafta sonunda'),
 ('ilk üçe girince farklı mı','sıralamada ilk üç ne kazanıyo','ilk üçün özel görünümü var','altın gümüş bronz efektleri var','ödülleri de daha iyi'),
 ('puanım neden düşük','sıralamada geriye düştüm','diğerleri puan topladı','görev ve maçları aksatma','biraz toparlarsın'))

THX0 = ['saol kardeşim','tamam buldum','eyvallah','teşekkürler','sağ ol abi','tmm saol','süper sağ ol','anladım eyvallah','harika teşekkürler','tamamdır','çok sağ ol','eyw','tamam bakıyım','saolasın','yardımın için sağ ol','tamamdır deneyeceğim']
FUP0 = [('nerden bakıyoruz','menüden ilgili ekrana gir orda yazıyo'),('başka bi şey var mı','şimdilik bu kadar ekranlarda detay yazıyo'),('biraz daha açıklar mısın','ilgili ekranda adım adım anlatılıyo'),('peki nasıl başlıyım','önce ekrana gir sonra adımları takip et'),('deneyince olmazsa','ekrandaki açıklamayı oku olmazsa hata ve öneri ekranından yaz'),('kolay mı','alışınca çok kolay'),('hemen yapılıyo mu','hemen yapılıyo ama dikkatli oku'),('bir şey kaybetmem değil mi','acele etmezsen sorun olmaz')]
STEM = ['saol','sağ ol','eyvallah','teşekkürler','tamam saol','tmm saol']
SUF = ['','kardeşim','abi','dostum','hocam','reis','usta','yeaa','çok','bro','canım','kral','şampiyon','hacı','ağabey','arkadaşım']
THX = list(dict.fromkeys([(a + ' ' + b).strip() for a in STEM for b in SUF] + THX0))
FQ = ['nerden bakıyoruz','başka bi şey var mı','biraz daha açıklar mısın','peki nasıl başlıyım','deneyince olmazsa','kolay mı','hemen yapılıyo mu','bi şey kaybetmem değil mi','sonra ne yapıcam','çok zor mu','ne kadar sürer','önce neye bakmalıyım']
FA = ['menüden ilgili ekrana gir orda yazıyo','şimdilik bu kadar ekranlarda detay yazıyo','ilgili ekranda adım adım anlatılıyo','önce ekrana gir sonra adımları takip et','ekrandaki açıklamayı oku olmazsa hata ve öneri ekranından yaz','alışınca çok kolay','hemen yapılıyo ama dikkatli oku','acele etmezsen sorun olmaz','önce bi dene sonra bakarsın','zor değil bi kere görünce anlarsın','kısa sürüyo merak etme','ekranın üstündeki açıklamaya bak']
FUP = [(FQ[i % 12], FA[(i * 5 + i // 12) % 12]) for i in range(24)] if False else list(dict.fromkeys([(q, a) for q in FQ for a in FA]))
QO = ['', '', 'arkadaşlar ', 'selam ', 'kardeşler ', 'abi ', 'yeni soru: ']
AO = ['', '', 'bence ', 'şöyle: ', 'bi bak ', 'aynen ', 'bak ']
PAT = ['QA', 'QAT', 'QACT', 'QAFAT', 'QACAT', 'QAFACT', 'QCAT', 'QAFA']
def build():
    out = []; seen = set(); n = 0
    for tname, facts in F.items():
        for fi, f in enumerate(facts):
            q1, q2, a1, a2, c = f
            for v in range(15):
                pat = PAT[v % 8]; qi = (v // 2) % 2; ai = (v // 3) % 2
                q = (QO[(v + fi) % len(QO)] + [q1, q2][qi]).strip(); a = (AO[(v * 2 + fi) % len(AO)] + [a1, a2][ai]).strip()
                th = THX[(v * 5 + fi * 3 + len(tname)) % len(THX)]; fu = FUP[(v * 11 + fi * 7 + len(tname) * 13) % len(FUP)]
                lines = []
                for ch in pat:
                    if ch == 'Q': lines.append((0, q))
                    elif ch == 'A': lines.append((1, a))
                    elif ch == 'C': lines.append((2, c))
                    elif ch == 'F': lines.append((0, fu[0]))
                    elif ch == 'T': lines.append((0, th))
                if pat == 'QAFAT': lines[3] = (1, fu[1])
                if pat == 'QAFACT': lines[3] = (1, fu[1])
                if pat == 'QAFA': lines[3] = (1, fu[1])
                # QACAT: Soru(0) → Cevap(1) → Ek bilgi(2) → Soru sahibinin devam sorusu yerine 3. karakterin ek bilgisi sonrası teşekkür.
                # (Eski sürümde aynı kişi ikinci kez cevap veriyordu; bu akış tekrar gibi duruyordu.) Artık: Q(0) A(1) F(0) X(2: devam sorusunu 3. karakter yanıtlar) T(0)
                if pat == 'QACAT': lines = [(0, q), (1, a), (0, fu[0]), (2, fu[1]), (0, th)]
                # 4. mesajda cevap veren 3. karakter olabilsin
                if pat in ('QAFACT',): lines[4] = (2, c)
                key = hashlib.md5(json.dumps(lines, ensure_ascii=False).encode()).hexdigest()
                if key in seen: continue
                seen.add(key); n += 1
                if not (2 <= len(lines) <= 6): raise SystemExit('len ' + str(len(lines)))
                out.append((f'CV-{n:04d}', tname, [[r, t] for r, t in lines]))
    return out
if __name__ == '__main__':
    sc = build()
    for _, _, ls in sc:
        for _, t in ls:
            assert not re.search(r'https?:|www\.|@|\d{7}', t), t
    path = sys.argv[1]
    with open(path, 'w') as fh:
        fh.write('// Karşılıklı sohbet senaryoları (V4.3.15). scripts/gen-chat-scenarios.py ile üretilir. [id, konu, [[karakter(0-2), metin], ...]]\n')
        fh.write('// Otomatik oyun karakterlerinin konuşmasıdır; gerçek oyuncu görüşü olarak sunulmaz. Mevcut bağımsız mesaj havuzundan (chatPoolData.ts) ayrıdır.\n')
        fh.write('export const CONV_V1: [string, string, [number, string][]][] = ' + json.dumps(sc, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(len(sc), 'senaryo')
