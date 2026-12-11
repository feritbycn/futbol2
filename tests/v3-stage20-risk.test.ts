import { describe, it, expect } from 'vitest';
import { CentralLedger } from '../server/src/ledger';
import { RiskEngine, levelOf } from '../server/src/risk';
import { MemoryStore } from '../server/src/store';
const mk = () => { let t = 1_700_000_000_000; const st = new MemoryStore() as any; const L = new CentralLedger(st, () => t); const R = new RiskEngine(st, L, () => t); return { st, L, R, adv: (ms: number) => { t += ms; } }; };
describe('V3/20 risk motoru', () => {
  it('seviyeler 0-24/25-49/50-74/75-100', () => { expect([0, 24, 25, 49, 50, 74, 75, 100].map(levelOf)).toEqual(['low', 'low', 'medium', 'medium', 'high', 'high', 'critical', 'critical']); });
  it('doğrulanmış büyük ödül (şampiyonlar ligi 300k) normal; ledger\'a yazılır', async () => {
    const { R, L } = mk(); const d = await R.credit({ opId: 'o1', accountId: 'u:1', source: 'prize', amount: 300_000, eventKey: 'cl:2026:1', eventVerified: true }); expect(d.action).toBe('allow'); expect(d.level).toBe('low'); expect(await L.balance('u:1', 'TL')).toBe(300_000);
  });
  it('150 TL reklama 150.000 istek reddedilir (5x aşımı)', async () => { const { R, L } = mk(); const d = await R.credit({ opId: 'o2', accountId: 'u:1', source: 'ad', amount: 150_000, eventKey: 'ssv1', eventVerified: true }); expect(d.action).toBe('reject'); expect(await L.balance('u:1', 'TL')).toBe(0); });
  it('kaynağı bilinmeyen 1 TL bile karantina; 100k bilinmeyen kritik vaka; temiz bakiye etkilenmez', async () => {
    const { R, L } = mk(); await R.credit({ opId: 'a', accountId: 'u:1', source: 'ad', amount: 150, eventKey: 'k0', eventVerified: true });
    const d1 = await R.credit({ opId: 'b', accountId: 'u:1', source: 'mystery', amount: 1 }); expect(d1.action).toBe('quarantine'); expect(await L.balance('u:1', 'TL')).toBe(150);
    const d2 = await R.credit({ opId: 'c', accountId: 'u:2', source: 'mystery', amount: 100_000 }); expect(d2.action).toBe('quarantine'); expect(d2.level).not.toBe('low'); const c = (await R.cases({ accountId: 'u:2' }))[0]; expect(c.priority).toBe('critical');
  });
  it('idempotent olay: aynı opId tek etki; aynı eventKey ikinci opId ile → engel', async () => {
    const { R, L } = mk(); await R.credit({ opId: 'x1', accountId: 'u:1', source: 'ad', amount: 150, eventKey: 'dup', eventVerified: true }); const again = await R.credit({ opId: 'x1', accountId: 'u:1', source: 'ad', amount: 150, eventKey: 'dup', eventVerified: true });
    expect(again.action).toBe('allow'); expect(await L.balance('u:1', 'TL')).toBe(150);
    const d = await R.credit({ opId: 'x2', accountId: 'u:1', source: 'ad', amount: 150, eventKey: 'dup', eventVerified: true }); expect(d.action).toBe('quarantine'); expect(d.signals.some((s) => s.rule === 'duplicate_event')).toBe(true); expect(await L.balance('u:1', 'TL')).toBe(150);
  });
  it('negatif/ondalık/taşan miktar reddedilir; istemci bakiye farkı ve test verisi karantina', async () => {
    const { R } = mk(); for (const a of [-5, 1.5, Number.MAX_SAFE_INTEGER + 2]) expect((await R.credit({ opId: 'n' + a, accountId: 'u:1', source: 'ad', amount: a })).action).toBe('reject');
    expect((await R.credit({ opId: 'cl', accountId: 'u:1', source: 'ad', amount: 100, fromClient: true, eventKey: 'q', eventVerified: true })).action).toBe('quarantine');
    expect((await R.credit({ opId: 'td', accountId: 'u:1', source: 'ad', amount: 100, testData: true })).action).toBe('quarantine');
  });
  it('1 dakikada 20 gerçek 5 dk maç şüpheli; meşru toplu gelir (legitBulk) ayrışır', async () => {
    const { R } = mk(); let last: any; for (let i = 0; i < 22; i++) last = await R.credit({ opId: 'm' + i, accountId: 'u:1', source: 'match', amount: 500, eventKey: 'mk' + i, eventVerified: true }); expect(last.signals.some((s: any) => s.rule === 'burst')).toBe(true); expect(last.score).toBeGreaterThanOrEqual(25);
    const r2 = mk().R; let l2: any; for (let i = 0; i < 22; i++) l2 = await r2.credit({ opId: 'm' + i, accountId: 'u:1', source: 'match', amount: 500, eventKey: 'mk' + i, eventVerified: true, legitBulk: true }); expect(l2.signals.some((s: any) => s.rule === 'burst')).toBe(false);
  });
  it('döngüsel bağış işaretlenir; cihaz/IP tek başına sinyal değil (alan yok)', async () => {
    const { R, L } = mk(); await L.post({ opId: 's', accountId: 'u:1', currency: 'TL', amount: 1000, category: 'earn', sourceType: 't', sourceId: 's' }); await L.transfer({ opId: 'tr1', from: 'u:1', to: 'u:2', currency: 'TL', amount: 400, category: 'donation', sourceType: 'x', sourceId: 'x' });
    const d = await R.credit({ opId: 'back', accountId: 'u:1', source: 'donation', amount: 300, eventKey: 'dn', eventVerified: true, counterparty: 'u:2' }); expect(d.signals.some((s) => s.rule === 'circular')).toBe(true);
  });
  it('vaka birleşir (tek vaka), zamanla azalır; yönetici işlemi gerekçe+önce/sonra+kimlik; yetkisiz/ikinci onaysız reddedilir; denetim silinmez', async () => {
    const { R, adv, st } = mk(); await R.credit({ opId: 'a', accountId: 'u:9', source: 'mystery', amount: 10 }); await R.credit({ opId: 'b', accountId: 'u:9', source: 'mystery', amount: 20 }); const cs = await R.cases({ accountId: 'u:9' }); expect(cs.length).toBe(1); expect(cs[0].ops.length).toBe(2);
    adv(3 * 86_400_000); expect(await R.effective(cs[0].id)).toBe(cs[0].score - 30);
    expect((await R.act(cs[0].id, { name: 'a1' }, 'review', '')).err).toBe('reason_required'); expect((await R.act(cs[0].id, { name: 'a1' }, 'permaban', 'kanıtsız', { approvedBy: 'a2' })).err).toBe('evidence_required');
    expect((await R.act(cs[0].id, { name: 'a1' }, 'confirm', 'kanıt var')).ok).toBe(true); expect((await R.act(cs[0].id, { name: 'a1' }, 'permaban', 'kanıtlı', { approvedBy: 'a1' })).err).toBe('second_approval_required');
    const r = await R.act(cs[0].id, { name: 'a1' }, 'restrict_market', 'şüpheli pazar'); expect(r.case.history.at(-1)).toMatchObject({ by: 'a1', action: 'restrict_market', before: { status: 'confirmed' } }); expect(await R.restricted('u:9', 'market')).toBe(true);
    expect((await st.kvList('risk:audit:')).length).toBeGreaterThanOrEqual(2);
  });
  it('yanlış pozitif: temize çekme kısıtı kaldırır; karantinadaki ödül serbest bırakılınca deftere yazılır (rollback = release/reverse)', async () => {
    const { R, L } = mk(); const d = await R.credit({ opId: 'q1', accountId: 'u:5', source: 'prize', amount: 1000 }); expect(d.action).toBe('quarantine'); expect(await L.balance('u:5', 'TL')).toBe(0);
    await R.act(d.caseId!, { name: 'a1' }, 'restrict_market', 'geçici'); const rel = await R.act(d.caseId!, { name: 'a1' }, 'release', 'yanlış pozitif'); expect(rel.ok).toBe(true); expect(await L.balance('u:5', 'TL')).toBe(1000);
    await R.act(d.caseId!, { name: 'a1' }, 'clear', 'temiz'); expect(await R.restricted('u:5', 'market')).toBe(false);
    const rv = await R.act(d.caseId!, { name: 'a1' }, 'reverse', 'hatalı', { approvedBy: 'a2', ledgerId: 'L000000000002'.replace('2', '1') }); expect(rv.ok).toBe(true);
  });
  it('hile parası transfer zinciri izlenir; eşik ayarı sürümlenir', async () => {
    const { R, L } = mk(); const d = await R.credit({ opId: 'z', accountId: 'u:1', source: 'mystery', amount: 500 }); await R.act(d.caseId!, { name: 'a' }, 'release', 'test'); await L.transfer({ opId: 't1', from: 'u:1', to: 'u:2', currency: 'TL', amount: 300, category: 'sale', sourceType: 'x', sourceId: 'x' }); await L.transfer({ opId: 't2', from: 'u:2', to: 'u:3', currency: 'TL', amount: 100, category: 'sale', sourceType: 'x', sourceId: 'y' });
    const ch = await R.chain(d.caseId!); expect(ch.map((c) => c.to)).toEqual(['u:2', 'u:3']); const c2 = await R.setCfg({ perMinuteLimit: 30 }, 'adm'); expect(c2.version).toBe(2); expect((await R.cfg()).perMinuteLimit).toBe(30);
  });
});
