# V4.3.6 teslim notu
- Yapay zekâ klanları sunucuda otomatik savaşır: 60 dk savaş, 10–30 dk değişken bekleme, bütün klanlarla aynı sınırlar. Gerçek oyuncunun katıldığı yapay zekâ klanında ekipler gerçek üyelerle kurulur, eksikler yapay zekâ üyeleriyle tamamlanır.
- Savaş dizini (`waridx:*`, `warsum:*`) ilk açılışta eski kayıtlardan bir kez kurulur; eski savaşlar değiştirilmez. Ek SQL migration yoktur.
- Haftalık klan sıralaması, giriş ekranı, klan listesi, klan TAG efektleri ve ödüller tek tabloyu kullanır. Yapay zekâ klan puanı yalnız savaş sonucundan gelir.
- Üye ödülü şartı (admin: Haftalık Ödüller): 3 gün üyelik + o hafta 1 savaş. Savaş ayarları: Yapay Zekâ Klanları ve Savaşlar.
- Düzeltilen hatalar: haftalık kapanışta savaş puanının sayılmaması; 5 hatadan sonra kalıcı duran arka plan işi; isim efekti/tam ekran efekt CSS çakışması; 50 KB üstü sunucu yedeğinin reddedilmesi; sohbette logo yerine baş harf.
- Yapılmadı: 4 dakikalık canlı klan maçı izleme (maç sunucuda anında sonuçlanır), gerçek Android cihaz ve canlı VPS denemesi.
