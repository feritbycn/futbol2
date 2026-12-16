// V4.3.20: Türkçe sohbet metni normalizasyonu + bulanık (fuzzy) sözcük eşleştirme. Oyuncunun orijinal mesajı değiştirilmez; yalnız arka planda kullanılır.
const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export const fold = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[çğıöşüâîû]/g, (c) => FOLD[c] || c);
/** Yerleşik kısaltma/yazım sözlüğü: varyant → kanonik sözcük. Yönetici paneli bunu kv üzerinden genişletir. */
export const ABBR: Record<string, string> = {};
const A = (canon: string, ...vars: string[]) => { for (const v of vars) ABBR[v] = canon; };
A('klan', 'kln', 'klna', 'klaan', 'klann', 'kaln', 'klanm'); A('nasil', 'nsl', 'nasl', 'nasıl', 'nasill', 'nasi', 'nsıl', 'nesıl'); A('altin', 'altn', 'altın', 'altim', 'altinn', 'atin');
A('elmas', 'elmz', 'elms', 'elmaz', 'elmass'); A('savas', 'svs', 'svş', 'svas', 'savaş', 'sawas', 'svsi'); A('takim', 'tkm', 'takm', 'takım', 'tkim');
A('seviye', 'svy', 'lvl', 'lv', 'sevye', 'seviy', 'sviye'); A('nereden', 'nrdn', 'nerden', 'nrden', 'nerdn'); A('nerede', 'nrd', 'nerde', 'nrde', 'nrede', 'neredee');
A('arkadas', 'ark', 'arks', 'arkadaş', 'arkdas', 'arkds');  A('yapacagim', 'yapcam', 'ypcam', 'yapacam', 'yapcm');
A('tesekkur', 'tsk', 'tşk', 'teşekkür', 'tesekkurler', 'tskler', 'tşkler', 'tesekur'); A('sagol', 'saol', 'sagol', 'sağol', 'sagolun', 'saolun', 'sagolasin', 'saolasin'); A('tamam', 'tmm', 'tm', 'tamamdir', 'tamamm', 'tamamdr');
A('zaman', 'zmn', 'zman', 'zamn'); A('kisi', 'ksi', 'kşi', 'kisii', 'ksı', 'kişi', 'kisilik', 'ksilik', 'kşilik', 'kisiyle', 'kisilikle', 'kisiye');
A('yap', 'yapilir', 'yapiliyo', 'yapilyo', 'yapiyoruz', 'yapabilirim', 'yapilabilir', 'yapiyom', 'yapicam', 'yapilr', 'yapiyosunuz', 'yapilabiliyo', 'yapabiliyoz', 'yapilmali', 'yapmak'); A('kac', 'kc', 'kaç', 'kaac', 'kacc'); A('transfer', 'trnsfer', 'transfr', 'trasnfer', 'tranfer', 'trnsfr');
A('antrenman', 'antreman', 'antrmn', 'antrnman', 'antrenmn', 'antremn'); A('galibiyet', 'galbyet', 'galibiyt', 'galibyet'); A('maglubiyet', 'maglbyet', 'mağlubiyet', 'maglubyet');
A('gelistirme', 'glstrme', 'gelistrme', 'geliştirme', 'glistirme', 'gelistirm'); A('oyuncu', 'oyncu', 'oyuncuu', 'oynucu', 'oyncuu', 'oyuncı'); A('napcam', 'napcam', 'napicam', 'napıcam', 'napcaz', 'napicaz', 'napayim', 'napim');
A('ne', 'ne'); A('iyi', 'ii', 'iyii', 'iyi', 'iyidir'); A('ayril', 'ayrıl', 'ayrildim', 'ayrilir', 'cikti', 'çıktı', 'cktm', 'cikdim', 'cıktım', 'cikmak', 'cikarim', 'cikarsam'); A('katil', 'katıl', 'katilirim', 'girmek', 'girebilirmiyim', 'grerim', 'girerim', 'girebilirim', 'gircem', 'grcem', 'girecegim', 'girecem', 'gircm', 'gircez', 'girecegiz', 'gireyim', 'girsem', 'girilir', 'girilr', 'katilirm', 'katilmak', 'katilcam', 'girebilirmi');
A('kazan', 'kazanilir', 'kazanilr', 'kznilir', 'kznılır', 'kazanılır', 'kazanirim', 'kazanabilirim', 'kasilir', 'kasılır', 'kasarim', 'kaz', 'kazanilyo', 'kznilyo', 'kazaniliyo', 'kazanıyoz', 'kazaniyoz');
A('yukselt', 'yukseltilir', 'yukseltilr', 'yükseltilir', 'yukseltirim', 'artirilir', 'artirim', 'artar', 'artiyo', 'artıyo', 'artırılır', 'artırırım', 'atirir', 'artirirm'); A('sure', 'sürü', 'süre', 'surr', 'sre');
A('bekleme', 'bekleme', 'beklicem', 'beklerim', 'beklemem', 'bekliyom', 'beklemek'); A('dakika', 'dk', 'dakka', 'dak', 'dakikaa'); A('saat', 'sa', 'saatt'); A('menajer', 'mnjr', 'menajr', 'manajer', 'menejer', 'menager');
A('kart', 'krt', 'kartlar', 'kartlari', 'kartlarim', 'kartı', 'kartlar'); A('fazla', 'fzla', 'fazlaa', 'fzlaa', 'fazl', 'artan', 'kopya', 'yedek'); A('puan', 'pn', 'puann', 'puanlar'); A('gorev', 'grv', 'görev', 'gorevler', 'gorevlr', 'gorv');
A('odul', 'odl', 'ödül', 'odulu', 'oduller', 'ödüller'); A('sira', 'sr', 'sıra', 'siralama', 'siralamalr', 'srlama', 'sıralama'); A('mac', 'mc', 'maç', 'maclar', 'maçlar', 'macc');
A('diziliş', 'dizilis', 'dzls', 'dizilisler', 'formasyon', 'formsyon', 'frmsyn', 'fomasyon'); A('taktik', 'tktk', 'taktk', 'taktikler', 'taktik', 'taktık'); A('gelisim', 'glsm', 'geliştir', 'gelistir', 'gelistirilir', 'gelistirlr', 'glstr', 'glstrilr', 'gelisir', 'gelisiyo');
A('stadyum', 'stdyum', 'stadyom', 'stad', 'stdy'); A('altyapi', 'altyapı', 'altypi', 'altyapi'); A('hesap', 'hsp', 'hesapp', 'acc', 'account'); A('profil', 'prfl', 'profl', 'profıl');
A('hata', 'hta', 'hataa', 'hatalar'); A('oneri', 'onri', 'öneri', 'oneriler', 'sugestion'); A('bagis', 'bgs', 'bağış', 'bagiş', 'bagislar', 'bagis'); A('kasa', 'ksa', 'kasaa', 'kasasi', 'kasası');
A('ucret', 'ucrt', 'ücret', 'ucretli', 'ucretlimi', 'fiyat', 'maliyet'); A('yapay', 'ypy', 'yapayzeka', 'yz', 'ai', 'bot', 'npc'); A('zeka', 'zk', 'zekâ', 'zeka');
A('xp', 'xp', 'tecrube', 'tecrübe', 'deneyim', 'exp'); A('gun', 'gn', 'gün', 'gunluk', 'günlük', 'gunlk'); A('hafta', 'hft', 'haftalik', 'haftalık', 'haftlik', 'hftlk'); A('basvur', 'basvuru', 'bşvr', 'bsvr', 'basvuruyu', 'başvuru', 'başvur', 'basvuruyum', 'apply');
A('yetki', 'ytk', 'yetkili', 'yetkıli', 'yetkisi'); A('lider', 'ldr', 'liderr', 'kurucu'); A('kur', 'kurulur', 'kurulr', 'kurabilir', 'kurmak', 'kurcam', 'kurcaz', 'kurarim', 'kurarm', 'kurdum'); A('sat', 'satilir', 'satarim', 'satmak', 'satcam', 'satabilirmiyim', 'satiyom', 'satilr');
A('al', 'alinir', 'alinr', 'alirim', 'almak', 'alcam', 'alabilirim', 'alabilirmiyim', 'alsam', 'alinyo'); A('sil', 'silinir', 'silmek'); A('degis', 'degisir', 'degistir', 'degistirilir', 'degistirebilirmiyim', 'degistirm', 'degisiyo', 'degistiririm');
A('gor', 'goruyom', 'gorebilirim', 'gorurum', 'gorulur', 'bakarim', 'bakilir', 'bakabilirim', 'bakcam');
const SKEL = (w: string) => fold(w).replace(/[aeıioöuü]/g, '');
/** 4-3-3 → 433; harf tekrarlarını sadeleştir; Türkçe karaktersiz hale getir; ayraçlardan parçala. */
export function tokens(raw: string): string[] {
  let s = fold(String(raw || '').normalize('NFKC')); s = s.replace(/(\d)\s*[-–—:\/]\s*(?=\d)/g, '$1').replace(/(\d)\s*(?:v|x)\s*(\d)/g, '$1v$2'); s = s.replace(/[^a-z0-9\s]/g, ' ');
  return s.split(/\s+/).filter(Boolean).map((t) => t.replace(/(.)\1{2,}/g, '$1$1'));
}
export function dl(a: string, b: string): number { // Damerau-Levenshtein (komşu harf yer değiştirme dahil)
  const n = a.length, m = b.length; if (!n) return m; if (!m) return n; const d: number[][] = Array.from({ length: n + 1 }, (_, i) => [i, ...Array(m).fill(0)]); for (let j = 1; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); }
  return d[n][m];
}
export class Lexicon {
  private words = new Set<string>(); private skel = new Map<string, string[]>(); private abbr = new Map<string, string>();
  constructor(vocab: Iterable<string>, extra: Record<string, string> = {}) { for (const [k, v] of Object.entries({ ...ABBR, ...extra })) this.abbr.set(fold(k), fold(v)); for (const w of vocab) this.add(w); for (const v of this.abbr.values()) this.add(v); }
  add(w: string) { w = fold(w); if (!w || this.words.has(w)) return; this.words.add(w); const k = SKEL(w); if (k.length >= 2) { const l = this.skel.get(k) || []; l.push(w); this.skel.set(k, l); } }
  /** Bir sözcüğü kanonik biçime çevirir; bulunamazsa kendisini döner. */
  canon(t: string): string {
    if (/^\d+$/.test(t) || t.length <= 1) return t; const a = this.abbr.get(t); if (a) return a; if (this.words.has(t)) return t;
    // 1) ek kırpma: klandan → klan, savasi → savas
    if (t.length >= 5) for (let k = 1; k <= 6 && t.length - k >= 3; k++) { const st = t.slice(0, t.length - k); const a2 = this.abbr.get(st); if (a2) return a2; if (this.words.has(st) && st.length >= 3) return st; }
    // 2) yazım hatası: Damerau-Levenshtein (kısa sözcükte 1, uzunda 2)
    const lim = t.length <= 4 ? 0 : t.length <= 7 ? 1 : 2; let best = ''; let bd = lim + 1;
    if (lim > 0) for (const w of this.words) { if (Math.abs(w.length - t.length) > lim || w.length < 4) continue; const d = dl(t, w); if (d < bd) { bd = d; best = w; } }
    if (best) return best;
    // 3) ünlüsüz kısaltma: klna → kln → klan
    const sk = SKEL(t); if (sk.length >= 3 || (sk.length >= 2 && t.length <= 4)) { const c = this.skel.get(sk); if (c && c.length) return c.sort((x, y) => dl(t, x) - dl(t, y))[0]; if (sk.length >= 4) for (const [k, ws] of this.skel) if (k.length >= 3 && sk.startsWith(k)) return ws[0]; }
    return t;
  }
  /** Mesajı kanonik sözcük listesine çevirir (yazım hataları, kısaltmalar, ekler düzeltilmiş). */
  norm(raw: string): string[] { return tokens(raw).map((t) => this.canon(t)); }
  size() { return this.words.size; }
}
