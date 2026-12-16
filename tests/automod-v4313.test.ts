import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { AutoMod, scanText, DEFAULT_WORDS, AM_DEFAULTS, phoneScan, linkScan } from '../server/src/autoMod';
const hit = (t: string) => scanText(t, DEFAULT_WORDS, [], AM_DEFAULTS);
const cats = (t: string) => hit(t).map((h) => h.cat);
describe('V4.3.13 otomatik moderasyon', () => {
  it('gizlenmiş küfürler yakalanır', () => {
    for (const t of ['a.m.k', 'a m k', 'a-m-k', 'a*m*k', 'a_m_k', 'amkkk', 'o.ç', 'p.i.ç', 's.i.k.t.i.r', 's i k t i r', 's1ktir', 's!ktir', 'or0spu', 'g e r i z e k a l ı', 'AMK']) expect(cats(t).length, t).toBeGreaterThan(0);
  });
  it('normal futbol/Türkçe ifadeler yanlış algılanmaz', () => {
    for (const t of ['sık', 'sıkıntı', 'şık', 'sıklaştırmak', 'takım', 'kampanya', 'pas', 'sınıf', 'mal varlığı beyanı', 'dizilişi 4-4-2 yapalım', '4-3-3 oynuyoruz', '5v5 maç', '10v10', 'skor 3-2 oldu', 'GEN 85 oyuncu', '1500000 altına satarım']) expect(hit(t).length, t).toBe(0);
  });
  it('telefon: biçimler yakalanır, oyun verileri yakalanmaz', () => {
    for (const t of ['0541 234 56 78', '0 5 4 1 2 3 4 5 6 7 8', '0.5.4.1.2.3.4.5.6.7.8', '+90 541 234 56 78', '(0541) 234 56 78', 'sıfır beş dört bir iki üç dört beş altı yedi sekiz']) expect(phoneScan(t).hit, t).toBe(true);
    for (const t of ['4-4-2', '5v5', '1.250.000 altın', 'kod 4W4CHX', 'maç 21:30', '12.03.2026']) expect(phoneScan(t).hit, t).toBe(false);
  });
  it('link ve reklam', () => {
    for (const t of ['https://evil.example.com', 'www.site.com', 't.me/abc', 'wa.me/90', 'discord.gg/x', 'site nokta com', 't . me/abc', 'h t t p s : / / x.com']) expect(linkScan(t), t).toBe(true);
    expect(linkScan('merhaba nasılsınız')).toBe(false);
  });
  it('kademeli ceza: 2 uyarı, 3. ihlalde 1 saat susturma; test cezalandırmaz; çift ceza yok', async () => {
    const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const am = new AutoMod(st, () => t, async () => ({ team: 'Yeni FK' }));
    const T = await am.test('amk'); expect(T.hits.length).toBeGreaterThan(0); expect((await am.stateOf(7)).warns).toBe(0); // test: ceza yok
    const a: any = await am.gate(7, 'global', 'amk'); expect(a.notice).toContain('@Yeni FK'); expect(a.notice).toContain('Uyarı: 1/3');
    t += 20_000; const b: any = await am.gate(7, 'global', 'siktir git'); expect(b.warn).toBe(2);
    t += 20_000; const c: any = await am.gate(7, 'global', 'orospu'); expect(c.muteUntil).toBe(t + 3_600_000); expect(c.notice).toContain('1 saat');
    const d: any = await am.gate(7, 'global', 'merhaba'); expect(d.error).toBe('muted'); // susturulan yazamaz
    t += 3_600_001; expect(await am.gate(7, 'global', 'merhaba')).toBeNull(); // süre bitince otomatik açılır
    const multi: any = await am.gate(8, 'dm', 'amk 0541 234 56 78 https://x.com'); expect(multi.warn).toBe(1); expect((await am.stateOf(8)).warns).toBe(1); // tek mesaj, tek ceza
  });
  it('yanlış tespit cezayı geri alır, geçmişi silmez; genel istisna oluşmaz', async () => {
    const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const am = new AutoMod(st, () => t);
    const a: any = await am.gate(9, 'global', 'amk'); expect((await am.stateOf(9)).warns).toBe(1);
    expect(await am.falsePositive(a.logId, 'adm', 'hatalı tespit')).toMatchObject({ ok: true }); expect((await am.stateOf(9)).warns).toBe(0);
    const logs = await am.logs(); expect(logs[0].status).toBe('false_positive'); expect(logs[0].original).toBe('amk');
    expect(((await am.addExc({ kind: 'rule', value: '' } as any, 'adm', 'neden')) as any).error).toBe('rule_needs_scope');
  });
  it('NPC/otomatik mesaj taraması ve eski havuz temiz', async () => {
    const am = new AutoMod(new MemoryStore()); expect((await am.scan('amk')).hits.length).toBeGreaterThan(0); expect((await am.scan('Bugün maç var, hazır mısınız?')).hits.length).toBe(0);
  });
  it('sunucu kapısı ve arayüz bağlı', async () => {
    const { readFileSync } = await import('node:fs'); const app = readFileSync('server/src/app.ts', 'utf8'); expect(app).toContain('amod.gate('); expect(app).toContain('chatAi.clean'); const c = readFileSync('web-app/src/screens/chat.tsx', 'utf8'); expect(c).toContain('İtiraz Et'); expect(c).toContain("e === 'automod'");
  });
});
