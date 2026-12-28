import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { creditVerified, adminTrustPatch } from '../server/src/trust';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire } from '../server/src/aiHire';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id);
  const users: number[] = []; for (let i = 0; i < 3; i++) { const u: any = await st.createUser({ username: `k${i}`, passHash: 'x', guest: false }); users.push(u.id); }
  const c: any = await svc.createClan(users[0], 'k0', { name: 'Kasa Klan', tag: 'KSK' }); { const x = await st.kvGet(`clan:${c.id}`); x.centerLevel = 15; await st.kvPut(`clan:${c.id}`, x); }
  return { st, svc, hire, users, c };
}
describe('V4.3.33 Kadro Kontrol Merkezi + klan alımı ödeme onayı', () => {
  it('arayüz yapısı: başlık, kapatma, 3 istatistik, oyuncuya özel işlem penceresi, otomatik kadro', () => {
    const m = rd('web-app/src/screens/lineupFix.tsx');
    for (const k of ['Kadro Kontrol Merkezi', 'kk-x', 'kk-stats', 'Tedavi Et', 'Cezayı Çöz', 'Reklamla iyileştir', 'Temel Tedavi', 'Profesyonel Sağlık', 'Sağlık Merkezine Git', 'Disiplin Merkezi', 'Reklamla ceza çöz', 'Otomatik En İyi Kadroyu Kur', 'fixErr', 'seen.current']) expect(m).toContain(k);
    expect(m).not.toMatch(/String\(r\.err\)/); expect(m).not.toMatch(/window\.confirm|[^a-zA-Z.]confirm\(/);
    const c = rd('web-app/src/styles.css'); for (const k of ['.kk-ov{', '.kk-list{', 'env(safe-area-inset-bottom)', '.kk-f{']) expect(c).toContain(k);
  });
  it('TD yıldızları kartın altında', () => { const m = rd('web-app/src/ui/CoachPanel.tsx'); expect(m.indexOf('tdn-imgcol')).toBeLessThan(m.indexOf('tdn-stars')); expect(m.indexOf('tdn-stars')).toBeLessThan(m.indexOf('tdn-sep')); });
  it('istemci: kasa yetmezse oyuncuya onay sunulur ve payPersonal gönderilir', () => { const m = rd('web-app/src/screens/clanAiHire.tsx'); expect(m).toContain('Kendi bakiyemden öde'); expect(m).toContain('payPersonal'); });
  it('sunucu: kasa yeterse kasadan; yetmezse YALNIZ onaylı istekte işlemi başlatanın bakiyesinden; onaysızda hiçbir şey düşmez', async () => {
    const w = await world(); const cid = w.c.id ?? w.c.clan?.id; const [leader] = w.users;
    const cl = await w.st.kvGet(`clan:${cid}`); cl.balance = 100; await w.st.kvPut(`clan:${cid}`, cl);
    const t = (await w.hire.catalog()).find((x) => x.tier === 'mid')!;
    const wal = await w.svc.wallet(leader); wal.balance = 5000; await w.svc.putWallet(leader, wal);
    const r0: any = await w.hire.hire(leader, t.n, true); expect(r0.error).toBe('insufficient_treasury'); expect((await w.svc.wallet(leader)).balance).toBe(5000); expect((await w.st.kvGet(`clan:${cid}`)).balance).toBe(100);
    const r1: any = await w.hire.hire(leader, t.n, true, true); expect(r1.ok).toBe(true); expect((await w.svc.wallet(leader)).balance).toBe(4000); expect((await w.st.kvGet(`clan:${cid}`)).balance).toBe(100);
    const t2 = (await w.hire.catalog()).find((x) => x.tier === 'strong')!; const wb = await w.svc.wallet(leader); wb.balance = 10; await w.svc.putWallet(leader, wb);
    expect(await w.hire.hire(leader, t2.n, true, true)).toMatchObject({ error: 'insufficient_funds' });
  });
  it('V4.3.43: online cüzdan boşken senkronlanmış oyun parasından kişisel ödeme; tutar profilden düşer, fromBank döner, aynı bakiye iki kez harcanamaz', async () => {
    const w = await world(); const cid = w.c.id ?? w.c.clan?.id; const [leader] = w.users;
    const cl = await w.st.kvGet(`clan:${cid}`); cl.balance = 0; await w.st.kvPut(`clan:${cid}`, cl);
    const t = (await w.hire.catalog()).find((x) => x.tier === 'mid')!; await w.st.kvPut(`prof:${leader}`, { money: 6_680_000 }); await creditVerified(w.st, leader, 6_680_000, 'lc-1'); const wal = await w.svc.wallet(leader); wal.balance = 0; await w.svc.putWallet(leader, wal);
    expect(await w.hire.hire(leader, t.n, true, true)).toMatchObject({ ok: true, fromBank: 1000 }); expect((await w.st.kvGet(`prof:${leader}`)).money).toBe(6_679_000);
    await w.st.kvPut(`prof:${leader}`, { money: 100 }); await adminTrustPatch(w.st, leader, { set: { money: 100 } }); const t2 = (await w.hire.catalog()).find((x) => x.tier === 'strong')!; expect(await w.hire.hire(leader, t2.n, true, true)).toMatchObject({ error: 'insufficient_funds' }); expect((await w.st.kvGet(`prof:${leader}`)).money).toBe(100);
  });
});
