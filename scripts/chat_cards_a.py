# Elle yazılmış sohbet kartları (V4.3.19). Her kart: (kategori, konu, q[3], a[2], tip[2], (fq, fa), ex[...])
# Yalnız oyunda gerçekten var olan ekranlar ve doğrulanmış kurallar kullanılır. Kural sayıları: klan savaşı 5/10/20 kişilik, süre 1 saat,
# klan başlangıç kapasitesi 20 (kulüp merkezi ile 25/30/40/50), klan kurma 100.000 altın, bağış 100-1.000 altın ve günde en çok 3.000.
C = []
def card(cat, topic, q, a, tip, fu, ex): C.append(dict(cat=cat, topic=topic, q=q, a=a, tip=tip, fu=fu, ex=ex))

card('klan_savaslari','Savaş kişi sayısı',
 ['klan savaşı için en az kaç kişi lazım','savaşa kaç kişiyle giriliyo','klan savaşında kadro kaç kişi oluyo'],
 ['5 kişi yeterli','en küçük savaş 5 kişilik'],
 ['savaşlar 5, 10 ve 20 kişilik kurulabiliyo','klanda yeterince aktif üye varsa büyük savaşı seçmek daha eğlenceli'],
 ('10 kişilik de yapabiliyor muyuz','evet 10 kişilik de var, 20 kişilik de'),
 ['klanımız 12 kişi, 10 kişilik savaş açsak olur mu','5 kişilik savaşta her oyuncunun payı daha büyük bence','20 kişilik savaş kurmak için klan kalabalık olmalı','savaş kadrosunu kurarken aynı oyuncuyu iki kere yazamıyosun','savaş büyüdükçe kadro planı da zorlaşıyo valla'])

card('klan_savaslari','Savaş süresi',
 ['klan savaşı ne kadar sürüyo','savaşın süresi var mı','savaşta maçı ne zamana kadar oynamam lazım'],
 ['savaş 1 saat sürüyo','1 saat süre veriliyo'],
 ['süre dolmadan kendi maçını oynamayı unutma','savaş başlayınca süre akıyo, geç kalma'],
 ('süre bitince ne oluyo','oynamayan oyuncunun maçı oynanmamış kalıyo, o yüzden zamanında gir'),
 ['savaşa girerken telefon şarjım bitmesin diye uğraşıyorum','savaş başlayınca bildirim geliyo mu sizde','savaşın son dakikasına kalmayın derim','savaş saatini klan sohbetinde duyurmak iyi oluyo'])

card('klan_savaslari','Savaş başlatma',
 ['klan savaşını kim başlatıyo','savaş başlatmak için yetki lazım mı','savaşı ben başlatabilir miyim'],
 ['savaşı lider ya da yetkili olanlar başlatıyo','yetkisi olan üye başlatabiliyo'],
 ['yetkin yoksa liderden savaş açmasını iste','savaş yetkisi klan ekranında yetkililere veriliyo'],
 ('yetki nasıl veriliyo','lider klan üyeleri bölümünden yetki verebiliyo'),
 ['bizim klanda herkes savaş açmak istiyo ama yetkili az','savaşı açan kişi kadroyu da kuruyo mu','savaş yetkisi olanlar çok olunca karışıklık oluyo biraz','savaş açılınca klan üyelerine haber veriliyo mu'])

card('klan_savaslari','Savaş kadrosu',
 ['savaş kadrosunu nasıl kuruyoruz','savaşta kimler oynuyo','savaşa katılacak oyuncuları kim seçiyo'],
 ['kadroyu yetkililer kuruyo','savaş ekranından oyuncu seçiliyo'],
 ['kadroyu kurarken sakat ve yorgun oyuncuları dışarıda bırakın','gücü yüksek oyuncuları öne yazmakta fayda var'],
 ('aynı oyuncu iki savaşta olur mu','hayır, birinde olan öbüründe olamıyo'),
 ['kadroya girmeyen üyeler de bi şey kazanıyo mu','savaş kadrosunu son dakikaya bırakmayın','kadroda boşluk kalırsa ne oluyo acaba','klanda en güçlü 5 kişiyi savaşa yazıyoruz genelde'])

card('klan_kurma','Klan kurma',
 ['klan kurmak için ne lazım','kendi klanımı kurabilir miyim','klan kurmak ücretli mi'],
 ['klan kurmak için 100.000 altın gerekiyo','klan kurma ücreti 100.000 altın'],
 ['klan kurmadan önce adını ve etiketini iyi düşün','önce kurulu klanlara bak, aktif biri varsa katılmak daha kolay'],
 ('kurunca kaç kişi alabiliyoruz','başlangıçta 20 kişi, kulüp merkezini geliştirdikçe kapasite artıyo'),
 ['yeni klan kurdum üye bulamıyorum','klan kurunca ilk iş ne yapmalı','klan adı seçerken çok düşündüm hala bulamadım','klan kuran herkes lider oluyo değil mi','klan kurdum ama kimse başvurmuyo'])

card('klan_kapasite','Klan kapasitesi',
 ['klan kapasitesi kaç','klanda en fazla kaç kişi olabilir','klan neden dolu görünüyo'],
 ['başlangıçta 20 kişilik, merkez geliştikçe artıyo','kulüp merkezi seviyesi arttıkça 25, 30, 40 ve 50 kişiye çıkıyo'],
 ['kalabalık klan için kulüp merkezini geliştirmek lazım','kapasite dolunca yeni üye alamazsın, merkez geliştirme kasadan ödeniyo'],
 ('merkezi kim geliştiriyo','yetkisi olan klan yöneticisi, ücreti klan kasasından düşüyo'),
 ['klanımız 20 kişi oldu yer kalmadı','kapasiteyi artırmak için kasada altın birikiyo','50 kişilik klan görmek istiyorum','dolu klana başvuru yapılmıyo galiba'])

