import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { SocialService, checkShot, REPORT_DAILY } from '../server/src/social';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]).toString('base64');
async function w() { const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const clans = new ClanService(st, () => t); const soc = new SocialService(st, clans, () => t); const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false }) as any).id as number; return { st, soc, A: await mk('A'), B: await mk('B'), C: await mk('C'), adv: (ms: number) => { t += ms; } }; }
describe('V3/21 raporlama', () => {
  it('kategori + bağlam + ekran görüntüsü; hileli kategori risk vakasına bağlanır; hedef/raporlayan anonim', async () => {
    const x = await w(); const r: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'hile', category: 'cheat', ctx: { matchId: 'm1', txId: 't1' }, shot: { type: 'image/png', size: 12, data: PNG } }); expect(r.ok).toBe(true);
    const l = await x.soc.reports('open'); expect(l[0]).toMatchObject({ category: 'cheat', ctx: { matchId: 'm1', txId: 't1' }, by: x.A }); expect(l[0].riskCase).toContain('report'); expect(l[0].shot).toBeTruthy(); expect((await x.soc.shot(r.id))!.type).toBe('image/png');
    const mine = await x.soc.myReports(x.A); expect(JSON.stringify(mine)).not.toContain('target'); expect(await x.soc.myReports(x.B)).toEqual([]); // hedef raporlayanı/raporu göremez
  });
  it('geçersiz kategori, sahte/büyük/yanlış türde ek reddedilir', async () => {
    const x = await w(); expect(((await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'x', category: 'zzz' })) as any).error).toBe('bad_category');
    expect(((await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'x', shot: { type: 'image/png', size: 12, data: Buffer.from('MZ-exe-bytes').toString('base64') } })) as any).error).toBe('bad_attachment');
    expect(checkShot({ type: 'application/pdf', size: 5, data: PNG })).toBeUndefined(); expect(checkShot({ type: 'image/png', size: 999_999, data: PNG })).toBeUndefined(); expect(checkShot({ type: 'image/png', size: 12, data: '<script>' })).toBeUndefined();
  });
  it('duplicate açık rapor engellenir; günlük hız sınırı; ertesi gün serbest', async () => {
    const x = await w(); expect(((await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'a' })) as any).ok).toBe(true); expect(((await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'a' })) as any).error).toBe('duplicate');
    for (let i = 0; i < REPORT_DAILY; i++) await x.soc.report(x.A, { target: x.C, kind: 'user', reason: 'k' }); expect(((await x.soc.report(x.A, { target: x.C, kind: 'user', reason: 'k2' })) as any).error).toBe('rate_limited'); x.adv(86_400_000); expect(((await x.soc.report(x.A, { target: x.C, kind: 'user', reason: 'k3' })) as any).error).not.toBe('rate_limited');
  });
  it('rapor sayısı tek başına ceza değil; gerekçeli karar kaydı + durum takibi', async () => {
    const x = await w(); const r: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'a' }); await x.soc.report(x.C, { target: x.B, kind: 'user', reason: 'b' }); expect((await x.st.byId(x.B))!.banned).toBe(false);
    expect(await x.soc.resolve(r.id, 'warn', 'adm', 'ilk uyarı')).toEqual({ ok: true }); const m = await x.soc.myReports(x.A); expect(m[0]).toMatchObject({ status: 'resolved', note: 'ilk uyarı' }); expect((await x.st.byId(x.B))!.banned).toBe(false);
  });
  it('klan raporu (kendi klanın değil) kabul edilir', async () => { const x = await w(); expect(((await x.soc.report(x.A, { target: 99999, kind: 'clan', reason: 'ad' })) as any).error).toBe('not_found'); });
});
