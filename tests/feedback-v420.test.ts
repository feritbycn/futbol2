import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { FeedbackService, shortId } from '../server/src/feedback';
import { readFileSync } from 'node:fs';

const base = { cat: 'bug', title: 'Maç sonu donma', text: 'Maç sonunda ekran donuyor, tekrar açınca sonuç gelmiyor.', ver: '4.2.0', platform: 'android', sub: 'match', screen: 'Maçlar', steps: '1. Maç oyna', code: '' };
const mk = () => { const st = new MemoryStore(); const sent: any[] = []; let now = 1_700_000_000_000; const f = new FeedbackService(st, () => now, { notify: async (u, k, tpl, text) => { sent.push({ u, k, tpl, text }); } }); return { st, f, sent, adv: (ms: number) => { now += ms; } }; };
const verified = async (f: FeedbackService, uid = 1, o: any = {}) => { const r: any = await f.submit(uid, { ...base, ...o }); await f.moderate(r.id, { status: 'verified' }, 'adm'); return r.id as string; };
describe('Aşama 90: manuel ödül, kilitleme, sayaç', () => {
  it('ödül önce alınmayı bekler; Ödülü Al tek atomik işlem; çift/yarışan çağrı tek ödül; özet yalnız alınanı sayar', async () => {
    const { f, sent } = mk(); const id = await verified(f); expect((await f.grant(id, { kind: 'bug_small', reason: 'doğrulandı', confirm: true }, 'fin') as any).ok).toBe(true);
    expect(sent.at(-1).text).toContain('seni bekliyor'); let s: any = await f.summary(1); expect(s.gold).toBe(0); expect(s.rewarded).toBe(0); expect(s.unclaimed).toBe(1);
    const rs: any[] = await Promise.all([f.claim(1, id), f.claim(1, id), f.claim(1, id)]); expect(rs.filter((r) => r.ok).length).toBe(1); expect(rs.filter((r) => r.error === 'already_claimed').length).toBe(2);
    s = await f.summary(1); expect(s.gold).toBe(5000); expect(s.rewarded).toBe(1); expect(s.unclaimed).toBe(0);
    let r: any = await f.rewards(1); expect(r.toApply.length).toBe(1); expect(r.pending.length).toBe(0); await f.ack(1, [id]); r = await f.rewards(1); expect(r.toApply.length).toBe(0); expect((await f.claim(1, id) as any).error).toBe('already_claimed');
    expect((await f.claim(2, id) as any).error).toBe('unknown');
  });
  it('eski (v88) otomatik eklenmiş ödül ack ile Alındı olur ve tekrar alınamaz', async () => {
    const { f } = mk(); const id = await verified(f); await f.grant(id, { kind: 'bug_small', reason: 'eski', confirm: true }, 'fin'); await f.ack(1, [id]); expect((await f.claim(1, id) as any).error).toBe('already_claimed'); expect((await f.summary(1)).gold).toBe(5000);
  });
  it('ödül iptali yalnız alınmamış ödülde; bütçe iade edilir; iptal edilen alınamaz; gerekçe şart', async () => {
    const { f } = mk(); const id = await verified(f); await f.grant(id, { kind: 'bug_small', reason: 'x1x', confirm: true }, 'fin'); let b: any = await f.budget(); expect(b.reserved).toBe(5000); expect(b.day).toBe(5000);
    expect((await f.cancelReward(id, 'a', 'fin') as any).error).toBe('reason_required'); expect((await f.cancelReward(id, 'hatalı tanım', 'fin') as any).ok).toBe(true); b = await f.budget(); expect(b.day).toBe(0); expect(b.reserved).toBe(0);
    expect((await f.claim(1, id) as any).error).toBe('cancelled'); expect((await f.cancelReward(id, 'tekrar', 'fin') as any).error).toBe('not_pending');
    const id2 = await verified(f, 1, { title: 'İkinci hata', text: 'Farklı bir hata açıklaması burada yazıyor.' }); await f.grant(id2, { kind: 'bug_small', reason: 'x2x', confirm: true }, 'fin'); await f.claim(1, id2); expect((await f.cancelReward(id2, 'sonradan', 'fin') as any).error).toBe('not_pending'); b = await f.budget(); expect(b.claimed).toBe(5000); expect(b.day).toBe(5000);
  });
  it('kilitle ve kapat: gerekçe şart, oyuncu yazamaz, okur; hazır ödül iptal olmaz ve kapalıyken alınabilir; yeniden aç', async () => {
    const { f, sent } = mk(); const id = await verified(f); await f.grant(id, { kind: 'bug_small', reason: 'x1x', confirm: true }, 'fin');
    expect((await f.close(id, 'x', 'adm') as any).error).toBe('reason_required'); expect((await f.close(id, 'sorun çözüldü', 'adm') as any).ok).toBe(true); expect((await f.close(id, 'tekrar', 'adm') as any).error).toBe('locked');
    expect(sent.at(-1).text).not.toContain('kapatıldı'); /* V4.3.13: kilitleme bildirim göndermez */ expect((await f.post(1, id, { text: 'yeni mesaj' }) as any).error).toBe('locked'); expect((await f.reply(id, 'cevap', 'adm') as any).error).toBe('locked');
    const one: any = await f.mineOne(1, id); expect(one.locked).toBe(true); expect(one.reward.pending).toBe(true); expect((await f.claim(1, id) as any).ok).toBe(true);
    expect((await f.reopen(id, 'yeni bilgi', 'adm') as any).ok).toBe(true); expect((await f.post(1, id, { text: 'yeni mesaj' }) as any).ok).toBe(true); expect((await f.reopen(id, 'yeni bilgi', 'adm') as any).error).toBe('not_locked');
  });
  it('okundu: yalnız ilgili başvuru okunur, diğerleri etkilenmez, sayaç hemen sıfırlanır; alınmamış ödül sayacı etkilemez', async () => {
    const { f } = mk(); const a = await verified(f, 1); const b = await verified(f, 1, { title: 'Başka hata', text: 'Farklı bir hata açıklaması burada yazıyor.' }); await f.reply(a, 'cevap 1', 'adm'); await f.reply(b, 'cevap 2', 'adm'); expect((await f.summary(1)).unread).toBe(2);
    const r: any = await f.markRead(1, a); expect(r.unread).toBe(1); expect((await f.summary(1)).unread).toBe(1); expect((await f.markRead(1, b) as any).unread).toBe(0);
    await f.grant(a, { kind: 'bug_small', reason: 'x1x', confirm: true }, 'fin'); expect((await f.summary(1)).unread).toBe(1); await f.markRead(1, a); const s: any = await f.summary(1); expect(s.unread).toBe(0); expect(s.unclaimed).toBe(1);
  });
  it('kısa ID, iç not oyuncuya görünmez, manuel ödül ayarı', async () => {
    const { f } = mk(); const r: any = await f.submit(1, base); const l: any = await f.mine(1); expect(l[0].sid).toMatch(/^HT-\d{4,}$/); expect(shortId({ id: 'FBabcdef123456', cat: 'feature' })).toMatch(/^ON-/);
    await f.note(r.id, 'iç not', 'adm'); const adm: any = await f.get(r.id); expect(adm.notes.length).toBe(1); expect(JSON.stringify(await f.mineOne(1, r.id))).not.toContain('iç not'); expect((await f.publicCfg()).manualClaim).toBe(true);
    expect((await f.setCfg({ manualClaim: false, reason: 'test' }, 'a') as any).ok).toBe(true); expect((await f.publicCfg()).manualClaim).toBe(false);
  });
  it('arayüz: admin üç sekme, kartlar, detay sayfası, kilit/ödül düğmeleri, hamburger+kart CSS, emoji→SVG; sohbette TAG yalnız ilk üç klanda altın/gümüş/bronz', () => {
    const h = readFileSync(new URL('../admin-panel/index.html', import.meta.url), 'utf8'); for (const t of ['Başvurular', 'Ödüller', 'Ayarlar', 'Başvuru Detayı', 'Kilitle ve Kapat', 'Kilidi Aç ve Yeniden Aç', 'Ödül Tanımla', 'İç notlar', 'Manuel ödül alma', 'table.rt', 'FI_P']) expect(h).toContain(t);
    const c = readFileSync(new URL('../admin-panel/console.html', import.meta.url), 'utf8'); expect(c).toContain('FI_UI'); expect(c).toContain('table.rt');
    const ch = readFileSync(new URL('../web-app/src/screens/chat.tsx', import.meta.url), 'utf8'); expect(ch).toContain('ch-tag'); expect(ch).toContain("go('clanView'"); expect(readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8')).toMatch(/\.ctg-1 \.ctg-t\{background-image/);
  });
});
