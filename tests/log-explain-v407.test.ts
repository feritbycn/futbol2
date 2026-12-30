import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { explainApi, explainAdmin, explainEco, explainPlayerApi, outcomeOf, coverage, csvCell, mask, LEGACY_NOTE } from '../server/src/logExplain';
const root = new URL('../', import.meta.url); const rd = (p: string) => readFileSync(new URL(p, root), 'utf8');
const store = new MemoryStore(); let now = 1_800_000_000_000; const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm', now: () => now } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; const tx = await r.text(); try { d = JSON.parse(tx); } catch { d = tx; } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' };

describe('Aşama 15: açıklayıcı yönetim kayıtları', () => {
  it('HTTP 200 tek başına iş başarısı sayılmaz; reddedilenler anlaşılır etiketle', () => {
    expect(outcomeOf(200)).toEqual({ label: 'İstek alındı', tone: 'info' }); expect(outcomeOf(409)).toMatchObject({ label: 'Reddedildi (409)', tone: 'bad' }); expect(outcomeOf(429).tone).toBe('warn'); expect(outcomeOf(500).tone).toBe('bad'); expect(outcomeOf(undefined).label).toBe('Bilinmiyor');
    const e = explainPlayerApi({ at: 1, m: 'POST', path: '/api/me/test-access/use', status: 409 }, 14); expect(e.note).toContain('Çakışma (409)'); expect(e.note).toContain('gerçek neden kaydedilmemiş'); expect(e.action).toBe('Sonraki maça geçme (test) isteği');
  });
  it('ekonomi hareketleri: nedeni yoksa açıkça yazılır; tüm kayıtlar Altın; elmas harcaması', () => {
    const since = 2000; const a = explainEco({ k: 'money', d: -5928, from: 117566, to: 111638, at: 3000 }, since); expect(a.action).toBe('Kulüp bakiyesinden 5.928 Altın düşüldü'); expect(a.note).toBe('Harcamanın nedeni telefondan bildirilmedi'); expect(a.outcome.label).toBe('Hareket'); expect(a.detail).toBe('117.566 → 111.638');
    const old = explainEco({ k: 'money', d: -5928, from: 117566, to: 111638, at: 1000 }, since); expect(old.action).toBe('Kulüp bakiyesinden 5.928 Altın düşüldü'); expect(old.action).not.toContain('$');
    const d = explainEco({ k: 'diamond', d: -35, from: 50, to: 15, at: 1 }, since); expect(d.action).toBe('35 elmas harcandı'); expect(d.note).toBe('Ne alındığı telefondan bildirilmedi'); expect(explainEco({ k: 'gold', d: 3, from: 0, to: 3, at: 1, src: 'görev' }, since).note).toBe('Kaynak: görev');
  });
  it('eski yönetim anahtarı (aktör yok) açıkça "kaydedilmemiş" der; gerekçe varsa gösterilir; gizli bilgi sızmaz', () => {
    const l = explainAdmin({ at: 5, admin: 'legacy', method: 'POST', path: '/admin/ops/ban/7', status: 200, legacy: true }); expect(l.actor).toBe('legacy_admin'); expect(l.note).toBe(LEGACY_NOTE); expect(LEGACY_NOTE).toContain('aktör kaydedilmemiş');
    const n = explainAdmin({ at: 5, admin: 'ayse', method: 'PUT', path: '/admin/eco/cfg', status: 200, reason: 'denge' }); expect(n.actor).toBe('admin'); expect(n.note).toBe('Gerekçe: denge'); expect(n.action).toBe('Ekonomi ayarı işlemi');
    const p = explainPlayerApi({ at: 1, m: 'GET', path: '/api/me?token=SECRETVALUE&x=1', status: 200 }, 1); expect(JSON.stringify(p)).not.toContain('SECRETVALUE');
  });
  it('CSV: formül enjeksiyonu engellenir, tırnak kaçışlanır, jeton/parola/IP maskelenir', () => {
    for (const bad of ['=HYPERLINK("x")', '+1+1', '-2+3', '@SUM(A1)', '\tcmd', '\rcmd']) expect(csvCell(bad).startsWith(`"'`)).toBe(true); expect(csvCell('a"b')).toBe('"a""b"'); expect(csvCell('normal')).toBe('"normal"');
    expect(mask('Authorization: Bearer abc.def-123')).not.toContain('abc.def'); expect(mask('password=hunter2 ok')).not.toContain('hunter2'); expect(mask('IP 192.168.1.77')).toBe('IP 192.168.1.***');
  });
  it('kapsam raporu: gerçek /api yollarının büyük çoğunluğu açıklayıcı ada eşlenir; eşlenmeyenler listelenir', () => {
    const src = readdirSync(new URL('server/src/', root)).filter((f) => f.endsWith('.ts')).map((f) => rd('server/src/' + f)).join('\n'); const rs = new Set<string>(); for (const m of src.matchAll(/(?:app|router)\.(get|post|put|delete|patch)\(\s*['"`](\/api\/[^'"`]*)/g)) rs.add(`${m[1].toUpperCase()} ${m[2].replace(/:[A-Za-z]+/g, '1')}`);
    const c = coverage([...rs].map((x) => ({ method: x.split(' ')[0], path: x.split(' ')[1] }))); console.log(`LOG KAPSAMI: ${c.matched}/${c.total} eşlendi; eşlenmeyen: ${c.unmatched.join(' | ')}`); expect(c.total).toBeGreaterThan(80); expect(c.matched / c.total).toBeGreaterThan(0.9);
    expect(explainApi('GET', '/api/yok/bilinmeyen')).toMatchObject({ known: false, action: 'Bilinmeyen istek' });
  });
  it('uçtan uca: yönetim günlüğü açıklayıcı satır, sonuç, süzgeç ve CSV döndürür', async () => {
    const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; const h = { authorization: `Bearer ${u.token}` };
    await j('POST', '/api/me/scout/ad', { researchId: 'res-1', opId: 'op-aaaaaa', leftMs: 600_000 }, h); await j('POST', '/api/me/test-access/use', { key: 'k1' }, h); await store.kvPut(`elog:${u.user.id}`, [{ at: now, k: 'diamond', d: -35, from: 50, to: 15 }, { at: now + 1, k: 'money', d: -5928, from: 117566, to: 111638 }]);
    await new Promise((r) => setTimeout(r, 100)); const L = (await j('GET', `/admin/ops/logs?uid=${u.user.id}`, undefined, adm)).d; expect(L.rows.length).toBeGreaterThan(3); expect(L.rows.every((r: any) => r.ex && r.ex.eventId && r.ex.action)).toBe(true);
    const sc = L.rows.find((r: any) => r.ex.type === 'scout.ad'); expect(sc.ex.action).toContain('Gözlemci reklamıyla'); expect(sc.ex.outcome.label).toBe('İstek alındı'); expect(sc.ex.tech.method).toBe('POST');
    const rj = L.rows.find((r: any) => r.ex.type === 'test.skip'); expect(rj.ex.outcome.tone).toBe('bad'); const el = L.rows.find((r: any) => r.ex.type === 'eco.diamond_out'); expect(el.ex.action).toBe('35 elmas harcandı');
    expect((await j('GET', `/admin/ops/logs?uid=${u.user.id}&type=eco`, undefined, adm)).d.rows.every((r: any) => r.ex.type.startsWith('eco'))).toBe(true); expect((await j('GET', `/admin/ops/logs?uid=${u.user.id}&outcome=bad`, undefined, adm)).d.rows.every((r: any) => r.ex.outcome.tone === 'bad')).toBe(true);
    const csv = (await j('GET', `/admin/ops/logs.csv?uid=${u.user.id}`, undefined, adm)).d as string; expect(csv).toContain('Açıklayıcı işlem'); expect(csv).toContain('35 elmas harcandı'); expect(csv.split('\r\n')[0]).toContain('Olay ID');
    expect((await j('GET', `/admin/ops/logs.csv?uid=${u.user.id}`)).s).toBeGreaterThanOrEqual(401);
  });
  it('yönetim konsolu arayüzü: yeni sütunlar, süzgeçler, detay çekmecesi ve CSV mevcut', () => {
    const c = rd('admin-panel/console.html'); for (const k of ['Oyuncu / hedef', 'Açıklayıcı işlem', '<th>Sonuç</th>', 'Teknik bilgi', 'Tüm işlem türleri', 'Tüm sonuçlar', 'CSV dışa aktar', 'logs.csv', 'Eski yönetim oturumu — aktör kaydedilmemiş', 'Bağlantı (correlation) ID']) expect(c).toContain(k);
  });
});
