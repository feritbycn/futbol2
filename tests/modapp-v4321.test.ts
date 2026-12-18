import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { ModApply, MOD_DEFAULTS } from '../server/src/modApply';
const DAY = 86_400_000;
describe('V4.3.21 moderatör başvurusu + haftalık ödül', () => {
  it('başvuru koşulları, durumlar, tek başvuru, kabul → MODERATÖR rolü + tek bildirim, haftalık değerlendirme, onay, ödülü al, tek ödül', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
    const ADM = { 'x-admin-token': 'bt' };
    try {
      const reg = async (u: string, lv: number, ageDays: number, active: number) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); const id = r.d.user?.id ?? r.d.id; const usr: any = await st.byId(id); usr.createdAt = Date.now() - ageDays * DAY; await st.kvPut(`level:${id}`, lv);
        const log = []; for (let i = 0; i < active; i++) log.push({ at: Date.now() - i * DAY - 3600_000, ev: 'api', path: '/api/x' }); await st.kvPut(`ulog:${id}`, log); return { id, h: { authorization: `Bearer ${r.d.token || r.d.tok}` } }; };
      const A = await reg('modAday', 25, 40, 6), LOW = await reg('modLow', 5, 40, 6), NEW = await reg('modNew', 25, 3, 6), IDLE = await reg('modIdle', 25, 40, 1);
      expect((await j('GET', '/api/modapp/me')).status).toBe(401); expect((await j('GET', '/admin/modapp')).status).toBe(401);
      const form = { daily: '2 saat', exp: 'Yok', why: 'Topluluğa yardımcı olmak istiyorum, kuralları iyi biliyorum.', handling: 'Önce uyarır, kanıtı toplar, kararı yönetime iletirim.', note: '', adult: true, rules: true };
      expect((await j('POST', '/api/modapp/apply', form, A.h)).d.error).toBe('closed'); // alım kapalı
      const me0 = await j('GET', '/api/modapp/me', undefined, A.h); expect(me0.d.pub.open).toBe(false); expect(me0.d.pub.maxReward).toBe(150000);
      expect((await j('PUT', '/admin/modapp/cfg', { open: true, quota: 2 }, ADM)).d.error).toBe('reason_required');
      expect((await j('PUT', '/admin/modapp/cfg', { open: true, quota: 2, reason: 'test' }, ADM)).status).toBe(200);
      expect((await j('PUT', '/admin/modapp/cfg', { rewards: [{ min: 0, max: 60, gold: 0 }], reason: 'test' }, ADM)).status).toBe(400); // tablo 0–100'ü kapsamalı
      const pub = await j('GET', '/api/modapp/me', undefined, A.h); expect(pub.d.pub.open).toBe(true); expect(pub.d.checks.every((c: any) => c.ok)).toBe(true);
      for (const x of [LOW, NEW, IDLE]) expect((await j('POST', '/api/modapp/apply', form, x.h)).d.error).toBe('not_eligible');
      expect((await j('POST', '/api/modapp/apply', { ...form, adult: false }, A.h)).d.error).toBe('adult_required');
      expect((await j('POST', '/api/modapp/apply', { ...form, why: 'kısa' }, A.h)).d.error).toBe('invalid:why');
      expect((await j('POST', '/api/modapp/apply', { ...form, note: 'x'.repeat(501) }, A.h)).d.error).toBe('invalid:note');
      const ap = await j('POST', '/api/modapp/apply', form, A.h); expect(ap.status).toBe(200); expect(ap.d.app.stateTr).toBe('Başvurun Alındı');
      expect((await j('POST', '/api/modapp/apply', form, A.h)).d.error).toBe('already_applied'); // aynı anda ikinci başvuru yok
      const id = ap.d.app.id; const det = await j('GET', `/admin/modapp/detail/${id}`, undefined, ADM); expect(det.d.level).toBe(25); expect(det.d.penalties.last30).toBe(0);
      expect((await j('POST', `/admin/modapp/review/${id}`, {}, ADM)).d.app.stateTr).toBe('İnceleniyor');
      expect((await j('POST', `/admin/modapp/info/${id}`, { text: 'Günlük aktif saatini netleştirir misin?' }, ADM)).d.app.stateTr).toBe('Ek bilgi bekleniyor');
      expect((await j('POST', '/api/modapp/reply', { id, text: 'Akşamları 3 saat' }, A.h)).status).toBe(200); expect((await j('GET', '/api/modapp/me', undefined, A.h)).d.current.stateTr).toBe('İnceleniyor');
      expect((await j('POST', `/admin/modapp/note/${id}`, { text: 'Düzenli görünüyor' }, ADM)).status).toBe(200);
      // kabul: yetkili ve gerekçeli
      expect((await j('POST', `/admin/modapp/accept/${id}`, {}, ADM)).d.error).toBe('reason_required');
      const acc = await j('POST', `/admin/modapp/accept/${id}`, { reason: 'uygun' }, ADM); expect(acc.status).toBe(200); expect(acc.d.app.state).toBe('accepted');
      const meA = await j('GET', '/api/modapp/me', undefined, A.h); expect(meA.d.isMod).toBe(true); expect(meA.d.role).toBe('mod');
      const inbox = (await j('GET', '/api/push/inbox', undefined, A.h)).d as any[]; const acks = inbox.filter((x) => x.tpl === 'modAccepted'); expect(acks.length).toBe(1); expect(acks[0].requiresAck).toBe(true); expect(acks[0].go).toBe(''); expect(inbox.some((x) => x.tpl === 'roleChange')).toBe(false); // tek bildirim, yönlendirme yok
      expect((await j('POST', `/admin/modapp/accept/${id}`, { reason: 'x yy' }, ADM)).status).toBe(400); // ikinci kabul yok
      expect((await j('GET', '/admin/modapp', undefined, ADM)).d.cfg.quota).toBe(1); // kota düştü
      expect((await j('POST', '/api/modapp/apply', form, A.h)).d.error).toBe('already_staff');
      // moderatör yalnız MOD yetkisi: yönetim rotalarına giremez
      expect((await j('GET', '/admin/modapp', undefined, A.h)).status).toBeGreaterThanOrEqual(401);
      // haftalık performans
      const wk = S.weekKey(Date.now()) - 1; const ev = await j('POST', `/admin/modapp/perf/${wk}/evaluate`, {}, ADM); expect(ev.d.items.length).toBe(1); const rec = ev.d.items[0]; expect(rec.uid).toBe(A.id); expect(rec.score).toBeGreaterThanOrEqual(0); expect(rec.score).toBeLessThanOrEqual(100);
      expect(rec.auto.support).toBe(1); // şikâyeti az hafta cezalandırılmaz
      const ed = await j('PUT', `/admin/modapp/perf/${wk}/${A.id}`, { over: { support: 30, review: 25, accuracy: 25, duty: 10, rules: 10 }, reason: 'değerlendirme' }, ADM); expect(ed.d.rec.score).toBe(100); expect(ed.d.rec.gold).toBe(150000);
      expect((await j('PUT', `/admin/modapp/perf/${wk}/${A.id}`, { over: { support: 31 }, reason: 'test' }, ADM)).status).toBe(400);
      expect((await j('GET', '/api/rankings/rewards', undefined, A.h)).d.items.length).toBe(0); // onaydan önce ödül yok (otomatik yatmaz)
      expect((await j('POST', `/admin/modapp/perf/${wk}/${A.id}/approve`, {}, ADM)).d.error).toBe('reason_required');
      const ok = await j('POST', `/admin/modapp/perf/${wk}/${A.id}/approve`, { reason: 'onay' }, ADM); expect(ok.status).toBe(200); expect(ok.d.granted).toBe(true);
      expect((await j('POST', `/admin/modapp/perf/${wk}/${A.id}/approve`, { reason: 'tekrar' }, ADM)).d.error).toBe('already_decided'); // hafta başına tek ödül
      const rw = (await j('GET', '/api/rankings/rewards', undefined, A.h)).d.items; expect(rw.length).toBe(1); expect(rw[0].kind).toBe('mod'); expect(rw[0].state).toBe('granted'); expect(rw[0].gold).toBe(150000);
      const inb2 = (await j('GET', '/api/push/inbox', undefined, A.h)).d as any[]; expect(inb2.filter((x) => x.tpl === 'modReward').length).toBe(1); expect(inb2.find((x) => x.tpl === 'modReward').body).toContain('150.000 Altın ödül kazandın');
      const cl = await j('POST', `/api/rankings/rewards/claim/${encodeURIComponent(rw[0].id)}`, {}, A.h); expect(cl.status).toBe(200); expect((await j('POST', `/api/rankings/rewards/claim/${encodeURIComponent(rw[0].id)}`, {}, A.h)).status).toBe(409);
      const duty = await j('GET', '/api/modapp/duty', undefined, A.h); expect(duty.status).toBe(200); expect(duty.d.past.length).toBe(1); expect(duty.d.comps.length).toBe(5); expect((await j('GET', '/api/modapp/duty', undefined, LOW.h)).status).toBe(403);
      expect((await j('GET', '/admin/modapp/rewards', undefined, ADM)).d.items.length).toBe(1);
      // yetki kaldırma
      expect((await j('POST', '/admin/modapp/remove-mod', { uid: A.id, reason: 'test kaldırma' }, ADM)).status).toBe(200); expect((await j('GET', '/api/modapp/me', undefined, A.h)).d.isMod).toBe(false);
    } finally { server.close(); }
  }, 60_000);
  it('ret / iptal / yeniden başvuru bekleme; puan formülü; ödül tablosu', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
    const ADM = { 'x-admin-token': 'bt' };
    try {
      const r = await j('POST', '/api/register', { username: 'redci', password: 'secret12' }); const id = r.d.user?.id ?? r.d.id; const usr: any = await st.byId(id); usr.createdAt = Date.now() - 50 * DAY; await st.kvPut(`level:${id}`, 30); await st.kvPut(`ulog:${id}`, [0, 1, 2, 3, 4, 5].map((i) => ({ at: Date.now() - i * DAY - 3600_000, ev: 'api' }))); const h = { authorization: `Bearer ${r.d.token || r.d.tok}` };
      await j('PUT', '/admin/modapp/cfg', { open: true, quota: 3, reason: 'test' }, ADM);
      const form = { daily: '1 saat', exp: '', why: 'Oyunu seviyorum ve topluluğa katkı vermek istiyorum.', handling: 'Kuralları hatırlatır, ihlalde kanıtla yönetime bildiririm.', adult: true, rules: true };
      const a1 = await j('POST', '/api/modapp/apply', form, h); expect((await j('POST', '/api/modapp/cancel', { id: a1.d.app.id }, h)).status).toBe(200); expect((await j('GET', '/api/modapp/me', undefined, h)).d.history[0].stateTr).toBe('Geri Çekildi');
      const a2 = await j('POST', '/api/modapp/apply', form, h); expect(a2.status).toBe(200); const rj = await j('POST', `/admin/modapp/reject/${a2.d.app.id}`, { reason: 'Aktiflik yetersiz' }, ADM); expect(rj.d.app.stateTr).toBe('Reddedildi');
      expect((await j('POST', '/api/modapp/apply', form, h)).d.error).toBe('reapply_wait'); const me = await j('GET', '/api/modapp/me', undefined, h); expect(me.d.last.reason).toBe('Aktiflik yetersiz'); expect(me.d.reapplyAt).toBeGreaterThan(Date.now());
      // ceza geçmişi koşulu
      const r2 = await j('POST', '/api/register', { username: 'cezali', password: 'secret12' }); const id2 = r2.d.user?.id ?? r2.d.id; const u2: any = await st.byId(id2); u2.createdAt = Date.now() - 50 * DAY; await st.kvPut(`level:${id2}`, 30); await st.kvPut(`ulog:${id2}`, [0, 1, 2, 3, 4, 5].map((i) => ({ at: Date.now() - i * DAY - 3600_000 }))); await st.kvPut('sanc:s1', { id: 's1', caseId: 'c1', no: '1', uid: id2, type: 'warn', startAt: Date.now() - 5 * DAY, until: null, status: 'expired', category: 'abuse' });
      const h2 = { authorization: `Bearer ${r2.d.token || r2.d.tok}` }; expect((await j('POST', '/api/modapp/apply', form, h2)).d.error).toBe('not_eligible'); expect((await j('GET', '/api/modapp/me', undefined, h2)).d.checks.find((c: any) => c.key === 'penalty').ok).toBe(false);
    } finally { server.close(); }
    // saf formül
    const m = new ModApply(new MemoryStore(), {} as any, {} as any); const c = { ...MOD_DEFAULTS };
    expect(m.goldFor(c, 49)).toBe(0); expect(m.goldFor(c, 50)).toBe(25000); expect(m.goldFor(c, 69)).toBe(25000); expect(m.goldFor(c, 70)).toBe(50000); expect(m.goldFor(c, 84)).toBe(50000); expect(m.goldFor(c, 85)).toBe(100000); expect(m.goldFor(c, 94)).toBe(100000); expect(m.goldFor(c, 95)).toBe(150000); expect(m.goldFor(c, 100)).toBe(150000);
    const quiet = await m.autoComps({ reviewed: 0, reportsAvailable: 0, mismatches: 0, opened: 0, casesApproved: 0, casesRejected: 0, appealsWon: 0, activeDays: 4, sanctions: 0 }, c); expect(quiet).toEqual({ support: 1, review: 1, accuracy: 1, duty: 1, rules: 1 });
    const bad = await m.autoComps({ reviewed: 4, reportsAvailable: 10, mismatches: 2, opened: 4, casesApproved: 1, casesRejected: 3, appealsWon: 1, activeDays: 1, sanctions: 1 }, c); expect(bad.review).toBe(0.5); expect(bad.accuracy).toBe(0); expect(bad.rules).toBe(0.5); expect(bad.duty).toBe(0.25);
  }, 60_000);
});
import { readFileSync } from 'node:fs';
describe('V4.3.21 arayüz kayıtları', () => {
  it('yönetim görünümü klasik panelde ve konsolda kayıtlı; ham textarea yok; istemci ekranı/duyuru/ödül penceresi bağlı', () => {
    const idx = readFileSync('admin-panel/index.html', 'utf8'), con = readFileSync('admin-panel/console.html', 'utf8');
    expect(idx).toContain('async modapp(el)'); expect(idx).toContain("['modapp','social.moderate']"); expect(idx).not.toContain('<textarea'); expect(con).toContain("modapp:['🛡️','Moderatör Başvuruları'"); expect(con).toContain("'c:modapp'");
    for (const p of ['/admin/modapp/list', '/admin/modapp/cfg', '/admin/modapp/perf/', '/admin/modapp/rewards', '/admin/modapp/remove-mod', '/approve', 'Kabul Et', 'Ek Bilgi İste', 'Yetkiyi Kaldır']) expect(idx).toContain(p);
    const app = readFileSync('web-app/src/App.tsx', 'utf8'), more = readFileSync('web-app/src/screens/more.tsx', 'utf8'), club = readFileSync('web-app/src/screens/club.tsx', 'utf8'), wr = readFileSync('web-app/src/ui/WeeklyReward.tsx', 'utf8'), ah = readFileSync('web-app/src/ui/AlertHost.tsx', 'utf8');
    expect(app).toContain('modApply: ModApplyScreen'); expect(more).toContain("'Moderatör Başvurusu'"); expect(club).toContain('<ModAnnounce />'); expect(wr).toContain("it.kind === 'mod'"); expect(ah).toContain("cur.logo === 'mod'");
    const ui = readFileSync('web-app/src/ui/ModApplyUi.tsx', 'utf8') + readFileSync('web-app/src/screens/modApply.tsx', 'utf8'); expect(ui).toContain('Altına kadar ödül kazanabilirsin'); expect(ui).toContain('mod-logo-512.png');
    expect(readFileSync('server/src/push.ts', 'utf8')).toContain('Tebrikler! Moderatörlük başvurun kabul edildi. Futbol İmparatorluğu yönetim ekibine hoş geldin!');
  });
});
