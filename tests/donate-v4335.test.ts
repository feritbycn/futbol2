import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { PlayerOps } from '../server/src/adminOps';
import { creditVerified } from '../server/src/trust';
import { isLegitSrc } from '../server/src/donSrc';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t);
  const users: number[] = []; for (let i = 0; i < 2; i++) { const u: any = await st.createUser({ username: `d${i}`, passHash: 'x', guest: false }); users.push(u.id); }
  const c: any = await svc.createClan(users[0], 'd0', { name: 'Bağış Klan', tag: 'BGS' }); return { st, svc, users, cid: c.id as number };
}
describe('V4.3.35 bağış: meşru gelir havuzu', () => {
  it('kategori beyaz listesi: meşru gelir evet; yönetici/test/başlangıç/belirsiz hayır', () => {
    for (const k of ['match', 'tickets', 'sponsor', 'sales', 'transfer', 'prizes', 'league', 'cups', 'task', 'broadcast']) expect(isLegitSrc(k)).toBe(true);
    for (const k of ['admin', 'gift', 'starter', 'test', 'other', 'system', 'balance', 'feedback', 'directive']) expect(isLegitSrc(k)).toBe(false);
  });
  it('sunucu: havuz boşken bağış reddedilir; meşru gelir eşitlenince bağış kasaya girer, havuz düşer, limitler ve mükerrer anahtar korunur', async () => {
    const w = await world(); const [u] = w.users; const ops = new PlayerOps(w.st, () => T0);
    expect(await w.svc.donate(u, 1000, 'key-aaaa-1111')).toMatchObject({ error: 'insufficient_earned' });
    await ops.sync(u, undefined, { money: 50_000, earn: { match: 3000, admin: 999_999 } } as any); await creditVerified(w.st, u, 50_000, 'don-t1'); expect((await w.svc.donBank(u)).avail).toBe(0); /* eşitleme kazancı doğrulanmadı → havuza girmez */ await w.st.kvPut(`donbank:${u}`, { legit: 3000, used: 0 }); /* V4.3.130: eşitleme tek başına harcanabilir bakiye sağlamaz; doğrulanmış kredi gerekir */
    expect((await w.svc.donBank(u)).avail).toBe(3000); // admin kaynağı havuza girmez
    const r: any = await w.svc.donate(u, 1000, 'key-aaaa-2222'); expect(r.ok).toBe(true); expect(r.fromBank).toBe(1000);
    expect((await w.st.kvGet(`clan:${w.cid}`)).balance).toBeGreaterThanOrEqual(1000);
    const again: any = await w.svc.donate(u, 1000, 'key-aaaa-2222'); expect(again.replay).toBe(true); expect((await w.svc.donBank(u)).avail).toBe(2000); // aynı anahtar ikinci kez düşmez
    expect(await w.svc.donate(u, 99, 'key-aaaa-3333')).toMatchObject({ error: 'invalid_amount' }); expect(await w.svc.donate(u, 1001, 'key-aaaa-4444')).toMatchObject({ error: 'donate_max' });
  });
  it('havuz son eşitlenen bakiyeyle sınırlıdır; günlük limit 3.000', async () => {
    const w = await world(); const [u] = w.users; const ops = new PlayerOps(w.st, () => T0);
    await ops.sync(u, undefined, { money: 500, earn: { match: 9000 } } as any); await creditVerified(w.st, u, 500, 'don-t2a'); await w.st.kvPut(`donbank:${u}`, { legit: 9000, used: 0 }); expect((await w.svc.donBank(u)).avail).toBe(500);
    await ops.sync(u, undefined, { money: 100_000, earn: { tickets: 9000 } } as any); await creditVerified(w.st, u, 99_500, 'don-t2b'); await w.st.kvPut(`donbank:${u}`, { legit: 18_000, used: 0 }); let ok = 0; for (let i = 0; i < 5; i++) { const r: any = await w.svc.donate(u, 1000, `key-lim-${i}-abcd`); if (r.ok) ok++; else expect(r.error).toBe('donate_daily_limit'); } expect(ok).toBe(3);
  });
  it('arayüz: üç sekme, bağış kutuları, hareket filtreleri, Altın birimi, $ yok', () => {
    const m = rd('web-app/src/screens/clanv2.tsx'); for (const k of ["'Görevler'", "'Bağış Yap'", "'Kasa Hareketleri'", 'Bağışlanabilir bakiyen', 'Bugün bağışlanan', 'Kalan hak', "['donation', 'Bağışlar']", "['task', 'Görev Gelirleri']", "['expense', 'Harcamalar']", 'actorName', 'setBusy(true)']) expect(m).toContain(k);
    expect(rd('web-app/src/screens/coachHub.tsx')).not.toContain('~${TE.saleQuote'); expect(rd('web-app/src/screens/coachHub.tsx')).toMatch(/~\{TE\.saleQuote\(s, st\.cur\)\.net\.toLocaleString\(\)\} Altın/);
  });
  it('oyuncuya görünen metinlerde $ ve ₺ para işareti yok (sabit etiketler)', () => {
    const dirs = ['web-app/src/screens', 'web-app/src/ui']; const bad: string[] = [];
    for (const d of dirs) for (const f of readdirSync(new URL('../' + d, import.meta.url))) { if (!/\.tsx$/.test(f)) continue; rd(`${d}/${f}`).split('\n').forEach((l, i) => { if (/\(\$\)|\(~\$\{|₺/.test(l)) bad.push(`${d}/${f}:${i + 1}`); }); }
    expect(bad).toEqual([]);
  });
});
describe('V4.3.36 klan sıralaması', () => {
  it('üye sayısı gösterilmez; sunucu önbelleği eşzamanlı istekleri tekilleştirir ve ısıtılır', () => {
    expect(rd('web-app/src/screens/globalRank.tsx')).not.toMatch(/members\)\}|r\.members/);
    expect(rd('server/src/globalRank.ts')).toContain('inflight'); expect(rd('server/src/app.ts')).toContain("grank.board(0, { scope, cat: 'sport', size: 1 })");
  });
});
