import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ChatGuide } from '../server/src/chatGuide';
import { GUIDE_KB } from '../server/src/chatGuideKb';
import { CONV_V1 } from '../server/src/chatConvData';
import { POOL_V3 } from '../server/src/chatPoolData';
const F: Record<string, string> = { warSizes: '5, 10 ve 20', warMin: '5', warDur: '1 saat', createFee: '100.000', capStart: '20', caps: '25, 30, 40 ve 50', donMin: '100', donMax: '1.000', donDay: '3.000', cdText: 'klan değiştirme bekleme süresi 60 dakika', hirePeriod: '7', hirePrice: '2.500 - 8.000' };
const mk = () => { const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); st.kvPut('guide:cfg', { extraChance: 0 }); const g = new ChatGuide(st, () => t); g.facts = async () => F; g.rows = async () => [{ id: -1, club: 'Yıldız FK' }, { id: -2, club: 'Kartal SK' }, { id: -3, club: 'Aslan GS' }]; g.clean = async (x) => !/amk/.test(x);
  let mid = 100; const msgs: any[] = []; const say = async (uid: number, name: string, text: string, ch: 'global' | 'clan' = 'global', clan = 0) => { const id = ++mid; msgs.push({ id, ts: t, uid, name, body: text }); return g.observe(ch, clan, uid, name, text, id); };
  const adv = (ms: number) => { t += ms; }; const pump = async (ch: 'global' | 'clan' = 'global', clan = 0) => { const out: string[] = []; for (let i = 0; i < 4; i++) { adv(35_000); const n = await g.tick(ch, clan, async () => msgs); if (n) { const l = (await g.history(50))[0]; out.push(l.text); } } return out; };
  return { st, g, say, adv, pump, msgs, now: () => t };
};
const ask = async (q: string) => { const h = mk(); const r = await h.say(7, 'Yeni FK', q); const a = await h.pump(); return { r, a }; };
describe('V4.3.20 akıllı rehber: soru algılama', () => {
  it('bozuk yazım, kısaltma, Türkçe karaktersiz ve soru işaretsiz sorular doğru konuya gider', async () => {
    const cases: [string, RegExp][] = [['klan savaşı kaç kişilik', /5 kişi|5, 10 ve 20/], ['kln svşı kaç kşilik', /5 kişi|5, 10 ve 20/], ['Klan savasi kac kisilik', /5 kişi|5, 10 ve 20/], ['altn nrdn kasılır', /görev|maç/], ['elmz nasıl kznılır', /elmas/], ['tkm gücü nasl artıyo', /oyuncu/], ['svy nasıl yükseltilir', /xp/], ['fzla kartları napcam', /geliştirme|gelişim/], ['433 mü 442 mi ii', /4-3-3|4-4-2|kadro/], ['klndan cıktım ne zmn grerim', /bekleme/], ['klan kurmak için ne lazım', /100\.000/], ['KLAN SAVAŞI NE KADAR SÜRÜYO', /1 saat/]];
    for (const [q, re] of cases) { const { a } = await ask(q); expect(a.length, q).toBeGreaterThan(0); expect(a[0], q).toMatch(re); }
  });
  it('sohbet/alakasız mesajlara ve yanlış alarmlara cevap verilmez', async () => { for (const q of ['bugün hava çok güzel', 'selam herkese', 'maçı kazandık yaşasın', 'amk klan savaşı kaç kişilik', '@ali klan savaşı kaç kişilik']) { const { a } = await ask(q); expect(a.length, q).toBe(0); } });
  it('bilinmeyen oyun sorusu uydurulmaz: cevap yok, "cevaplanamayanlar" listesine düşer', async () => { const h = mk(); const r = await h.say(7, 'Yeni FK', 'stadyum içindeki hologram sistemi nasıl çalışıyor'); expect(r.queued).toBe(0); expect(await h.pump()).toEqual([]); });
});
describe('V4.3.20 bağlam ve eşzamanlılık', () => {
  it('devam soruları önceki konuyu hatırlar; güncel sunucu ayarını kullanır; teşekkürle biter', async () => {
    const h = mk(); await h.say(7, 'Yeni FK', 'klan savaşı kaç kşilik'); let a = await h.pump(); expect(a[0]).toMatch(/5 kişi/);
    await h.say(7, 'Yeni FK', '10 da oluomu'); a = await h.pump(); expect(a[0]).toMatch(/10/); await h.say(7, 'Yeni FK', 'ne kadar sürüyo'); a = await h.pump(); expect(a[0]).toMatch(/1 saat|süre/);
    await h.say(7, 'Yeni FK', 'tmm saol'); a = await h.pump(); expect(a[0]).toMatch(/rica|ne demek/); await h.say(7, 'Yeni FK', 'tmm saol'); expect(await h.pump()).toEqual([]); // konuşma bitti, uzatılmaz
  });
  it('klan bekleme süresi ayarı değişince cevap güncellenir', async () => { const h = mk(); h.g.facts = async () => ({ ...F, cdText: 'klan değiştirme bekleme süresi 2 saat' }); await h.say(7, 'Yeni FK', 'klndan cıktım'); await h.pump(); await h.say(7, 'Yeni FK', 'kac dk beklicem'); const a = await h.pump(); expect(a[0]).toContain('2 saat'); });
  it('aynı anda soran oyuncuların konuşmaları karışmaz', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'klan savaşı kaç kişilik'); await h.say(8, 'Kartal SK', 'elmas nasıl kazanılır'); const a = await h.pump(); expect(a.length).toBe(2); expect(a.join('|')).toMatch(/5 kişi/); expect(a.join('|')).toMatch(/elmas/); await h.say(8, 'Kartal SK', 'ne kadar sürüyo'); const b = await h.pump(); expect(b.join('|')).not.toMatch(/savaş/); });
  it('aynı soruya ikinci kez / tekrar cevap gönderilmez; bir mesaja en çok 2 cevap', async () => { const h = mk(); const m1 = await h.g.observe('global', 0, 7, 'Yeni FK', 'klan kurmak için ne lazım', 500); expect(m1.queued).toBeGreaterThan(0); const m2 = await h.g.observe('global', 0, 7, 'Yeni FK', 'klan kurmak için ne lazım', 500); expect(m2.queued).toBe(0); expect((await h.pump()).length).toBeLessThanOrEqual(2); });
  it('gerçek oyuncu zaten doğru cevap verdiyse otomatik cevap gönderilmez', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'klan kurmak için ne lazım'); h.adv(5_000); await h.say(9, 'Ali FK', 'klan kurmak için 100.000 altın lazım'); expect(await h.pump()).toEqual([]); });
  it('yeni konuya geçilince eski konunun cevabı gönderilmez', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'klan savaşı kaç kişilik'); await h.say(7, 'Yeni FK', 'elmas nasıl kazanılır'); const a = await h.pump(); expect(a.join('|')).toMatch(/elmas/); expect(a.join('|')).not.toMatch(/5 kişi/); });
  it('bağlam hafıza süresi dolunca devam sorusu bağımsız kabul edilir', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'klan savaşı kaç kişilik'); await h.pump(); h.adv(10 * 60_000); expect(await h.st.kvGet('guide:ctx:global:0:7')).toBeTruthy(); await h.say(7, 'Yeni FK', 'ne kadar sürüyo'); const a = await h.pump(); expect(a.join('|')).toMatch(/yoksa/); /* bağlam sona erdi: eski konu varsayılmaz, açıklama istenir */ });
  it('klan kanalı kendi bağlamında çalışır; cevap klan sohbetine yazılır', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'bağış nasıl yapılır', 'clan', 3); const a = await h.pump('clan', 3); expect(a.length).toBe(1); const l = (await h.st.kvGet('clanchat:3')) as any[]; expect(l[0].sim).toBe(true); expect(l[0].body).toContain('@Yeni FK'); });
});
describe('V4.3.20 yönetim ve güvenlik', () => {
  it('rehber kapatılınca bekleyen cevaplar iptal edilir; kanal anahtarları çalışır', async () => { const h = mk(); await h.say(7, 'Yeni FK', 'elmas nasıl kazanılır'); await h.g.setCfg({ enabled: false }, 't'); expect(await h.pump()).toEqual([]); await h.g.setCfg({ enabled: true, global: false }, 't'); expect((await h.say(8, 'K', 'elmas nasıl kazanılır')).queued).toBe(0); });
  it('süre ayarları doğrulanır; günlük sınır uygulanır', async () => { const h = mk(); expect((await h.g.setCfg({ minSec: 90, maxSec: 30 }, 't')).ok).toBe(false); expect((await h.g.setCfg({ minSec: 5, maxSec: 8 }, 't')).ok).toBe(true); await h.g.setCfg({ dailyMax: 0 }, 't'); const y = mk(); await y.g.setCfg({ dailyMax: 0 }, 't'); await y.say(7, 'A', 'elmas nasıl kazanılır'); expect(await y.pump()).toEqual([]); });
  it('admin cevap ekleyince cevaplanamayan soru bilgi tabanına girer ve aynı anlamdaki soru cevaplanır; moderasyondan geçmeyen girdi reddedilir', async () => { const h = mk(); const q = 'stadyum içindeki hologram sistemi nasıl çalışıyor'; await h.say(7, 'Yeni FK', q); expect(await h.pump()).toEqual([]); const u = (await h.g.unanswered()); expect(u.length).toBe(1); const r: any = await h.g.answerUnanswered(u[0].id, { a: 'Sezon Bileti ekranında fiyat yazıyo', topic: 'Sezon bileti' }, 'admin'); expect(r.ok).toBe(true); await h.say(8, 'Kartal SK', 'stadyum içindeki hologram sistemi nasıl çalışıyor'); expect((await h.pump()).join('')).toContain('Sezon Bileti ekranında'); expect((await h.g.saveEntry({ phr: ['test amk'], a: ['x yy'] }, 'a')).ok).toBe(false); });
  it('kısaltma sözlüğü genişletilebilir', async () => { const h = mk(); await h.g.setAbbr('elmsz', 'elmas', 'admin'); await h.say(7, 'Yeni FK', 'elmsz nasıl kazanılır'); expect((await h.pump()).join('')).toMatch(/elmas/); });
  it('moderasyon kuralları: yasaklı mesaja rehber cevabı yok; şifre/telefon istenmez; cevaplar link içermez', () => { for (const e of GUIDE_KB) for (const a of e.a) { expect(a).not.toMatch(/https?:|www\.|@|şifre.*(yaz|gönder|ver)\b|telefon numaran/i); } });
  it('mevcut 2.000 bağımsız mesaj ve 2.000+ senaryo korunur', () => { expect(POOL_V3.length).toBeGreaterThanOrEqual(2000); expect(CONV_V1.length).toBeGreaterThanOrEqual(2000); });
});
import { readFileSync } from 'node:fs';
describe('V4.3.20 yönetim paneli arayüzü', () => {
  it('rehber yönetimi Yapay Zekâ Sohbeti bölümünde; ayar/sözlük/bilgi tabanı/cevaplanamayan/geçmiş/istatistik/deneme bağlı; ham textarea yok', () => {
    const h = readFileSync('admin-panel/index.html', 'utf8'); expect(h).toContain('async function guideUI'); expect(h).toContain('id="gd-host"');
    for (const p of ['/admin/chatguide/cfg', '/admin/chatguide/abbr', '/admin/chatguide/kb', '/admin/chatguide/unanswered', '/admin/chatguide/history', '/admin/chatguide/wrong', '/admin/chatguide/test']) expect(h).toContain(p);
    for (const l of ['Gerçek oyunculara cevap ver', 'Global sohbet cevapları', 'Klan sohbeti cevapları', 'Minimum cevap süresi', 'Maksimum cevap süresi', 'Soru başına maksimum cevap sayısı', 'Günlük otomatik cevap sınırı', 'Konuşma hafıza süresi', 'Yazım hatası algılama', 'Kısaltma algılama', 'Cevaplanamayan soru', 'Otomatik Cevap Geçmişi', 'Bugün algılanan soru']) expect(h).toContain(l);
    expect(h).not.toContain('<textarea');
  });
});
