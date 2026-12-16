import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { screen } from '../server/src/chatSafety';

describe('47 sohbet güvenliği', () => {
  it('gerçek para teklifi, dolandırıcılık bağlantısı, uzun/boş mesaj reddedilir; izinli HTTPS ve normal metin geçer', () => {
    expect(screen('Hesabımı satıyorum, iban at').ok).toBe(false); expect((screen('papara ile al') as any).error).toBe('money_offer'); expect((screen('bak http://evil.xyz/a') as any).error).toBe('external_link'); expect((screen('free-coins.click') as any).error).toBe('external_link');
    expect(screen('kanal https://t.me/futbol').ok).toBe(true); expect(screen('Güzel maçtı, tebrikler!').ok).toBe(true); expect((screen('a'.repeat(301)) as any).error).toBe('too_long'); expect((screen('   ') as any).error).toBe('empty'); expect((screen('<img onerror=x>') as any).text).toBe('<img onerror=x>');
  });
  it('global kanal: oturum şart, sıralı benzersiz ID, ?after ile eksikleri getirir, hız sınırı, engellenenler filtrelenir', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; };
    const reg = async (u: string) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); return { authorization: `Bearer ${r.d.token || r.d.tok}` }; }; const a = await reg('sohbetA'), b = await reg('sohbetB'); for (const id of [1, 2]) await st.kvPut(`level:${id}`, 10);
    expect((await j('GET', '/api/chat/global')).status).toBe(401); const m1 = await j('POST', '/api/chat/global', { body: 'merhaba' }, a); expect(m1.status).toBe(200); expect((await j('POST', '/api/chat/global', { body: 'tekrar' }, a)).d.error).toBe('cooldown');
    expect((await j('POST', '/api/chat/global', { body: 'iban ver' }, b)).status).toBeGreaterThanOrEqual(400); const m2 = await j('POST', '/api/chat/global', { body: 'selam' }, b); expect(m2.d.id).toBe(m1.d.id + 1);
    const all = await j('GET', '/api/chat/global', undefined, b); expect(all.d.msgs.map((m: any) => m.id)).toEqual([m1.d.id, m2.d.id]); expect((await j('GET', `/api/chat/global?after=${m1.d.id}`, undefined, a)).d.msgs.map((m: any) => m.id)).toEqual([m2.d.id]); server.close();
  });
});
