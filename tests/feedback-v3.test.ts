import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { redact, hasSecret } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { FeedbackService, LIMITS } from '../server/src/feedback';
import { createApp } from '../server/src/app';
import { permFor, can } from '../server/src/adminAuth';

const base = { cat: 'bug', text: 'Maç sonunda ekran donuyor, tekrar açınca sonuç gelmiyor.', ver: '3.0.0', platform: 'android', code: 'E_MATCH_42' };
const PNG = 'data:image/png;base64,' + Buffer.from('x'.repeat(2000)).toString('base64');
describe('62/64 geri bildirim ve destek kayıtları', () => {
  it('ZORUNLU: destek kaydı hassas veri sızdırmaz — jeton, parola, e-posta, telefon, kart, uzun sır metinden ayıklanır; kayıtta kullanıcı e-postası/kayıt dosyası alanı yok', async () => {
    const f = new FeedbackService(new MemoryStore(), () => 1_700_000_000_000); const secret = 'Giriş Bearer abc123def456ghi789 oldu. mail: ali.veli@example.com tel 0532 123 45 67 kart 4111 1111 1111 1111 şifre: Gizli123! token=eyJhbGciOi.eyJzdWIiOjF9.abcdEFGH kod ' + 'A1b2C3d4'.repeat(5);
    const r: any = await f.submit(7, { ...base, text: secret }); expect(r.ok).toBe(true); const [it] = (await f.mine(7)) as any[]; for (const bad of ['abc123def456', 'ali.veli', 'example.com', '0532', '4111', 'Gizli123', 'eyJhbGciOi', 'A1b2C3d4A1b2C3d4']) expect(it.text).not.toContain(bad);
    expect(it.text).toContain('[e-posta]'); expect(hasSecret(secret)).toBe(true); expect(hasSecret('Maç sonunda ekran donuyor')).toBe(false); expect(redact('Skor 3-2, 90. dk, kod E_MATCH_42')).toBe('Skor 3-2, 90. dk, kod E_MATCH_42');
    const raw: any = await (f as any).store.kvGet(`fb:item:${r.id}`); expect(Object.keys(raw).sort()).toEqual(['cat', 'code', 'createdAt', 'hasShot', 'hist', 'id', 'platform', 'sid', 'status', 'sum', 'text', 'uid', 'updatedAt', 'ver']); expect(Object.keys(raw)).not.toContain('email'); expect(JSON.stringify(raw)).not.toMatch(/abc123def|example\.com|Gizli123|4111/);
    const m: any = await f.moderate(r.id, { status: 'resolved', reply: 'Çözüldü. İletişim: destek@site.com şifre: x1' }, 'ali'); expect(m.ok).toBe(true); const [i2] = (await f.mine(7)) as any[]; expect(i2.reply).not.toMatch(/destek@site|x1/); expect(i2.status).toBe('resolved');
  });
  it('doğrulama: kategori/uzunluk/sürüm/platform; hata kodu biçimi; ekran görüntüsü yalnız onayla, tür+boyut sınırlı ve kullanıcı görünümüne sızmaz', async () => {
    const f = new FeedbackService(new MemoryStore()); const bad = async (o: any) => (await f.submit(1, { ...base, ...o })) as any;
    expect(await bad({ cat: 'x' })).toEqual({ error: 'invalid' }); expect(await bad({ text: 'kısa' })).toEqual({ error: 'invalid' }); expect(await bad({ text: 'a'.repeat(LIMITS.textMax + 1) })).toEqual({ error: 'invalid' }); expect(await bad({ ver: '' })).toEqual({ error: 'invalid' }); expect(await bad({ platform: 'tv' })).toEqual({ error: 'invalid' });
    expect(await bad({ shot: PNG })).toEqual({ error: 'consent_required' }); expect(await bad({ shot: PNG, consent: true, text: 'Görüntü ekli hata açıklaması bir.' })).toMatchObject({ ok: true }); expect(await bad({ shot: 'data:image/svg+xml;base64,AAAA', consent: true })).toEqual({ error: 'shot_invalid' }); expect(await bad({ shot: 'data:text/html;base64,AAAA', consent: true })).toEqual({ error: 'shot_invalid' });
    const big = 'data:image/jpeg;base64,' + Buffer.from('y'.repeat(LIMITS.shotMaxBytes + 5000)).toString('base64'); expect(await bad({ shot: big, consent: true })).toEqual({ error: 'shot_too_large' });
    const mine: any[] = await f.mine(1); expect(mine.length).toBe(1); expect(mine[0].hasShot).toBe(true); expect(mine[0].shot).toBeUndefined(); expect((await bad({ code: 'a b!', text: 'Hata kodu geçersiz biçimde bir açıklama.' }))).toMatchObject({ ok: true }); expect(((await f.mine(1)) as any[]).find((x) => x.text.includes('geçersiz biçimde'))!.code).toBe('INVALID');
  });
  it('günlük sınır (5/gün/kullanıcı), 10 dk içinde aynı metin tekrarı engellenir, ertesi gün yeniden; kullanıcılar birbirinin kaydını göremez/silemez; kendi kaydını siler', async () => {
    let t = Date.UTC(2031, 0, 1, 10); const f = new FeedbackService(new MemoryStore(), () => t); const sub = (uid: number, n: number) => f.submit(uid, { ...base, text: `Farklı açıklama numarası ${n} burada.` }) as Promise<any>;
    for (let i = 0; i < LIMITS.perDay; i++) { expect((await sub(1, i)).ok).toBe(true); t += 1000; } expect(await sub(1, 99)).toEqual({ error: 'rate_limited' }); expect((await sub(2, 1)).ok).toBe(true);
    t += 86_400_000; const same = await f.submit(1, { ...base, text: 'Tekrar eden aynı açıklama metni.' }) as any; expect(same.ok).toBe(true); t += 60_000; expect(await f.submit(1, { ...base, text: 'Tekrar eden aynı açıklama metni.' })).toEqual({ error: 'duplicate' });
    const mine2 = (await f.mine(2)) as any[]; expect(mine2.length).toBe(1); expect(await f.remove(1, mine2[0].id)).toEqual({ error: 'unknown' }); expect(await f.remove(2, mine2[0].id)).toEqual({ ok: true }); expect((await f.mine(2)).length).toBe(0);
  });
  it('moderasyon: durum akışı geçerli değerlerle, geçmiş (kim/ne zaman) tutulur; bilinmeyen kayıt/durum reddedilir; yönetici ayrıntısı ekran görüntüsünü içerir', async () => {
    let t = 1000; const f = new FeedbackService(new MemoryStore(), () => t); const r: any = await f.submit(3, { ...base, shot: PNG, consent: true }); t = 5000; expect(await f.moderate(r.id, { status: 'triaged' }, 'destek1')).toEqual({ ok: true, status: 'triaged' }); t = 9000; await f.moderate(r.id, { status: 'resolved', reply: 'Sürüm 3.0.1 ile düzeltildi.' }, 'destek1');
    expect(await f.moderate(r.id, { status: 'bogus' }, 'x')).toEqual({ error: 'invalid' }); expect(await f.moderate('YOK', { status: 'triaged' }, 'x')).toEqual({ error: 'unknown' });
    const g: any = await f.get(r.id); expect(g.hist.map((h: any) => `${h.status}:${h.by}`)).toEqual(['new:user', 'triaged:destek1', 'resolved:destek1']); expect(g.shot).toMatch(/^data:image\/png/); expect((await f.list('resolved')).length).toBe(1); expect((await f.list('new')).length).toBe(0); expect(((await f.list()) as any[])[0].shot).toBeUndefined();
  });
  it('HTTP: oturum şart; gönderim → kendi listesi; yönetici uçları yalnız social.moderate (support) ile; 28 KB üstü ekran görüntülü gönderim kabul (50kb genel sınır dışı)', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    expect((await j('POST', '/api/feedback', base)).status).toBe(401); const a: any = await (await j('POST', '/api/register', { username: 'fbu1', password: 'secret1' })).json(); const b: any = await (await j('POST', '/api/register', { username: 'fbu2', password: 'secret1' })).json(); const ha = { authorization: `Bearer ${a.token}` }, hb = { authorization: `Bearer ${b.token}` };
    const shot = 'data:image/png;base64,' + Buffer.from('z'.repeat(90_000)).toString('base64'); const r = await j('POST', '/api/feedback', { ...base, shot, consent: true }, ha); expect(r.status).toBe(200); const id = ((await r.json()) as any).id;
    expect(((await (await j('GET', '/api/feedback/mine', undefined, ha)).json()) as any[]).length).toBe(1); expect(((await (await j('GET', '/api/feedback/mine', undefined, hb)).json()) as any[]).length).toBe(0); expect((await j('DELETE', `/api/feedback/${id}`, undefined, hb)).status).toBe(404);
    const L = { 'x-admin-token': 'adm' }; expect((await j('GET', '/admin/feedback')).status).toBe(401); expect(((await (await j('GET', '/admin/feedback', undefined, L)).json()) as any[]).length).toBe(1); expect((await j('PUT', `/admin/feedback/${id}`, { status: 'triaged', reply: 'İnceleniyor' }, L)).status).toBe(200);
    expect(((await (await j('GET', '/api/feedback/mine', undefined, ha)).json()) as any[])[0]).toMatchObject({ status: 'triaged', reply: 'İnceleniyor' }); expect(permFor('PUT', '/admin/feedback/x')).toBe('social.moderate'); expect(can(['support'], 'social.moderate')).toBe(true); expect(can(['finance'], 'social.moderate')).toBe(false);
    expect((await j('DELETE', `/api/feedback/${id}`, undefined, ha)).status).toBe(200); server.close();
  });
});
