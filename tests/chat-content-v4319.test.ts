import { describe, it, expect } from 'vitest';
import { POOL_V3 } from '../server/src/chatPoolData';
import { CONV_V1 } from '../server/src/chatConvData';
import { AutoMod, phoneScan, scanText, AM_DEFAULTS, DEFAULT_WORDS } from '../server/src/autoMod';
const norm = (t: string) => t.toLowerCase().replace(/[^a-zçğıöşü0-9 ]/g, '').trim();
const BAD = [/konuşalım mı/i, /hakkında fikri/i, /konusunda farklı/i, /bugün biraz/i, /fikri olan\??$/i, /ne düşünüyosunuz$/i, /şunu da söyleyeyim/i, /aklınızda olsun/i, /küçük bi öneri/i, /merak ettim$/i];
const ALLTXT = [...POOL_V3.map((r) => r[6]), ...CONV_V1.flatMap((s) => s[2].map((l) => l[1]))];
describe('V4.3.19 otomatik sohbet içeriği', () => {
  it('2000 bağımsız mesaj ve en az 2000 senaryo korunur; tekrar yok', () => {
    expect(POOL_V3.length).toBe(2000); expect(new Set(POOL_V3.map((r) => norm(r[6]))).size).toBe(2000); expect(new Set(POOL_V3.map((r) => r[0])).size).toBe(2000);
    expect(CONV_V1.length).toBeGreaterThanOrEqual(2000); expect(new Set(CONV_V1.map((s) => s[0])).size).toBe(CONV_V1.length);
  });
  it('yapay kalıplar ve rastgele birleştirme izi yok', () => { for (const t of ALLTXT) for (const b of BAD) expect(b.test(t), t).toBe(false); });
  it('senaryolar akışı korur: 2-6 satır, art arda aynı karakter yok, soruyu soran kendi sorusunu cevaplamaz', () => {
    for (const [, , ls] of CONV_V1) { expect(ls.length).toBeGreaterThanOrEqual(2); expect(ls.length).toBeLessThanOrEqual(6); expect(ls[0][0]).toBe(0); expect(ls[1][0]).toBe(1); for (let i = 1; i < ls.length; i++) expect(ls[i][0]).not.toBe(ls[i - 1][0]); }
  });
  it('mesajlarda link, telefon, yasaklı kelime yok ve her mesaj kısa', () => {
    for (const t of ALLTXT) { expect(/https?:|www\.|@/.test(t), t).toBe(false); expect(phoneScan(t).hit, t).toBe(false); expect(scanText(t, DEFAULT_WORDS, [], AM_DEFAULTS).length, t).toBe(0); expect(t.length).toBeLessThanOrEqual(140); expect(t.trim().length).toBeGreaterThanOrEqual(3); }
    for (const r of POOL_V3) expect(r[6].length, r[6]).toBeGreaterThanOrEqual(12);
  });
  it('oyun kuralları doğru: savaş 5/10/20 kişilik, süre 1 saat, klan kurma 100.000 altın, bağış 100-1.000', () => {
    const joined = ALLTXT.join('\n');
    for (const m of joined.matchAll(/(\d+)\s*kişilik savaş|savaş\w*\s+(\d+)\s*kişilik/g)) expect([5, 10, 20]).toContain(Number(m[1] || m[2]));
    expect(/savaş[^\n]*\b(2|3|30|45|90)\s*saat/.test(joined)).toBe(false);
    expect(/klan kur[^\n]*\b(50|200|500)\.?000\s*altın/.test(joined)).toBe(false);
    expect(joined).toContain('100.000 altın'); expect(joined).toContain('5, 10 ve 20 kişilik');
  });
  it('kullanıcının verdiği örnek sohbetler senaryolarda var', () => {
    const j = JSON.stringify(CONV_V1);
    expect(j).toContain('klan savaşı için en az kaç kişi lazım'); expect(j).toContain('10 kişilik de yapabiliyor muyuz'); expect(j).toContain('fazla kartları ne yapıyoruz'); expect(j).toContain('oyuncu al butonundan');
  });
});
describe('V4.3.19 telefon engeli', () => {
  it('eksik/farklı yazılmış telefon benzeri sayı dizileri engellenir', () => {
    for (const s of ['0555555555', '05551234567', '555 123 45 67', '0 5 5 5 1 2 3 4 5 6 7', '+90 555 123 45 67', '0555-555-555', 'numaram 0532 111 222']) { const p = phoneScan(s); expect(p.hit, s).toBe(true); expect(p.conf, s).toBe('high'); }
  });
  it('oyuncu kimliği, skor listesi ve istatistikler telefon sayılmaz', () => {
    for (const s of ['maç 3-2 bitti', 'skorlar 3-2 4-1 2-0 1-1 5-3', 'oyuncu id #12345678', '1.250.000 altın', 'takım gücü 87.5 ve 120 maç', '5-0 3-1 2-2 1-0 4-1', '2027 sezonu 38 maç 12 galibiyet 4 beraberlik']) expect(phoneScan(s).conf, s).not.toBe('high');
  });
});
import { MemoryStore } from '../server/src/store';
describe('V4.3.19 moderasyon kaydı ve uyarı metni', () => {
  it('0555555555 engellenir; uyarıda takım adı geçer, #id geçmez; kayıt Sistem Moderatörü olarak tutulur', async () => {
    const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const am = new AutoMod(st, () => t, async () => ({ team: 'Yeni FK' }));
    const r: any = await am.gate(9, 'global', '0555555555'); expect(r.block ?? r.blocked ?? r.ok === false ? true : false).toBe(true); expect(r.notice).toContain('@Yeni FK'); expect(r.notice).not.toContain('#9'); expect(r.notice).toContain('Telefon');
    const logs = await st.kvList('amod:log:'); expect(logs.length).toBeGreaterThan(0); expect((logs[0].value as any).actor).toBe('SİSTEM MODERATÖRÜ');
  });
  it('-yarak ulaçlı sözcükler küfür sayılmaz', () => { for (const t of ['bütçeni zorlayarak açma', 'görevleri yayarak bitir', 'oynayarak öğrenirsin']) expect(scanText(t, DEFAULT_WORDS, [], AM_DEFAULTS).length, t).toBe(0); });
});