card('klan_uyelik','Klana katılma',
 ['klana nasıl katılırım','klan nerden bulunuyo','yeni klan arıyorum nereden bakayım'],
 ['klan ekranına girip klanları listeleyebilirsin','Klan sekmesinden klanlara bakıp başvuru yapabilirsin'],
 ['aktif ve kapasitesi boş olan klan seç','klan seçerken son zamanlardaki aktifliğe de bak'],
 ('başvuru yapınca hemen giriyo muyum','klanın yetkilileri onaylayınca giriyosun'),
 ['hangi klana girsem bilemedim','başvuru yaptım cevap bekliyorum','birden fazla klana başvuru yapılabiliyo mu','girdiğim klan pek aktif değilmiş','klanlarda en çok neye bakıyosunuz'])

card('klan_uyelik','Klandan ayrılma',
 ['klandan nasıl ayrılırım','yanlış klana girdim çıkabilir miyim','klandan ayrılınca ne oluyo'],
 ['klan ekranından ayrıl seçeneği var','Klan ekranından ayrılabilirsin, onay soruyo'],
 ['ayrılmadan önce klanın bekleyen savaşı var mı bak','ayrılınca bi süre başka klana giremiyosun'],
 ('bekleme süresi ne kadar','ayrılınca bi süre yeni klana katılamıyosun ya da klan kuramıyosun, süreyi ekranda gösteriyo'),
 ['klan değiştirmek istiyorum ama bekleme süresi var','ayrıldım şimdi bekleme süresi bitsin diye bekliyorum','yanlışlıkla ayrıl tuşuna bastım','klandan atılınca da bekleme var mı'])

card('klan_uyelik','Klan lideri ve yetkiler',
 ['klanda yetkiler nasıl dağılıyo','klan liderinin yetkisi ne','yardımcı ve yetkili ne işe yarıyo'],
 ['lider her şeye karar veriyo, yardımcılar ve yetkililer bi kısmına bakıyo','yetkiler lider yardımcı yetkili ve üye diye ayrılıyo'],
 ['yetkileri liderin verdiği kadar kullanabilirsin','yetki kötüye kullanılırsa lider geri alabiliyo'],
 ('yetki verilince bildirim gelir mi','gelir, rolün değişince bildirim düşüyo'),
 ['bana yetki verdiler ne yapabiliyorum','yetkili olunca üye atabiliyo muyum','liderlik başkasına devredilebiliyo mu','klanda herkese yetki vermek mantıklı değil bence'])

card('klan_bagis','Klan bağışı',
 ['klana bağış nasıl yapılıyo','bağış nerden yapılıyo','klan kasasına altın atılıyo mu'],
 ['klan ekranından bağış yapabilirsin','Klan ekranındaki bağış bölümünden yapıyosun'],
 ['bağış kasaya gidiyo, kasa klanın geliştirmelerinde kullanılıyo','bağışlar klanı güçlendirir ama zorunlu değil'],
 ('en az en çok ne kadar bağışlanıyo','bi seferde 100 ile 1.000 altın arası, günde en çok 3.000'),
 ['bağış yapınca kim ne kadar verdi görünüyo mu','kasada altın azaldı herkes biraz bağış yapsa','günlük bağış limitini doldurdum','bağışı ne kadar yapmalıyım bilemiyorum'])

card('klan_kasa','Klan kasası',
 ['klan kasası ne işe yarıyo','kasadaki altın nereye harcanıyo','kasa boşalırsa ne olur'],
 ['kasadaki altınla kulüp merkezi geliştiriliyo ve yapay zekâ oyuncusu ücretleri ödeniyo','kasa klan harcamaları için kullanılıyo'],
 ['kasayı boş bırakmayın, ücretli işlemler kasadan düşüyo','harcamaları yetkililer yapıyo, sonuçlar kayıtta görünüyo'],
 ('harcamalar kayıtlı mı','evet kasadan giden her harcama kayıt altında tutuluyo'),
 ['kasamızda iyi miktar var ama ne alacağımızı bilmiyoruz','kasayı kim harcayabiliyo','kasaya giren çıkan hesabı nerden bakıyoruz'])

card('klan_ai','Yapay zekâ oyuncusu alma',
 ['yeni klan kurdum üye bulamıyorum ne yapayım','klana yapay zekâ oyuncusu alınabiliyo mu','klanım boş kaldı oyuncu nasıl bulurum'],
 ['yapay zekâ oyuncularından alabilirsin','klan üyeleri kısmındaki oyuncu al butonundan alıyosun'],
 ['yapay zekâ oyuncusu olduğu klan ekranında belli oluyo','yapay zekâ oyuncusu alınca ücreti klan kasasından ödeniyo'],
 ('nerden alınıyo','klan üyeleri kısmındaki oyuncu al butonundan'),
 ['yapay zekâ oyuncusu alan oldu mu sizde','oyuncu al butonu bende görünmüyo','yapay zekâ oyuncusu savaşa da giriyo mu','kasada altın yoksa yapay zekâ oyuncusu alınmıyo galiba'])
