import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const DAY = 86_400_000;
describe('V4.3.113 moderatör başvurusu yenileme', () => {
  it('sunucu: kural/yaş onayı, günlük süre listesi, isteğe bağlı alanlar, çift başvuru, ret gerekçesi isteğe bağlı + bildirim, alım kapalıyken başvuru yok, özel kayıt', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
    const ADM = { 'x-admin-token': 'bt' };
    try {
      const reg = async (u: string, lv: number, ageDays: number, active: number) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); const id = r.d.user?.id ?? r.d.id; const usr: any = await st.byId(id); usr.createdAt = Date.now() - ageDays * DAY; await st.kvPut(`level:${id}`, lv);
        const log = []; for (let i = 0; i < active; i++) log.push({ at: Date.now() - i * DAY - 3600_000, ev: 'api', path: '/api/x' }); await st.kvPut(`ulog:${id}`, log); return { id, h: { authorization: `Bearer ${r.d.token || r.d.tok}` } }; };
      const A = await reg('yeniA', 25, 40, 6), B = await reg('yeniB', 25, 40, 6), LOW = await reg('yeniLow', 6, 5, 3);
      const ok = { daily: '2 saat', exp: '', why: 'Topluluğa katkı vermek istiyorum.', note: '', adult: true, rules: true };
      // alım kapalı → başvuru yok; me: kapalı + koşullar sayısal
      expect((await j('POST', '/api/modapp/apply', ok, A.h)).d.error).toBe('closed');
      const m0 = (await j('GET', '/api/modapp/me', undefined, LOW.h)).d; expect(m0.pub.open).toBe(false); expect(m0.eligible).toBe(false); expect(m0.checks.find((c: any) => c.key === 'level')).toMatchObject({ cur: 6, req: 20, ok: false }); expect(m0.checks.find((c: any) => c.key === 'age')).toMatchObject({ cur: 5, req: 30 }); expect(m0.pub.rules.length).toBeGreaterThan(3);
      await j('PUT', '/admin/modapp/cfg', { open: true, quota: 5, reason: 'test' }, ADM);
      expect((await j('GET', '/api/modapp/me', undefined, A.h)).d.pub.open).toBe(true); expect((await j('GET', '/api/modapp/me', undefined, A.h)).d.acct).toMatchObject({ level: 25 });
      expect((await j('POST', '/api/modapp/apply', ok, LOW.h)).d.error).toBe('not_eligible'); // koşullar sunucuda
      expect((await j('POST', '/api/modapp/apply', { ...ok, adult: false }, A.h)).d.error).toBe('adult_required');
      expect((await j('POST', '/api/modapp/apply', { ...ok, rules: false }, A.h)).d.error).toBe('rules_required');
      expect((await j('POST', '/api/modapp/apply', { ...ok, why: '' }, A.h)).d.error).toBe('invalid:why');
      expect((await j('POST', '/api/modapp/apply', { ...ok, daily: '9 saat' }, A.h)).d.error).toBe('invalid:daily');
      expect((await j('POST', '/api/modapp/apply', { ...ok, note: 'x'.repeat(501) }, A.h)).d.error).toBe('invalid:note');
      expect((await j('POST', '/api/modapp/apply', { ...ok, why: 'y'.repeat(1001) }, A.h)).d.error).toBe('invalid:why');
      // eşzamanlı çift gönderim: yalnız biri kabul
      const [r1, r2] = await Promise.all([j('POST', '/api/modapp/apply', ok, A.h), j('POST', '/api/modapp/apply', ok, A.h)]); expect([r1.status, r2.status].sort()).toEqual([200, 400]);
      const mine = (await j('GET', '/api/modapp/me', undefined, A.h)).d; expect(mine.current.stateTr).toBe('Başvurun Alındı'); const id = mine.current.id;
      // başka kullanıcı kaydına erişemez / geri çekemez
      expect((await j('POST', '/api/modapp/cancel', { id }, B.h)).status).toBe(400); expect([401, 403]).toContain((await j('GET', '/admin/modapp/detail/' + id, undefined, B.h)).status);
      // ret: gerekçe isteğe bağlı; oyuncuya bildirim
      const rj = await j('POST', `/admin/modapp/reject/${id}`, { reason: '' }, ADM); expect(rj.status).toBe(200); expect(rj.d.app.stateTr).toBe('Reddedildi');
      const inbox = JSON.stringify((await j('GET', '/api/push/inbox', undefined, A.h)).d); expect(inbox).toMatch(/Moderatörlük başvurun sonuçlandı/);
      const ours = (await j('GET', '/api/modapp/me', undefined, A.h)).d; expect(ours.last.stateTr).toBe('Reddedildi'); expect(ours.reapplyAt).toBeGreaterThan(Date.now());
      // alım kapanınca (alım kapalıyken) başvuru yok
      await j('PUT', '/admin/modapp/cfg', { open: false, reason: 'test' }, ADM); expect((await j('POST', '/api/modapp/apply', ok, B.h)).d.error).toBe('closed');
    } finally { server.close(); }
  });
  it('arayüz: iki sütun, başlık metni, ilerleme, kilit paneli, sabit gönder butonu, kurallar, durum etiketleri', () => {
    const m = readFileSync('web-app/src/screens/modApply.tsx', 'utf8');
    for (const x of ['Moderatör Ekibimize Katıl', 'Oyun topluluğumuza katkı sağla, performansına göre ödül kazan.', 'Ödül, performansa ve yönetim onayına bağlıdır.', 'Alım Açık', 'Alım Kapalı', 'Moderatör alımları şu anda kapalı.', 'koşul tamamlandı', 'Henüz başvuruya uygun değilsin.', 'başvuru formun açılacak', 'Başvuruya Uygun', 'Günlük ayırabileceğin süre', 'Neden moderatör olmak istiyorsun?', 'Eklemek istediğin not', '18 yaş ve üzerindeyim.', 'Moderatörlük kurallarını okudum ve kabul ediyorum.', 'Başvuruyu Gönder', 'Kuralları oku', 'Ret gerekçesi'] ) expect(m).toContain(x);
    expect(m).toContain('mp-grid'); expect(m).toContain('mp-ff'); expect(m).toContain("/api/me/level"); expect(m).not.toMatch(/phone|telefon numar|adres|kimlik/i);
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css).toContain('.content>.mp-wrap.span2{grid-column:1/-1'); expect(css).toContain('grid-template-columns:minmax(0,.45fr) minmax(0,.55fr)'); expect(css).toContain('@media (max-width:720px){.mp-grid{grid-template-columns:minmax(0,1fr)}'); const tsx = readFileSync('web-app/src/screens/modApply.tsx', 'utf8'); expect(tsx).toContain('mp-wrap span2'); expect(tsx).not.toContain('Formda onaylanır'); expect(css).toContain('env(safe-area-inset-bottom)');
    expect(readFileSync('web-app/src/App.tsx', 'utf8')).toContain('/api/me/level');
  });
});
