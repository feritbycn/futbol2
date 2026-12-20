// V4.3.160: sekme durumları (yakında/bakımda/pasif + geri sayım) ve arkadaş ekranında Oyuncu ID.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const boot = async () => {
  let t = Date.UTC(2026, 0, 10, 12); const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', now: () => t }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const adm = { 'x-admin-token': 'adm', 'content-type': 'application/json' };
  const put = async (b: any, h: any = adm) => { const r = await fetch(base + '/admin/screen-gates', { method: 'PUT', headers: h, body: JSON.stringify(b) }); return { s: r.status, j: (await r.json()) as any }; };
  const pub = async () => (await (await fetch(base + '/api/screen-gates')).json()) as any;
  return { server, put, pub, adm, base, adv: (ms: number) => { t += ms; }, now: () => t };
};
describe('V4.3.160 sekme durumları', () => {
  it('yakında + geri sayım: herkese açık görünümde, süre dolunca otomatik açılır (sunucu saati)', async () => {
    const x = await boot(); const until = x.now() + 3_600_000;
    expect((await x.put({ screen: 'friends', state: 'soon', until, note: 'Çok yakında', reason: 'test' })).s).toBe(200);
    let p = await x.pub(); expect(p.gates.friends).toMatchObject({ state: 'soon', until, note: 'Çok yakında', label: 'Arkadaşlar ve Mesajlar' }); expect(p.now).toBe(x.now());
    x.adv(3_600_001); p = await x.pub(); expect(p.gates.friends).toBeUndefined(); x.server.close();
  });
  it('bakımda ve pasif; pasifin süresi yoktur; aktif yapınca kalkar', async () => {
    const x = await boot(); await x.put({ screen: 'market', state: 'maint', until: x.now() + 1000, reason: 'bakım' }); await x.put({ screen: 'clan', state: 'off', until: x.now() + 1000, reason: 'kapat' });
    x.adv(5000); let p = await x.pub(); expect(p.gates.market).toBeUndefined(); expect(p.gates.clan.state).toBe('off'); expect(p.gates.clan.until).toBeUndefined();
    expect((await x.put({ screen: 'clan', state: 'active', reason: 'açıldı' })).s).toBe(200); p = await x.pub(); expect(p.gates.clan).toBeUndefined(); x.server.close();
  });
  it('korumalı ekranlar kapatılamaz; geçersiz zaman/gerekçesiz/yetkisiz istek reddedilir', async () => {
    const x = await boot();
    for (const s of ['home', 'auth', 'settings', 'profile', 'splash']) expect((await x.put({ screen: s, state: 'off', reason: 'deneme' })).j.error).toBe('invalid_screen');
    expect((await x.put({ screen: 'friends', state: 'soon', until: x.now() - 5, reason: 'geçmiş' })).j.error).toBe('invalid_time');
    expect((await x.put({ screen: 'friends', state: 'soon', reason: '' })).j.error).toBe('reason_required');
    expect((await x.put({ screen: 'friends', state: 'soon', reason: 'xyz' }, { 'content-type': 'application/json' })).s).toBeGreaterThanOrEqual(401); x.server.close();
  });
  it('not HTML etiketlerinden arındırılır ve uzunluk sınırlıdır', async () => {
    const x = await boot(); await x.put({ screen: 'chat', state: 'soon', note: '<b>x</b>' + 'a'.repeat(300), reason: 'not' }); const n = (await x.pub()).gates.chat.note as string; expect(n).not.toContain('<'); expect(n.length).toBeLessThanOrEqual(120); x.server.close();
  });
  it('istemci: sekme kapısı App içinde, geri sayım ekranı, yönetim paneli görünümü; Oyuncu ID sunucudan alınır', () => {
    expect(rd('web-app/src/App.tsx')).toContain('GateScreen'); expect(rd('web-app/src/ui/GateScreen.tsx')).toContain('fmtCountdown'); expect(rd('web-app/src/game/screenGate.ts')).toContain('/api/screen-gates');
    expect(rd('admin-panel/index.html')).toContain('/admin/screen-gates'); expect(rd('admin-panel/console.html')).toContain("gates:['🚧'");
    const f = rd('web-app/src/screens/friends.tsx'); expect(f).toContain("'/api/me'"); expect(f).toContain('Kopyala');
  });
});
