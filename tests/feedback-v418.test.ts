import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { FeedbackService, FB_DEFAULTS, weekKey } from '../server/src/feedback';
import { createApp } from '../server/src/app';
import { permFor, can } from '../server/src/adminAuth';

const base = { cat: 'bug', title: 'Maç sonu donma', text: 'Maç sonunda ekran donuyor, tekrar açınca sonuç gelmiyor.', ver: '4.1.8', platform: 'android', sub: 'match', screen: 'Maçlar', steps: '1. Maç oyna 2. Bitir', code: '' };
const mk = (t = 1_700_000_000_000) => { const st = new MemoryStore(); const sent: any[] = []; let now = t; const f = new FeedbackService(st, () => now, { notify: async (u, k, tpl, text) => { sent.push({ u, k, tpl, text }); } }); return { st, f, sent, adv: (ms: number) => { now += ms; } }; };
describe('Aşama 88 hata & öneri + ödül', () => {
  it('varsayılan ödül tutarları ve oyuncuya görünen üst sınır admin tutarından türer', async () => {
    const { f } = mk(); expect(FB_DEFAULTS.amounts).toMatchObject({ bug_small: 5000, bug_major: 15000, bug_big: 40000, bug_critical: 75000, idea: 10000, idea_major: 25000, idea_week: 50000 });
    let p: any = await f.publicCfg(); expect(p.caps.bug).toBe(75000); expect(p.caps.idea).toBe(50000);
    expect((await f.setCfg({ amounts: { bug_critical: 90000 }, reason: 'deneme' }, 'a') as any).ok).toBe(true); p = await f.publicCfg(); expect(p.caps.bug).toBe(90000);
    expect(await f.setCfg({ amounts: { bug_critical: 1 } }, 'a')).toEqual({ ok: false, err: 'reason_required' }); await f.setCfg({ showCaps: false, reason: 'gizle' }, 'a'); expect((await f.publicCfg()).caps).toBeNull();
  });
  it('gönderim: başlık/ekran/adım kaydedilir, güvenlik hatası sec işaretli ve yönetici izni olmayana gizli; sistem kapalıyken reddedilir', async () => {
    const { f } = mk(); const r: any = await f.submit(1, base); expect(r.ok).toBe(true); const d: any = await f.get(r.id); expect(d).toMatchObject({ title: 'Maç sonu donma', screen: 'Maçlar', sub: 'match', sec: false, user: { id: 1 } });
    const s: any = await f.submit(1, { ...base, sub: 'security', title: 'Güvenlik açığı', text: 'Başka kullanıcı verisine erişebiliyorum burada.' }); expect((await f.list(undefined, { canSec: false })).length).toBe(1); expect((await f.list(undefined, { canSec: true })).length).toBe(2); expect(await f.get(s.id, false)).toBeNull();
    await f.setCfg({ bugOn: false, reason: 'kapat' }, 'a'); expect(await f.submit(2, base)).toEqual({ error: 'disabled' }); expect(await f.submit(2, { ...base, cat: 'feature', sub: 'ui', text: 'Yeni bir arayüz önerisi yazıyorum.' })).toMatchObject({ ok: true });
  });
  it('günlük ve haftalık başvuru sınırı ayarlanabilir', async () => {
    const { f, adv } = mk(); await f.setCfg({ dailyLimit: 2, weeklyLimit: 3, reason: 'sinir' }, 'a'); const s = (n: number) => f.submit(1, { ...base, title: `Hata ${n}`, text: `Farklı açıklama numarası ${n} burada yazıyor.` }) as Promise<any>;
    expect((await s(1)).ok).toBe(true); expect((await s(2)).ok).toBe(true); expect(await s(3)).toEqual({ error: 'rate_limited' }); adv(86_400_000); expect((await s(4)).ok).toBe(true); adv(86_400_000); expect(await s(5)).toEqual({ error: 'weekly_limit' });
  });
  it('ödül: doğrulanmamış/onaysız/gerekçesiz verilmez; bir kez verilir; çift ödül yok; kopya işaretli ödül yok; bildirim gider', async () => {
    const { f, sent } = mk(); const a: any = await f.submit(5, base); const g = (id: string, o: any = {}) => f.grant(id, { kind: 'bug_major', confirm: true, reason: 'Doğrulandı', ...o }, 'fin') as Promise<any>;
    expect(await g(a.id)).toEqual({ error: 'not_verified' }); await f.moderate(a.id, { status: 'verified' }, 'dest'); expect(await g(a.id, { confirm: false })).toEqual({ error: 'confirm_required' }); expect(await g(a.id, { reason: 'x' })).toEqual({ error: 'reason_required' }); expect(await g(a.id, { kind: 'idea' })).toEqual({ error: 'kind_mismatch' });
    const ok = await g(a.id); expect(ok).toMatchObject({ ok: true, reward: { gold: 15000, kind: 'bug_major' } }); expect(await g(a.id)).toEqual({ error: 'already_rewarded' });
    const [first, ...rest] = await Promise.all([g(a.id), g(a.id)]); void first; void rest;
    expect(sent.filter((x) => x.tpl === 'fbReward').length).toBe(1); expect(sent.find((x) => x.tpl === 'fbReward')!.text).toContain('15.000 altın');
    const b: any = await f.submit(6, base); await f.moderate(b.id, { status: 'verified' }, 'd'); expect((await f.get(b.id) as any).dupOf).toBe(a.id); expect(await g(b.id)).toEqual({ error: 'duplicate_flag' }); await f.moderate(b.id, { status: 'verified', dupOf: null }, 'd'); expect((await g(b.id)).ok).toBe(true);
  });
  it('bütçe: günlük/haftalık aşılamaz, başarısız ödül bütçeyi tüketmez; üst sınır; ödül kapalıyken verilmez; haftanın önerisi haftada bir', async () => {
    const { f } = mk(); await f.setCfg({ dailyBudget: 20000, grantMaxGold: 18000, reason: 'bütçe' }, 'a'); const mkv = async (u: number, n: number) => { const r: any = await f.submit(u, { ...base, cat: 'feature', sub: 'ui', title: `Öneri ${n}`, text: `Farklı öneri metni numarası ${n} burada.` }); await f.moderate(r.id, { status: 'planned' }, 'd'); return r.id as string; };
    const i1 = await mkv(1, 1), i2 = await mkv(2, 2), i3 = await mkv(3, 3); const g = (id: string, o: any) => f.grant(id, { confirm: true, reason: 'iyi öneri', ...o }, 'fin') as Promise<any>;
    expect(await g(i1, { kind: 'idea', gold: 19000 })).toEqual({ error: 'over_limit' }); expect((await g(i1, { kind: 'idea', gold: 12000 })).ok).toBe(true); expect(await g(i2, { kind: 'idea', gold: 12000 })).toEqual({ error: 'budget_exceeded' });
    expect((await f.budget()).day).toBe(12000); expect((await g(i2, { kind: 'idea', gold: 8000 })).ok).toBe(true); expect(await g(i3, { kind: 'idea_week', gold: 1 })).toEqual({ error: 'budget_exceeded' }); expect(await f.grant(i3, { kind: 'idea_week', gold: 1, confirm: true, reason: 'abc' }, 'x')).toEqual({ error: 'budget_exceeded' });
    await f.setCfg({ dailyBudget: 500000, reason: 'artır' }, 'a'); expect((await g(i3, { kind: 'idea_week', gold: 50000 })).error).toBe('over_limit'); await f.setCfg({ grantMaxGold: 60000, reason: 'artır' }, 'a'); expect((await g(i3, { kind: 'idea_week', gold: 50000 })).ok).toBe(true);
    const i4 = await mkv(4, 4); expect(await g(i4, { kind: 'idea_week', gold: 50000 })).toEqual({ error: 'week_taken' }); await f.setCfg({ rewardOn: false, reason: 'kapat' }, 'a'); expect(await g(i4, { kind: 'idea', gold: 100 })).toEqual({ error: 'reward_off' }); expect(weekKey(Date.UTC(2026, 11, 16))).toBe('2026-12-14');
  });
  it('ödül iki aşamalı: oyuncu bekleyen ödülü görür, ack sonrası geçmişe düşer, tekrar ack etkisiz; başkası ack edemez; ödüllü kayıt silinemez', async () => {
    const { f } = mk(); const a: any = await f.submit(7, base); await f.moderate(a.id, { status: 'resolved' }, 'd'); await f.grant(a.id, { kind: 'bug_small', diamonds: 3, confirm: true, reason: 'gerçek hata' }, 'fin');
    let r: any = await f.rewards(7); expect(r.pending).toHaveLength(1); expect(r.pending[0]).toMatchObject({ gold: 5000, dia: 3 }); expect(await f.ack(8, [a.id])).toEqual({ ok: true, acked: 0 }); expect(await f.ack(7, [a.id])).toEqual({ ok: true, acked: 1 }); expect(await f.ack(7, [a.id])).toEqual({ ok: true, acked: 0 });
    r = await f.rewards(7); expect(r.pending).toHaveLength(0); expect(r.history).toHaveLength(1); expect(await f.summary(7)).toMatchObject({ rewarded: 1, gold: 5000, diamonds: 3, unclaimed: 0 }); expect(await f.remove(7, a.id)).toEqual({ error: 'rewarded' });
  });
  it('mesajlaşma ve okunmamış sayacı: personel cevabı su işaretler, oyuncu okuyunca temizlenir; oyuncu mesajı bekleyen işaretler; personel adı gizli', async () => {
    const { f, sent } = mk(); const a: any = await f.submit(9, base); expect(await f.reply(a.id, 'Hangi cihazda oluyor? destek@site.com', 'ali', 'need_info')).toEqual({ ok: true }); expect((await f.summary(9)).unread).toBe(1);
    const one: any = await f.mineOne(9, a.id); expect(one.status).toBe('need_info'); expect(one.msgs[0]).toEqual({ at: expect.any(Number), from: 'staff', text: expect.not.stringContaining('destek@site') }); expect(JSON.stringify(one)).not.toContain('ali'); expect(sent.some((x) => x.tpl === 'fbUpdate')).toBe(true);
    await f.markRead(9, a.id); expect((await f.summary(9)).unread).toBe(0); expect(await f.post(10, a.id, { text: 'merhaba' })).toEqual({ error: 'unknown' }); expect(await f.post(9, a.id, { text: 'Samsung A52' })).toEqual({ ok: true }); expect((await f.list(undefined, { waiting: true })).length).toBe(1);
    await f.reply(a.id, 'Teşekkürler', 'ali'); expect((await f.list(undefined, { waiting: true })).length).toBe(0);
  });
  it('HTTP: oyuncu uçları oturumlu; ödül yalnız payments.write (finans/owner); ayar config.write; destek rolü ödül veremez', async () => {
    expect(permFor('POST', '/admin/feedback/x/reward')).toBe('payments.write'); expect(permFor('PUT', '/admin/feedback/cfg')).toBe('config.write'); expect(permFor('PUT', '/admin/feedback/x')).toBe('social.moderate'); expect(can(['support'], 'payments.write')).toBe(false); expect(can(['finance'], 'payments.write')).toBe(true);
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const L = { 'x-admin-token': 'adm' };
    expect((await j('GET', '/api/feedback/config')).status).toBe(401); const a: any = await (await j('POST', '/api/register', { username: 'fbq1', password: 'secret1' })).json(); const ha = { authorization: 'Bearer ' + a.token };
    expect(((await (await j('GET', '/api/feedback/config', undefined, ha)).json()) as any).caps.bug).toBe(75000);
    const r: any = await (await j('POST', '/api/feedback', base, ha)).json(); expect(r.ok).toBe(true); expect((await j('POST', '/admin/feedback/' + r.id + '/reward', { kind: 'bug_small', confirm: true, reason: 'abc' })).status).toBe(401);
    expect((await j('POST', '/admin/feedback/' + r.id + '/reward', { kind: 'bug_small', confirm: true, reason: 'abc' }, L)).status).toBe(400); expect((await j('PUT', '/admin/feedback/' + r.id, { status: 'verified', reply: 'Doğruladık' }, L)).status).toBe(200);
    const g = await j('POST', '/admin/feedback/' + r.id + '/reward', { kind: 'bug_small', confirm: true, reason: 'Gerçek hata' }, L); expect(g.status).toBe(200); expect((await j('POST', '/admin/feedback/' + r.id + '/reward', { kind: 'bug_small', confirm: true, reason: 'Gerçek hata' }, L)).status).toBe(409);
    const rw: any = await (await j('GET', '/api/feedback/rewards', undefined, ha)).json(); expect(rw.pending[0].gold).toBe(5000); expect(((await (await j('GET', '/api/feedback/summary', undefined, ha)).json()) as any).unclaimed).toBe(1);
    expect(((await (await j('POST', '/api/feedback/ack', { ids: [r.id] }, ha)).json()) as any).acked).toBe(1); expect((await j('POST', `/api/feedback/item/${r.id}/msg`, { text: 'Teşekkürler' }, ha)).status).toBe(200); expect(((await (await j('GET', `/api/feedback/item/${r.id}`, undefined, ha)).json()) as any).msgs.length).toBe(2);
    const inbox: any = await (await j('GET', '/api/notif', undefined, ha)).json().catch(() => null); void inbox; server.close();
  });
});
